'use strict';
/**
 * What happened on your streams, kept on this computer only (DATA_DIR/history):
 *  - viewers.json: everyone who ever chatted, gifted or followed: name, platforms, first and last seen, how many
 *    of your streams they've been in, messages and gifts in all. It powers the first-time and regulars tags and
 *    the viewer card.
 *  - sessions/<id>.json: one file per stream: peak viewers per platform, messages, chatters, gifters,
 *    followers and the biggest gift. It powers the recap and the credits roll.
 * A stream starts with the first live chat and ends after 10 minutes with nothing live.
 */
const fs = require('node:fs');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const settings = require('./settings');
const stats = require('./stats');
const { DATA_DIR, log } = require('./util');

const DIR = path.join(DATA_DIR, 'history');
const VIEWERS = path.join(DIR, 'viewers.json');
const SESSIONS = path.join(DIR, 'sessions');
const CURRENT = path.join(DIR, 'current.json');
const QUIET_ENDS = Number(process.env.MERGIO_SESSION_QUIET) || 10 * 60e3;
const MAX_VIEWERS = 50000;
const MAX_SESSIONS = 200;
const ALERT_TYPES = new Set(['gift', 'sub', 'giftsub', 'giftmember', 'cheer', 'superchat', 'supersticker', 'member', 'raid', 'redemption', 'powerup']);

const events = new EventEmitter();
const read = (file, fallback) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; } };
function write(file, data) {
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tmp = `${file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data), { mode: 0o600 });
    fs.renameSync(tmp, file);
  } catch (e) { log('history', `could not save ${path.basename(file)}: ${e.message}`); }
}

const enabled = () => settings.get().history.enabled;

/* ---------- people ---------- */
let viewers = read(VIEWERS, {});
if (!viewers || typeof viewers !== 'object' || Array.isArray(viewers)) viewers = {};
let saveT = null;
let made = 0; // counts the streams started since Mergio opened (part of each stream id)
const saveViewers = () => { clearTimeout(saveT); saveT = setTimeout(() => write(VIEWERS, viewers), 2000); };

/** One person on one platform: by their id where the platform gives one, else their login or name. */
const keyOf = m => {
  const u = m.user || {};
  const id = String(u.id || u.login || u.name || '').toLowerCase().trim();
  return id && u.name !== 'Someone' ? `${m.platform}:${id}`.slice(0, 120) : '';
};

function person(m) {
  const k = keyOf(m);
  if (!k) return null;
  let p = viewers[k];
  if (!p) {
    if (Object.keys(viewers).length >= MAX_VIEWERS) trimViewers();
    p = viewers[k] = { n: '', p: m.platform, f: Date.now(), l: 0, s: 0, ls: '', m: 0, g: 0, fo: 0 };
  }
  p.n = String(m.user.name || p.n).slice(0, 80);
  p.l = Date.now();
  return p;
}
function trimViewers() {
  // the people seen longest ago make room
  const keys = Object.keys(viewers).sort((a, b) => viewers[a].l - viewers[b].l);
  for (const k of keys.slice(0, Math.ceil(MAX_VIEWERS / 10))) delete viewers[k];
}

/* ---------- the stream going on now ---------- */
let session = read(CURRENT, null);
let lastLive = session?.lastLive || 0;

function newSession() {
  return { id: `${new Date().toISOString().replace(/[:.]/g, '-')}-${(++made).toString(36)}`, start: Date.now(), end: 0, lastLive: Date.now(), peaks: {}, peakTotal: 0, messages: 0, perPlatform: {},
    chatters: {}, gifters: {}, followers: [], subs: [], biggest: null, firstTimers: [] };
}
let curT = null;
const saveCurrent = () => { clearTimeout(curT); curT = setTimeout(() => session && write(CURRENT, session), 3000); };

/** A gift's worth, roughly comparable across platforms (what the alerts use for tiers). */
const worth = m => Number(m.event?.value) || (m.type === 'sub' || m.type === 'member' ? 5 : 1);

/**
 * Called for every message before it goes to the overlays. Counts it, and tags a chat message with
 * flags.visit: { first: true } on someone's first message ever, or { streams: n } on their first message of a
 * stream once they're a regular.
 */
function observe(m) {
  if (!enabled() || m.flags?.test || !m.platform) return;
  if (!session) { session = newSession(); log('history', 'a new stream started'); events.emit('start', session); }
  session.lastLive = lastLive = Date.now();
  const k = keyOf(m);
  if (m.type === 'chat') {
    session.messages++;
    session.perPlatform[m.platform] = (session.perPlatform[m.platform] || 0) + 1;
    const p = person(m);
    if (p && k) {
      const c = session.chatters[k] ||= { n: p.n, p: m.platform, c: 0 };
      c.n = p.n; c.c++;
      p.m++;
      if (p.ls !== session.id) {
        // their first message on this stream
        const firstEver = p.s === 0 && p.m === 1;
        p.ls = session.id; p.s++;
        // only once Mergio has seen a whole stream: on the very first one everyone would be "new"
        if (firstEver && completedCount() > 0) { m.flags.visit = { first: true }; session.firstTimers.push(p.n); }
        else if (p.s >= settings.get().history.regularFrom) m.flags.visit = { streams: p.s };
      }
    }
  } else if (m.type === 'follow') {
    session.followers.push({ n: m.user.name, p: m.platform, at: Date.now() });
    const p = person(m); if (p) p.fo = Date.now();
  } else if (ALERT_TYPES.has(m.type) && m.event) {
    const p = person(m);
    const v = worth(m);
    if (p && k) {
      const g = session.gifters[k] ||= { n: p.n, p: m.platform, v: 0, c: 0 };
      g.v += v; g.c++; p.g += v;
    }
    if (m.type === 'sub' || m.type === 'member') session.subs.push({ n: m.user.name, p: m.platform });
    if (!session.biggest || v > session.biggest.v) session.biggest = { n: m.user.name, p: m.platform, v, what: `${m.event.title || ''}${m.event.amount ? ` (${m.event.amount})` : ''}`.trim() };
  }
  saveViewers(); saveCurrent();
}

/** Peak viewers, sampled from the viewer counts. */
function samplePeaks() {
  if (!session) return;
  const v = stats.view();
  if (!v.live) return;
  session.lastLive = lastLive = Date.now();
  for (const x of v.viewers) if (x.count != null) session.peaks[x.platform] = Math.max(session.peaks[x.platform] || 0, x.count);
  session.peakTotal = Math.max(session.peakTotal, v.totalViewers || 0);
  saveCurrent();
}

/** Nothing live for a while: the stream is over. Saves it and tells the recap. */
function maybeEnd(force = false) {
  if (!session) return null;
  if (!force && (stats.view().live || Date.now() - lastLive < QUIET_ENDS)) return null;
  const done = session;
  done.end = done.lastLive || Date.now();
  session = null;
  try { fs.rmSync(CURRENT, { force: true }); } catch { /* gone */ }
  if (done.messages || done.followers.length || Object.keys(done.gifters).length) {
    write(path.join(SESSIONS, `${done.id}.json`), done);
    pruneSessions();
    log('history', `stream over: ${done.messages} messages`);
    events.emit('end', summary(done));
  }
  return done;
}

function sessionFiles() {
  try { return fs.readdirSync(SESSIONS).filter(f => /^[\w-]+\.json$/.test(f)).sort(); } catch { return []; }
}
const completedCount = () => sessionFiles().length;
function pruneSessions() { const f = sessionFiles(); for (const x of f.slice(0, Math.max(0, f.length - MAX_SESSIONS))) try { fs.rmSync(path.join(SESSIONS, x)); } catch { /* ignore */ } }

/* ---------- what the panel, the recap and the credits get ---------- */
const top = (obj, by, n) => Object.values(obj).sort((a, b) => b[by] - a[by]).slice(0, n);

/** A stream in plain numbers: { id, start, end, duration, messages, peaks, peakTotal, topChatters, topGifters, followers, subs, biggest, firstTimers, chatters } */
function summary(s) {
  if (!s) return null;
  const end = s.end || Date.now();
  return {
    id: s.id, start: s.start, end, live: !s.end, duration: end - s.start, messages: s.messages, perPlatform: s.perPlatform,
    peaks: s.peaks, peakTotal: s.peakTotal, chatterCount: Object.keys(s.chatters).length,
    topChatters: top(s.chatters, 'c', 10).map(x => ({ name: x.n, platform: x.p, count: x.c })),
    topGifters: top(s.gifters, 'v', 10).map(x => ({ name: x.n, platform: x.p, value: Math.round(x.v * 100) / 100, count: x.c })),
    followers: s.followers.map(x => ({ name: x.n, platform: x.p })), subs: s.subs.map(x => ({ name: x.n, platform: x.p })),
    biggest: s.biggest ? { name: s.biggest.n, platform: s.biggest.p, what: s.biggest.what, value: s.biggest.v } : null,
    firstTimers: s.firstTimers.slice(0, 200),
    // everyone, for the credits roll
    chatters: top(s.chatters, 'c', 500).map(x => ({ name: x.n, platform: x.p })),
    gifters: top(s.gifters, 'v', 200).map(x => ({ name: x.n, platform: x.p })),
  };
}

/** The stream going on now, or the last one when nothing is live. */
function latest() {
  if (session) return summary(session);
  const f = sessionFiles().pop();
  return f ? summary(read(path.join(SESSIONS, f), null)) : null;
}
function list() {
  return sessionFiles().reverse().slice(0, 30).map(f => { const s = read(path.join(SESSIONS, f), null); return s && { id: s.id, start: s.start, end: s.end, messages: s.messages, peakTotal: s.peakTotal }; }).filter(Boolean);
}
function get(id) {
  if (session && session.id === id) return summary(session);
  if (!/^[\w-]{1,60}$/.test(String(id))) return null;
  return summary(read(path.join(SESSIONS, `${id}.json`), null));
}

/** One person, for the viewer card: everything Mergio knows about them on every platform under that name. */
function viewer(platform, idOrName) {
  const want = String(idOrName || '').toLowerCase();
  const exact = viewers[`${platform}:${want}`];
  const sameName = Object.entries(viewers).filter(([, v]) => v.n.toLowerCase() === (exact?.n || want).toLowerCase()).slice(0, 10);
  const all = exact ? [[`${platform}:${want}`, exact], ...sameName.filter(([k]) => k !== `${platform}:${want}`)] : sameName;
  if (!all.length) return null;
  const [k0, v0] = all[0];
  return {
    name: v0.n, key: k0, firstSeen: Math.min(...all.map(([, v]) => v.f)), lastSeen: Math.max(...all.map(([, v]) => v.l)),
    streams: Math.max(...all.map(([, v]) => v.s)), messages: all.reduce((n, [, v]) => n + v.m, 0), gifts: Math.round(all.reduce((n, [, v]) => n + v.g, 0) * 100) / 100,
    followedAt: Math.max(0, ...all.map(([, v]) => v.fo || 0)) || null,
    platforms: [...new Set(all.map(([, v]) => v.p))],
    thisStream: session ? all.reduce((n, [k]) => n + (session.chatters[k]?.c || 0), 0) : 0,
  };
}

/** The recap as CSV (one row per person, plus the totals). */
function csv(s) {
  const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = [['Stream', new Date(s.start).toISOString(), 'Duration (min)', Math.round(s.duration / 60000)], ['Messages', s.messages], ['Peak viewers (all)', s.peakTotal],
    ...Object.entries(s.peaks).map(([p, n]) => [`Peak viewers (${p})`, n]), [],
    ['Type', 'Name', 'Platform', 'Count / value'],
    ...s.topChatters.map(x => ['Top chatter', x.name, x.platform, x.count]),
    ...s.topGifters.map(x => ['Top gifter', x.name, x.platform, x.value]),
    ...s.followers.map(x => ['New follower', x.name, x.platform, '']),
    ...s.subs.map(x => ['Subscriber', x.name, x.platform, '']),
    ...(s.biggest ? [['Biggest gift', s.biggest.name, s.biggest.platform, s.biggest.what]] : [])];
  return rows.map(r => r.map(q).join(',')).join('\r\n');
}

function start(manager) {
  setInterval(() => { samplePeaks(); maybeEnd(); }, 30e3).unref?.();
  // a stream left open from before a restart may already be over
  setTimeout(() => maybeEnd(), 60e3).unref?.();
  return manager;
}

function forget() {
  viewers = {}; session = null;
  try { fs.rmSync(DIR, { recursive: true, force: true }); } catch (e) { log('history', `could not clear: ${e.message}`); }
}

module.exports = { observe, start, latest, list, get, viewer, csv, summary, maybeEnd, forget, events, keyOf };
