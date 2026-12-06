'use strict';
/**
 * Twitch: sign in with a code (Twitch's device sign-in: no password ever goes through Mergio), then read and
 * change the channel's title, category (game), tags and language through the Helix API.
 */
const auth = require('./auth');
const { request } = require('./http');
const { log } = require('../util');

const ID = process.env.MERGIO_TWITCH_ID || 'https://id.twitch.tv/oauth2';
const HELIX = process.env.MERGIO_TWITCH_API || 'https://api.twitch.tv/helix';
// change the channel; read new followers for follow alerts (Twitch only tells signed-in apps)
const SCOPES = 'channel:manage:broadcast moderator:read:followers';
const LIMITS = { title: 140, tags: 10, tag: 25 };

/* ---------- signing in ---------- */
let device = null; // the sign-in waiting for you to enter the code: { code, url, expiresAt, interval, poll }

/** Starts the sign-in: the panel shows the code and opens Twitch's page to type it in. */
async function signIn(onDone) {
  const { clientId } = auth.app('twitch');
  if (!clientId) throw new Error('Twitch sign-in isn’t set up in this copy of Mergio yet. Add your own Twitch app under Advanced.');
  stopSignIn();
  const r = await request(`${ID}/device`, { method: 'POST', body: { form: { client_id: clientId, scopes: SCOPES } } });
  device = { code: r.user_code, url: r.verification_uri, expiresAt: Date.now() + r.expires_in * 1000, interval: Math.max(2, r.interval || 5) };
  const deviceCode = r.device_code;
  const poll = async () => {
    if (!device) return;
    if (Date.now() > device.expiresAt) { device = null; return onDone(new Error('The code ran out. Press Sign in again.')); }
    try {
      const t = await request(`${ID}/token`, { method: 'POST', body: { form: { client_id: clientId, scopes: SCOPES, device_code: deviceCode, grant_type: 'urn:ietf:params:oauth:grant-type:device_code' } } });
      device = null;
      const user = await me(t.access_token, clientId);
      auth.saveAccount('twitch', { access: t.access_token, refresh: t.refresh_token, expiresIn: t.expires_in, scope: t.scope, user });
      log('stream', `signed in to Twitch as ${user.login}`);
      onDone(null);
    } catch (e) {
      if (!device) return;
      // still waiting for you on Twitch's page
      if (/authorization_pending|slow_down/i.test(e.message) || e.status === 400 && /pending/i.test(JSON.stringify(e.body || ''))) { device.poll = setTimeout(poll, device.interval * 1000); return; }
      device = null;
      onDone(new Error(/denied/i.test(e.message) ? 'You pressed Cancel on Twitch, so Mergio isn’t signed in.' : `Twitch said: ${e.message}`));
    }
  };
  device.poll = setTimeout(poll, device.interval * 1000);
  return { code: device.code, url: device.url, expiresAt: device.expiresAt };
}

function stopSignIn() { if (device) clearTimeout(device.poll); device = null; }
const signInView = () => (device ? { code: device.code, url: device.url, expiresAt: device.expiresAt } : null);

async function me(token, clientId) {
  const r = await request(`${HELIX}/users`, { token, headers: { 'Client-Id': clientId } });
  const u = r.data?.[0] || {};
  return { id: u.id || '', name: u.display_name || u.login || '', login: u.login || '', picture: u.profile_image_url || '' };
}

/** Public apps refresh without a secret; Twitch gives a new refresh token each time. */
async function refresher(a) {
  const { clientId, clientSecret } = auth.app('twitch');
  const t = await request(`${ID}/token`, { method: 'POST', body: { form: { client_id: clientId, ...(clientSecret ? { client_secret: clientSecret } : {}), grant_type: 'refresh_token', refresh_token: a.refresh } } });
  return { access: t.access_token, refresh: t.refresh_token, expiresIn: t.expires_in, scope: t.scope };
}

async function signOut() {
  const a = auth.account('twitch');
  auth.forget('twitch');
  if (a) request(`${ID}/revoke`, { method: 'POST', body: { form: { client_id: auth.app('twitch').clientId, token: a.access } } }).catch(() => {});
}

const helix = (pathq, opts = {}) => auth.use('twitch', refresher, (token, a) =>
  request(`${HELIX}${pathq}`, { ...opts, token, headers: { 'Client-Id': auth.app('twitch').clientId } }).then(r => ({ r, a })));

/* ---------- the channel ---------- */

/** Tags as Twitch takes them: letters and numbers only, up to 25 each, 10 in all, no repeats. */
function cleanTags(list) {
  const out = [];
  for (const t of list || []) {
    const tag = String(t).normalize('NFC').replace(/[^\p{L}\p{N}]/gu, '').slice(0, LIMITS.tag);
    if (tag && !out.some(x => x.toLowerCase() === tag.toLowerCase())) out.push(tag);
  }
  return out.slice(0, LIMITS.tags);
}

/** What the channel says now: { title, game: { id, name }, tags, language }. */
async function current() {
  const { r, a } = await helix(`/channels?broadcaster_id=${encodeURIComponent(auth.account('twitch').user.id)}`);
  const c = r.data?.[0] || {};
  return { title: c.title || '', game: c.game_id ? { id: c.game_id, name: c.game_name } : null, tags: c.tags || [], language: c.broadcaster_language || '', user: a.user };
}

/**
 * Changes the channel. info: { title, game: { id } | null, tags, language }. Returns { ok, warnings }.
 * Fields left undefined stay as they are on Twitch.
 */
async function apply(info) {
  const body = {};
  const warnings = [];
  if (info.title !== undefined) {
    body.title = String(info.title).slice(0, LIMITS.title);
    if (String(info.title).length > LIMITS.title) warnings.push(`Title cut to ${LIMITS.title} letters (Twitch’s limit).`);
  }
  if (info.game !== undefined) body.game_id = info.game?.id ? String(info.game.id) : '';
  if (info.tags !== undefined) {
    body.tags = cleanTags(info.tags);
    if ((info.tags || []).length > body.tags.length) warnings.push('Some tags were changed or left out: Twitch takes up to 10 tags of letters and numbers only (no spaces).');
  }
  if (info.language) body.broadcaster_language = info.language;
  if (!Object.keys(body).length) return { ok: true, warnings };
  await helix(`/channels?broadcaster_id=${encodeURIComponent(auth.account('twitch').user.id)}`, { method: 'PATCH', body });
  return { ok: true, warnings };
}

/** Twitch's categories that match what you typed: [{ id, name, picture }]. */
async function searchGames(q) {
  q = String(q || '').trim().slice(0, 100);
  if (!q) return [];
  const { r } = await helix(`/search/categories?first=12&query=${encodeURIComponent(q)}`);
  return (r.data || []).map(g => ({ id: String(g.id), name: g.name, picture: String(g.box_art_url || '').replace('{width}x{height}', '52x72').replace(/-\d+x\d+(\.\w+)$/, '-52x72$1') }));
}

module.exports = { id: 'twitch', LIMITS, refresher, signIn, stopSignIn, signInView, signOut, current, apply, searchGames, cleanTags };
