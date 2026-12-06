'use strict';
/**
 * Signed-in accounts for changing your stream's info (title, game, tags…). Reading chat never needs these:
 * only the Stream info page does, because changing a channel is something only its owner may do.
 *
 * Tokens live in DATA_DIR/accounts.json (owner-only, in the protected data folder) and never leave this file:
 * the control panel only ever sees who is signed in. Each platform's developer app (its client ID) is built in;
 * you can use your own app instead (Stream info → Advanced), or set MERGIO_<PLATFORM>_CLIENT_ID for testing.
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DATA_DIR, log } = require('../util');

const FILE = path.join(DATA_DIR, 'accounts.json');
const PLATFORMS = ['twitch', 'youtube', 'kick'];

/**
 * Mergio's own developer apps. Twitch is a public app (no secret). Google treats the secret of an installed
 * (desktop) app as not secret, so it may ship with the app. Kick asks for its secret in every token request.
 * Empty until the apps are registered: then "Sign in" asks for your own app's details instead.
 */
const BUILT_IN = {
  twitch: { clientId: '', clientSecret: '' },
  youtube: { clientId: '', clientSecret: '' },
  kick: { clientId: '', clientSecret: '' },
};
const ENV = { twitch: 'TWITCH', youtube: 'GOOGLE', kick: 'KICK' };

let store = load();

function load() {
  try {
    const s = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    const out = { accounts: {}, apps: {} };
    for (const p of PLATFORMS) {
      const a = s.accounts?.[p];
      if (a && typeof a.access === 'string') out.accounts[p] = { access: a.access, refresh: String(a.refresh || ''), expiresAt: Number(a.expiresAt) || 0, scope: String(a.scope || ''), user: { id: String(a.user?.id || ''), name: String(a.user?.name || ''), login: String(a.user?.login || ''), picture: String(a.user?.picture || '') } };
      const app = s.apps?.[p];
      if (app && typeof app.clientId === 'string') out.apps[p] = { clientId: app.clientId.trim(), clientSecret: String(app.clientSecret || '').trim() };
    }
    return out;
  } catch (e) {
    if (e.code !== 'ENOENT') log('accounts', `could not read accounts: ${e.message}`);
    return { accounts: {}, apps: {} };
  }
}

function persist() {
  const data = JSON.stringify(store, null, 2);
  const tmp = `${FILE}.tmp`;
  try { fs.writeFileSync(tmp, data, { mode: 0o600 }); fs.renameSync(tmp, FILE); }
  catch {
    try { fs.writeFileSync(FILE, data, { mode: 0o600 }); } catch (e) { log('accounts', `could not save: ${e.message}`); }
    try { fs.rmSync(tmp, { force: true }); } catch { /* ignore */ }
  }
}

/** The developer app for a platform: your own (if set), the environment's, or Mergio's built-in one. */
function app(platform) {
  const own = store.apps[platform];
  if (own?.clientId) return { ...own, own: true };
  const env = ENV[platform];
  if (process.env[`MERGIO_${env}_CLIENT_ID`]) return { clientId: process.env[`MERGIO_${env}_CLIENT_ID`], clientSecret: process.env[`MERGIO_${env}_CLIENT_SECRET`] || '', own: true };
  return { ...BUILT_IN[platform], own: false };
}

const CLIENT_ID = /^[\w.-]{8,200}$/;
const CLIENT_SECRET = /^[\w.~-]{8,200}$/;

/** Saves your own developer app (empty clientId = go back to the built-in one). A masked secret keeps the saved one. */
function setApp(platform, { clientId, clientSecret }) {
  if (!PLATFORMS.includes(platform)) throw new Error('Unknown platform.');
  const id = String(clientId || '').trim();
  if (!id) { delete store.apps[platform]; persist(); return; }
  if (!CLIENT_ID.test(id)) throw new Error('That client ID doesn’t look right.');
  let secret = String(clientSecret || '').trim();
  if (secret.includes('•')) secret = store.apps[platform]?.clientSecret || '';
  if (secret && !CLIENT_SECRET.test(secret)) throw new Error('That client secret doesn’t look right.');
  const changed = store.apps[platform]?.clientId !== id;
  store.apps[platform] = { clientId: id, clientSecret: secret };
  // a token belongs to the app that made it: a different app means signing in again
  if (changed) delete store.accounts[platform];
  persist();
}

const account = platform => store.accounts[platform] || null;

function saveAccount(platform, { access, refresh, expiresIn, scope, user }) {
  const prev = store.accounts[platform];
  store.accounts[platform] = {
    access, refresh: refresh || prev?.refresh || '',
    expiresAt: expiresIn ? Date.now() + Number(expiresIn) * 1000 : 0,
    scope: Array.isArray(scope) ? scope.join(' ') : String(scope || prev?.scope || ''),
    user: user || prev?.user || { id: '', name: '', login: '', picture: '' },
  };
  persist();
  return store.accounts[platform];
}

function forget(platform) {
  delete store.accounts[platform];
  persist();
}

/** What the control panel may see: who is signed in, never a token. */
function view() {
  const out = {};
  for (const p of PLATFORMS) {
    const a = store.accounts[p];
    const ap = app(p);
    out[p] = {
      connected: !!a,
      user: a ? a.user : null,
      app: { ready: !!ap.clientId, own: ap.own, clientId: store.apps[p]?.clientId || '', hasSecret: !!store.apps[p]?.clientSecret },
    };
  }
  return out;
}

/* ---------- sign-in in the browser (YouTube, Kick): PKCE + a one-time state ---------- */
const pending = new Map(); // state -> { platform, verifier, redirect, at }
const b64url = buf => buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** A new sign-in: the state and the PKCE pair for the platform's authorize link. */
function begin(platform, redirect) {
  for (const [k, v] of pending) if (Date.now() - v.at > 15 * 60e3) pending.delete(k);
  const state = b64url(crypto.randomBytes(24));
  const verifier = b64url(crypto.randomBytes(48));
  const challenge = b64url(crypto.createHash('sha256').update(verifier).digest());
  pending.set(state, { platform, verifier, redirect, at: Date.now() });
  return { state, challenge };
}

/** The sign-in that this state belongs to (each state works once). */
function finish(platform, state) {
  const p = pending.get(String(state || ''));
  if (!p || p.platform !== platform) return null;
  pending.delete(state);
  return p;
}

/* ---------- using a token: refreshed before it runs out, and once more if the platform says it's no good ---------- */
const refreshing = new Map();
function refreshOnce(platform, refresher) {
  if (!refreshing.has(platform)) {
    refreshing.set(platform, (async () => {
      const a = account(platform);
      if (!a?.refresh) throw Object.assign(new Error('Signed out. Sign in again on the Stream info page.'), { signedOut: true });
      try { return saveAccount(platform, await refresher(a)); }
      catch (e) {
        // the refresh token itself was refused (revoked, expired, app changed): signed out
        if (e.status === 400 || e.status === 401) { forget(platform); throw Object.assign(new Error('Your sign-in ran out. Sign in again on the Stream info page.'), { signedOut: true }); }
        throw e;
      }
    })().finally(() => refreshing.delete(platform)));
  }
  return refreshing.get(platform);
}

/** Runs fn(accessToken, account) with a working token. */
async function use(platform, refresher, fn) {
  let a = account(platform);
  if (!a) throw Object.assign(new Error('Not signed in.'), { signedOut: true });
  if (a.expiresAt && a.expiresAt - 120e3 < Date.now()) a = await refreshOnce(platform, refresher);
  try { return await fn(a.access, a); }
  catch (e) {
    if (e.status !== 401) throw e;
    a = await refreshOnce(platform, refresher);
    return fn(a.access, a);
  }
}

module.exports = { PLATFORMS, FILE, app, setApp, account, saveAccount, forget, view, begin, finish, use, reload: () => { store = load(); } };
