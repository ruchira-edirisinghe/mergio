'use strict';
/**
 * Follow and subscribe alerts that anonymous chat can't see. Twitch only tells signed-in apps about new
 * followers, and YouTube never puts new subscribers in the chat. With your Twitch / YouTube sign-in from the
 * Stream info page, Mergio:
 *  - Twitch: listens to EventSub (channel.follow) over a WebSocket, so follows arrive instantly.
 *  - YouTube: asks for your newest subscribers every minute while your YouTube chat is connected (1 quota unit
 *    a time). YouTube only lists people whose subscriptions are public.
 * Each one becomes a normal follow alert, on the chat and the alerts overlay, like a TikTok or Kick follow.
 */
const fs = require('node:fs');
const path = require('node:path');
const WebSocket = require('ws');
const auth = require('./auth');
const settings = require('../settings');
const { request } = require('./http');
const { DATA_DIR, log, backoff, uid } = require('../util');

const EVENTSUB = process.env.MERGIO_EVENTSUB || 'wss://eventsub.wss.twitch.tv/ws';
const HELIX = process.env.MERGIO_TWITCH_API || 'https://api.twitch.tv/helix';
const YT = process.env.MERGIO_YOUTUBE_API || 'https://www.googleapis.com/youtube/v3';
const SEEN_FILE = path.join(DATA_DIR, 'subscribers-seen.json');
const YT_EVERY = Number(process.env.MERGIO_YT_SUBS_EVERY) || 60e3;

let manager = null;
const twitchApi = () => require('./twitch');
const youtubeApi = () => require('./youtube');

/** The chat source a platform's alert belongs to (so it shows with that channel's name). */
const sourceFor = platform => settings.get().sources.find(s => s.platform === platform && s.enabled !== false);

function emitFollow(platform, user, { title, color, id }) {
  const s = sourceFor(platform);
  if (!s || !manager) return;
  const c = manager.running.get(s.id);
  manager.inject({
    id: id || uid(platform[0]), platform, sourceId: s.id, channel: c?.channelName || s.label, type: 'follow', time: Date.now(),
    user: { id: user.id || '', name: user.name || 'Someone', login: user.login || '', color: '', avatar: user.avatar || '', badges: [],
      roles: { broadcaster: false, mod: false, vip: false, sub: false, member: false, verified: false } },
    parts: [], event: { kind: 'follow', title, color }, flags: {},
  });
}

/* ---------- Twitch: EventSub over a WebSocket ---------- */
const tw = { ws: null, attempt: 0, timer: null, keepalive: null, session: '', wanted: false, status: 'off', error: '' };

function twitchWanted() {
  const a = auth.account('twitch');
  return !!(a && settings.get().twitch.follows && sourceFor('twitch') && a.scope.includes('moderator:read:followers'));
}

function twitchStop() {
  clearTimeout(tw.keepalive);
  if (tw.ws) { tw.ws.removeAllListeners(); try { tw.ws.close(); } catch { /* closed */ } }
  tw.ws = null; tw.session = '';
}

/** Twitch's "move to this server" link: only ever another Twitch EventSub server. */
function twitchReconnectUrl(u) {
  try {
    const url = new URL(String(u));
    return url.protocol === 'wss:' && (url.hostname === 'twitch.tv' || url.hostname.endsWith('.twitch.tv')) ? url.href : '';
  } catch { return ''; }
}

function twitchConnect(url = EVENTSUB) {
  twitchStop();
  if (!twitchWanted()) { tw.status = auth.account('twitch') && !auth.account('twitch').scope.includes('moderator:read:followers') ? 'needs-signin' : 'off'; return; }
  tw.status = 'connecting';
  const ws = (tw.ws = new WebSocket(url));
  const retry = () => {
    if (tw.ws !== ws) return;
    twitchStop();
    tw.status = 'retrying';
    clearTimeout(tw.timer);
    tw.timer = setTimeout(() => { tw.timer = null; twitchConnect(); }, backoff(tw.attempt++, 5000, 120000));
  };
  // Twitch sends a keepalive every few seconds: silence for longer than that means the connection is gone
  const alive = secs => { clearTimeout(tw.keepalive); tw.keepalive = setTimeout(retry, (secs + 10) * 1000); };
  ws.on('message', async raw => {
    let m; try { m = JSON.parse(raw); } catch { return; }
    const type = m.metadata?.message_type;
    if (type === 'session_welcome') {
      tw.session = m.payload.session.id;
      alive(m.payload.session.keepalive_timeout_seconds || 10);
      if (url !== EVENTSUB) return; // a reconnect keeps its subscriptions
      try { await subscribe(tw.session); tw.attempt = 0; tw.status = 'on'; tw.error = ''; log('follows', 'listening for new Twitch followers'); }
      catch (e) { tw.status = 'error'; tw.error = e.message; log('follows', `Twitch follow alerts: ${e.message}`); if (e.signedOut) return twitchStop(); retry(); }
    } else if (type === 'session_keepalive') alive(10);
    else if (type === 'session_reconnect') { const next = twitchReconnectUrl(m.payload.session.reconnect_url); if (next) twitchConnect(next); }
    else if (type === 'notification' && m.metadata.subscription_type === 'channel.follow') {
      alive(10);
      const e = m.payload.event;
      emitFollow('twitch', { id: e.user_id, name: e.user_name, login: e.user_login }, { title: 'followed', color: '#9146ff', id: `tf-${m.metadata.message_id}` });
    } else if (type === 'revocation') { tw.status = 'error'; tw.error = 'Twitch stopped the follow alerts. Sign in to Twitch again.'; twitchStop(); }
  });
  ws.on('close', retry);
  ws.on('error', () => {}); // 'close' follows
}

async function subscribe(session) {
  const me = auth.account('twitch').user.id;
  const t = twitchApi();
  await auth.use('twitch', t.refresher, token => request(`${HELIX}/eventsub/subscriptions`, {
    method: 'POST', token, headers: { 'Client-Id': auth.app('twitch').clientId },
    body: { type: 'channel.follow', version: '2', condition: { broadcaster_user_id: me, moderator_user_id: me }, transport: { method: 'websocket', session_id: session } },
  }));
}

/* ---------- YouTube: your newest subscribers ---------- */
const yt = { timer: null, seen: null, status: 'off', error: '', primed: false };

function loadSeen() {
  try { const s = JSON.parse(fs.readFileSync(SEEN_FILE, 'utf8')); yt.primed = true; return new Set(Array.isArray(s.youtube) ? s.youtube.slice(-500) : []); } catch { return new Set(); }
}
function saveSeen() {
  try { fs.writeFileSync(SEEN_FILE, JSON.stringify({ youtube: [...yt.seen].slice(-500) }), { mode: 0o600 }); } catch (e) { log('follows', `could not save: ${e.message}`); }
}

function youtubeLive() {
  const s = sourceFor('youtube');
  const c = s && manager?.running.get(s.id);
  return !!(c && c.state === 'live');
}

async function youtubePoll() {
  clearTimeout(yt.timer);
  yt.timer = setTimeout(youtubePoll, YT_EVERY);
  if (!auth.account('youtube') || !settings.get().youtube.subscribers || !sourceFor('youtube')) { yt.status = 'off'; return; }
  // only while you're live: alerts nobody sees would just spend your daily YouTube quota
  if (!youtubeLive() && !process.env.MERGIO_YT_SUBS_ALWAYS) { yt.status = 'waiting'; return; }
  yt.seen ||= loadSeen();
  try {
    const r = await auth.use('youtube', youtubeApi().refresher, token => request(`${YT}/subscriptions?part=subscriberSnippet&myRecentSubscribers=true&maxResults=50`, { token }));
    const items = r?.items || [];
    // the first look only learns who is there already (they subscribed before Mergio was watching)
    const first = !yt.primed;
    yt.primed = true;
    const fresh = items.filter(i => i.id && !yt.seen.has(i.id));
    for (const i of fresh) yt.seen.add(i.id);
    if (fresh.length || first) saveSeen();
    if (!first) for (const i of fresh.reverse()) {
      const sn = i.subscriberSnippet || {};
      emitFollow('youtube', { id: sn.channelId, name: sn.title, avatar: sn.thumbnails?.default?.url }, { title: 'subscribed', color: '#ff0033', id: `ys-${i.id}` });
    }
    yt.status = 'on'; yt.error = '';
  } catch (e) {
    yt.status = 'error'; yt.error = e.message;
    log('follows', `YouTube subscriber alerts: ${e.message}`);
  }
}

/* ---------- start, and follow the settings and sign-ins ---------- */
function refresh() {
  const want = twitchWanted();
  if (want && !tw.ws && !tw.timer) twitchConnect();
  if (want && tw.ws) return;
  if (!want && (tw.ws || tw.timer)) { twitchStop(); clearTimeout(tw.timer); tw.timer = null; }
  if (!want) tw.status = auth.account('twitch') && settings.get().twitch.follows && !auth.account('twitch').scope.includes('moderator:read:followers') ? 'needs-signin' : 'off';
}

function start(m) {
  manager = m;
  setTimeout(() => { refresh(); youtubePoll(); }, 3000);
  setInterval(refresh, 30e3).unref?.();
}

function view() {
  return { twitch: { status: tw.status, error: tw.error }, youtube: { status: yt.status, error: yt.error } };
}

module.exports = { start, refresh, view };
