'use strict';
/**
 * YouTube: sign in with Google in your browser (it comes back to Mergio on this computer), then change the live
 * broadcast (title, description, visibility, latency, DVR, embedding, auto start/stop) and its video (tags,
 * category, made for kids, thumbnail) through the YouTube Data API.
 *
 * YouTube's API has no "game" field: the game goes into the title, tags or description instead (your choice),
 * and the panel links to YouTube Studio for the game card.
 */
const auth = require('./auth');
const { request } = require('./http');
const { log } = require('../util');

const GOOGLE_AUTH = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN = process.env.MERGIO_GOOGLE_TOKEN || 'https://oauth2.googleapis.com/token';
const API = process.env.MERGIO_YOUTUBE_API || 'https://www.googleapis.com/youtube/v3';
const UPLOAD = process.env.MERGIO_YOUTUBE_UPLOAD || 'https://www.googleapis.com/upload/youtube/v3';
const SCOPE = 'https://www.googleapis.com/auth/youtube';
const LIMITS = { title: 100, description: 5000, tagsTotal: 500 };

// YouTube's video categories (the same numbers everywhere; a few are hidden in some countries).
const CATEGORIES = [
  ['20', 'Gaming'], ['24', 'Entertainment'], ['22', 'People & Blogs'], ['10', 'Music'], ['17', 'Sports'], ['23', 'Comedy'],
  ['27', 'Education'], ['28', 'Science & Technology'], ['26', 'Howto & Style'], ['1', 'Film & Animation'], ['2', 'Autos & Vehicles'],
  ['15', 'Pets & Animals'], ['19', 'Travel & Events'], ['25', 'News & Politics'], ['29', 'Nonprofits & Activism'],
];
const PRIVACY = ['public', 'unlisted', 'private'];
const LATENCY = ['normal', 'low', 'ultraLow'];
// once a broadcast has started, YouTube keeps these as they are
const STARTED = ['testStarting', 'testing', 'liveStarting', 'live', 'complete'];

/* ---------- signing in ---------- */
const redirectFor = port => `http://127.0.0.1:${port}/oauth/youtube`;

/** The Google page to open. Google sends you back to /oauth/youtube on this computer. */
function signInUrl(port) {
  const { clientId } = auth.app('youtube');
  if (!clientId) throw new Error('YouTube sign-in isn’t set up in this copy of Mergio yet. Add your own Google app under Advanced.');
  const redirect = redirectFor(port);
  const { state, challenge } = auth.begin('youtube', redirect);
  const q = new URLSearchParams({ client_id: clientId, redirect_uri: redirect, response_type: 'code', scope: SCOPE, access_type: 'offline', prompt: 'consent', include_granted_scopes: 'true', state, code_challenge: challenge, code_challenge_method: 'S256' });
  return `${GOOGLE_AUTH}?${q}`;
}

/** Google sent you back with a code: swap it for tokens. */
async function callback(params) {
  const p = auth.finish('youtube', params.get('state'));
  if (!p) throw new Error('This sign-in link is old or was already used. Start again from Mergio.');
  if (params.get('error')) throw new Error(params.get('error') === 'access_denied' ? 'You pressed Cancel, so Mergio isn’t signed in to YouTube.' : `Google said: ${params.get('error')}`);
  const { clientId, clientSecret } = auth.app('youtube');
  const t = await request(GOOGLE_TOKEN, { method: 'POST', body: { form: { code: params.get('code'), client_id: clientId, client_secret: clientSecret || undefined, redirect_uri: p.redirect, grant_type: 'authorization_code', code_verifier: p.verifier } } });
  if (!new Set(String(t.scope || '').split(/\s+/)).has(SCOPE)) // granted scopes, one exact match throw new Error('Mergio needs the “Manage your YouTube account” permission to change your stream. Sign in again and tick it.');
  const user = await me(t.access_token);
  auth.saveAccount('youtube', { access: t.access_token, refresh: t.refresh_token, expiresIn: t.expires_in, scope: t.scope, user });
  log('stream', `signed in to YouTube as ${user.name}`);
  return user;
}

async function me(token) {
  const r = await request(`${API}/channels?part=snippet&mine=true`, { token });
  const c = r.items?.[0];
  if (!c) throw new Error('This Google account has no YouTube channel. Sign in with the account that owns your channel.');
  return { id: c.id, name: c.snippet?.title || '', login: c.snippet?.customUrl || '', picture: c.snippet?.thumbnails?.default?.url || '' };
}

async function refresher(a) {
  const { clientId, clientSecret } = auth.app('youtube');
  const t = await request(GOOGLE_TOKEN, { method: 'POST', body: { form: { client_id: clientId, client_secret: clientSecret || undefined, refresh_token: a.refresh, grant_type: 'refresh_token' } } });
  return { access: t.access_token, refresh: t.refresh_token, expiresIn: t.expires_in, scope: t.scope };
}

async function signOut() {
  const a = auth.account('youtube');
  auth.forget('youtube');
  if (a) request(`https://oauth2.googleapis.com/revoke`, { method: 'POST', body: { form: { token: a.refresh || a.access } } }).catch(() => {});
}

const yt = (pathq, opts = {}) => auth.use('youtube', refresher, token => request(`${pathq.startsWith('http') ? '' : API}${pathq}`, { ...opts, token }));

/* ---------- the broadcast ---------- */

/** The broadcast to change: the one that's live, else the next one coming up, else your "Stream now" one. */
async function findBroadcast() {
  const part = 'id,snippet,contentDetails,status';
  const list = async status => (await yt(`/liveBroadcasts?part=${part}&broadcastStatus=${status}&broadcastType=all&maxResults=25`)).items || [];
  const active = await list('active');
  if (active.length) return active[0];
  const upcoming = await list('upcoming');
  if (!upcoming.length) return null;
  const at = b => Date.parse(b.snippet?.scheduledStartTime || '') || Infinity;
  const persistent = b => b.snippet?.isDefaultBroadcast;
  return upcoming.filter(b => !persistent(b)).sort((a, b) => at(a) - at(b))[0] || upcoming[0];
}

/** What YouTube says now, for the panel's "Load from my channel". */
async function current() {
  const b = await findBroadcast();
  if (!b) return { broadcast: null };
  const v = (await yt(`/videos?part=snippet,status&id=${encodeURIComponent(b.id)}`)).items?.[0];
  return {
    broadcast: { id: b.id, state: b.status?.lifeCycleStatus || '', scheduled: b.snippet?.scheduledStartTime || '', started: STARTED.includes(b.status?.lifeCycleStatus) },
    title: b.snippet?.title || '', description: b.snippet?.description || '',
    tags: v?.snippet?.tags || [], categoryId: v?.snippet?.categoryId || '',
    privacy: b.status?.privacyStatus || '', latency: b.contentDetails?.latencyPreference || '',
    dvr: b.contentDetails?.enableDvr, embed: b.contentDetails?.enableEmbed,
    autoStart: b.contentDetails?.enableAutoStart, autoStop: b.contentDetails?.enableAutoStop,
    madeForKids: v?.status?.selfDeclaredMadeForKids,
  };
}

/** Tags as YouTube takes them: up to 500 letters in all (a tag with a space counts its quotes). */
function cleanTags(list) {
  const out = [];
  let used = 0;
  for (const t of list || []) {
    const tag = String(t).replace(/[<>,]/g, '').trim().slice(0, 100);
    if (!tag || out.some(x => x.toLowerCase() === tag.toLowerCase())) continue;
    const cost = tag.length + (tag.includes(' ') ? 2 : 0) + (out.length ? 1 : 0);
    if (used + cost > LIMITS.tagsTotal) break;
    used += cost; out.push(tag);
  }
  return out;
}

const noAngles = s => String(s).replace(/[<>]/g, '');
const pick = (src, keys) => Object.fromEntries(keys.filter(k => src?.[k] !== undefined).map(k => [k, src[k]]));

/**
 * Changes the broadcast and its video. info: { title, description, tags, categoryId, privacy, latency, dvr,
 * embed, autoStart, autoStop, madeForKids ('keep'|true|false), thumbnail: Buffer|null }. Undefined = leave it.
 */
async function apply(info) {
  const warnings = [];
  const b = await findBroadcast();
  if (!b) throw new Error('No YouTube stream to change: start streaming or schedule one in YouTube Studio first.');
  const started = STARTED.includes(b.status?.lifeCycleStatus);

  // 1) the broadcast: title, description, visibility, and the settings in contentDetails.
  // An update replaces the parts it sends, so everything is sent back with only our changes in it.
  const sn = { title: b.snippet.title, description: b.snippet.description || '', scheduledStartTime: b.snippet.scheduledStartTime };
  if (info.title !== undefined) {
    const t = noAngles(info.title).trim();
    if (t) sn.title = t.slice(0, LIMITS.title);
    if (t.length > LIMITS.title) warnings.push(`Title cut to ${LIMITS.title} letters (YouTube’s limit).`);
  }
  if (info.description !== undefined) sn.description = noAngles(info.description).slice(0, LIMITS.description);
  const cd0 = b.contentDetails || {};
  const cd = {
    ...pick(cd0, ['enableEmbed', 'enableDvr', 'recordFromStart', 'enableClosedCaptions', 'closedCaptionsType', 'projection', 'latencyPreference', 'enableAutoStart', 'enableAutoStop']),
    monitorStream: pick(cd0.monitorStream || { enableMonitorStream: false }, ['enableMonitorStream', 'broadcastStreamDelayMs']),
  };
  if (!cd.monitorStream.enableMonitorStream) delete cd.monitorStream.broadcastStreamDelayMs;
  if (info.dvr !== undefined) cd.enableDvr = !!info.dvr;
  if (info.embed !== undefined) cd.enableEmbed = !!info.embed;
  if (info.autoStart !== undefined) cd.enableAutoStart = !!info.autoStart;
  if (info.autoStop !== undefined) cd.enableAutoStop = !!info.autoStop;
  if (info.latency !== undefined && LATENCY.includes(info.latency) && info.latency !== cd0.latencyPreference) {
    if (started) warnings.push('Latency stays as it is: YouTube only changes it before the stream starts.');
    else cd.latencyPreference = info.latency;
  }
  const st = { privacyStatus: b.status?.privacyStatus };
  if (info.privacy !== undefined && PRIVACY.includes(info.privacy)) st.privacyStatus = info.privacy;
  try {
    await yt('/liveBroadcasts?part=id,snippet,contentDetails,status', { method: 'PUT', body: { id: b.id, snippet: sn, contentDetails: cd, status: st } });
  } catch (e) {
    // a broadcast that won't take the settings (some can't, once started): try again with only the title, description and visibility
    if (e.status !== 400 && e.status !== 403) throw e;
    log('stream', `YouTube broadcast settings refused (${e.message}); trying title and visibility only`);
    await yt('/liveBroadcasts?part=id,snippet,status', { method: 'PUT', body: { id: b.id, snippet: sn, status: st } });
    warnings.push(`YouTube kept the stream settings (latency, DVR…) as they were: ${e.message}`);
  }

  // 2) the video: tags, category, made for kids
  if (info.tags !== undefined || info.categoryId !== undefined || (info.madeForKids !== undefined && info.madeForKids !== 'keep')) {
    const v = (await yt(`/videos?part=snippet,status&id=${encodeURIComponent(b.id)}`)).items?.[0];
    if (!v) warnings.push('Couldn’t find the stream’s video to set tags and category. Try again once the stream is up.');
    else {
      const vs = { ...pick(v.snippet, ['title', 'description', 'categoryId', 'tags', 'defaultLanguage']), title: sn.title, description: sn.description };
      if (info.tags !== undefined) {
        vs.tags = cleanTags(info.tags);
        if ((info.tags || []).length > vs.tags.length) warnings.push('Some tags were left out: YouTube takes up to 500 letters of tags in all.');
      }
      if (info.categoryId !== undefined && CATEGORIES.some(c => c[0] === String(info.categoryId))) vs.categoryId = String(info.categoryId);
      vs.categoryId ||= '20';
      const parts = ['snippet'];
      const body = { id: b.id, snippet: vs };
      if (info.madeForKids !== undefined && info.madeForKids !== 'keep') {
        parts.push('status');
        body.status = { ...pick(v.status, ['privacyStatus', 'embeddable', 'license', 'publicStatsViewable', 'publishAt']), privacyStatus: st.privacyStatus, selfDeclaredMadeForKids: !!info.madeForKids };
      }
      try { await yt(`/videos?part=${parts.join(',')}`, { method: 'PUT', body }); }
      catch (e) { warnings.push(`Tags and category weren’t saved: ${e.message}`); }
    }
  }

  // 3) the thumbnail (YouTube asks for a verified channel for custom thumbnails)
  if (info.thumbnail) {
    try { await yt(`${UPLOAD}/thumbnails/set?videoId=${encodeURIComponent(b.id)}&uploadType=media`, { method: 'POST', body: info.thumbnail, type: info.thumbnailType || 'image/jpeg', timeout: 60000 }); }
    catch (e) { warnings.push(e.status === 403 ? 'Thumbnail not set: YouTube only takes custom thumbnails from verified channels (verify at youtube.com/verify).' : `Thumbnail not set: ${e.message}`); }
  }
  return { ok: true, warnings, broadcast: { id: b.id, state: b.status?.lifeCycleStatus || '', started } };
}

const studioLink = id => (id ? `https://studio.youtube.com/video/${encodeURIComponent(id)}/livestreaming` : 'https://studio.youtube.com/channel/UC/livestreaming');

module.exports = { id: 'youtube', LIMITS, CATEGORIES, PRIVACY, LATENCY, signInUrl, callback, signOut, current, apply, cleanTags, studioLink };
