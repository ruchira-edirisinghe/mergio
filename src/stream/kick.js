'use strict';
/**
 * Kick: sign in with Kick in your browser (it comes back to Mergio on this computer), then change the stream's
 * title, category (game) and tags through Kick's public API. Kick sits behind Cloudflare, so requests fall back
 * to the system curl when Node's own fetch is turned away.
 */
const auth = require('./auth');
const { request } = require('./http');
const { log } = require('../util');

const ID = process.env.MERGIO_KICK_ID || 'https://id.kick.com';
const API = process.env.MERGIO_KICK_API || 'https://api.kick.com/public';
const SCOPES = 'user:read channel:read channel:write';
const LIMITS = { title: 140, tags: 10, tag: 30 };

const kick = (url, opts = {}) => request(url, { ...opts, curlFallback: true });

/* ---------- signing in ---------- */
// Kick only takes the exact address registered with the app, so this is "localhost", not 127.0.0.1.
const redirectFor = port => `http://localhost:${port}/oauth/kick`;

function signInUrl(port) {
  const { clientId, clientSecret } = auth.app('kick');
  if (!clientId || !clientSecret) throw new Error('Kick sign-in isn’t set up in this copy of Mergio yet. Add your own Kick app under Advanced.');
  const redirect = redirectFor(port);
  const { state, challenge } = auth.begin('kick', redirect);
  const q = new URLSearchParams({ client_id: clientId, response_type: 'code', redirect_uri: redirect, state, scope: SCOPES, code_challenge: challenge, code_challenge_method: 'S256' });
  return `${ID}/oauth/authorize?${q}`;
}

async function callback(params) {
  const p = auth.finish('kick', params.get('state'));
  if (!p) throw new Error('This sign-in link is old or was already used. Start again from Mergio.');
  if (params.get('error')) throw new Error(params.get('error') === 'access_denied' ? 'You pressed Cancel, so Mergio isn’t signed in to Kick.' : `Kick said: ${params.get('error')}`);
  const { clientId, clientSecret } = auth.app('kick');
  const t = await kick(`${ID}/oauth/token`, { method: 'POST', body: { form: { code: params.get('code'), client_id: clientId, client_secret: clientSecret, redirect_uri: p.redirect, grant_type: 'authorization_code', code_verifier: p.verifier } } });
  const user = await me(t.access_token);
  auth.saveAccount('kick', { access: t.access_token, refresh: t.refresh_token, expiresIn: t.expires_in, scope: t.scope, user });
  log('stream', `signed in to Kick as ${user.login || user.name}`);
  return user;
}

async function me(token) {
  const u = (await kick(`${API}/v1/users`, { token })).data?.[0] || {};
  let slug = '';
  try { slug = (await kick(`${API}/v1/channels`, { token })).data?.[0]?.slug || ''; } catch { /* the name is enough */ }
  return { id: String(u.user_id || ''), name: u.name || slug, login: slug, picture: u.profile_picture || '' };
}

async function refresher(a) {
  const { clientId, clientSecret } = auth.app('kick');
  const t = await kick(`${ID}/oauth/token`, { method: 'POST', body: { form: { refresh_token: a.refresh, client_id: clientId, client_secret: clientSecret, grant_type: 'refresh_token' } } });
  return { access: t.access_token, refresh: t.refresh_token, expiresIn: t.expires_in, scope: t.scope };
}

async function signOut() {
  const a = auth.account('kick');
  auth.forget('kick');
  if (a) kick(`${ID}/oauth/revoke?token=${encodeURIComponent(a.access)}&token_hint_type=access_token`, { method: 'POST' }).catch(() => {});
}

const api = (pathq, opts = {}) => auth.use('kick', refresher, token => kick(`${API}${pathq}`, { ...opts, token }));

/* ---------- the channel ---------- */

function cleanTags(list) {
  const out = [];
  for (const t of list || []) {
    const tag = String(t).replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, LIMITS.tag);
    if (tag && !out.some(x => x.toLowerCase() === tag.toLowerCase())) out.push(tag);
  }
  return out.slice(0, LIMITS.tags);
}

async function current() {
  const c = (await api('/v1/channels')).data?.[0] || {};
  return { title: c.stream_title || '', game: c.category?.id ? { id: String(c.category.id), name: c.category.name, picture: c.category.thumbnail || '' } : null, tags: c.stream?.custom_tags || [], live: !!c.stream?.is_live };
}

/** info: { title, game: { id } | null, tags }. Kick needs a title to change it; an empty one is left alone. */
async function apply(info) {
  const body = {};
  const warnings = [];
  if (info.title !== undefined && String(info.title).trim()) {
    body.stream_title = String(info.title).trim().slice(0, LIMITS.title);
    if (String(info.title).trim().length > LIMITS.title) warnings.push(`Title cut to ${LIMITS.title} letters.`);
  }
  if (info.game?.id && Number(info.game.id) >= 1) body.category_id = Number(info.game.id);
  if (info.tags !== undefined) {
    body.custom_tags = cleanTags(info.tags);
    if ((info.tags || []).length > body.custom_tags.length) warnings.push('Some tags were left out: Kick takes up to 10.');
  }
  if (!Object.keys(body).length) return { ok: true, warnings };
  await api('/v1/channels', { method: 'PATCH', body });
  return { ok: true, warnings };
}

/** Kick's categories that match what you typed. */
async function searchGames(q) {
  q = String(q || '').trim().slice(0, 100);
  if (!q) return [];
  const shape = list => (list || []).slice(0, 12).map(c => ({ id: String(c.id), name: c.name, picture: c.thumbnail || '' }));
  try {
    const r = await api(`/v1/categories?q=${encodeURIComponent(q)}`);
    if (r?.data?.length) return shape(r.data);
  } catch (e) { if (e.signedOut) throw e; }
  if (q.length < 3) return [];
  const r = await api(`/v2/categories?limit=12&name=${encodeURIComponent(q)}`);
  return shape(r?.data);
}

module.exports = { id: 'kick', LIMITS, signInUrl, callback, signOut, current, apply, searchGames, cleanTags };
