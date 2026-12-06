'use strict';
/**
 * Stream info: one form for your title, description, tags, game and thumbnail, sent to every platform you're
 * signed in to (Twitch, YouTube, Kick, Facebook). Presets keep a whole set per game or show; "apply when I go
 * live" sends it by itself once per stream. Kept in DATA_DIR/streaminfo.json, next to config.json.
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const auth = require('./auth');
const twitch = require('./twitch');
const youtube = require('./youtube');
const kick = require('./kick');
const facebook = require('./facebook');
const settings = require('../settings');
const { DATA_DIR, log } = require('../util');

const FILE = path.join(DATA_DIR, 'streaminfo.json');
const THUMBS = path.join(DATA_DIR, 'stream-thumbs');
const APIS = { twitch, youtube, kick, facebook };
const ORDER = ['twitch', 'youtube', 'kick', 'facebook'];
const MAX_PRESETS = 20;
const MAX_RECENT = 12;
const QUIET_ENDS = 15 * 60e3; // nothing live for this long: the next going live is a new stream
const GAME_IN = ['none', 'title', 'tags', 'both', 'description'];

const DEFAULT_INFO = {
  title: '', description: '', tags: [],
  game: { name: '', twitch: null, kick: null },
  thumbnail: false,                      // a picture is saved (stream-thumbs/current.jpg)
  platforms: { twitch: true, youtube: true, kick: true, facebook: true }, // which ones "Apply" changes
  titles: { twitch: '', youtube: '', kick: '', facebook: '' },             // a title just for one platform ('' = the shared one)
  twitch: { language: '' },
  youtube: { categoryId: '20', privacy: 'public', latency: 'normal', dvr: true, embed: true, autoStart: true, autoStop: true, madeForKids: 'keep', gameIn: 'tags', titleFormat: '{title} | {game}' },
};

/* ---------- keeping what's saved well formed ---------- */
const text = (v, max) => String(v ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').slice(0, max);
const line = (v, max) => text(v, max).replace(/[\r\n]+/g, ' ').trim();
const bool = (v, d) => (typeof v === 'boolean' ? v : d);
const oneOf = (v, list, d) => (list.includes(v) ? v : d);
const game = g => (g && typeof g === 'object' && /^\d{1,20}$/.test(String(g.id || '')) ? { id: String(g.id), name: line(g.name, 120), picture: /^https:\/\/[^\s"<>]+$/.test(g.picture || '') ? g.picture : '' } : null);

function cleanInfo(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const d = DEFAULT_INFO;
  const y = r.youtube || {};
  return {
    title: line(r.title, 300),
    description: text(r.description, 5000).replace(/\r\n?/g, '\n'),
    tags: (Array.isArray(r.tags) ? r.tags : String(r.tags || '').split(',')).map(t => line(t, 100)).filter(Boolean).slice(0, 40),
    game: { name: line(r.game?.name, 120), twitch: game(r.game?.twitch), kick: game(r.game?.kick) },
    thumbnail: !!r.thumbnail,
    platforms: Object.fromEntries(ORDER.map(p => [p, bool(r.platforms?.[p], d.platforms[p])])),
    titles: Object.fromEntries(ORDER.map(p => [p, line(r.titles?.[p], 300)])),
    twitch: { language: /^[a-z]{2}(-[a-z]{2})?$|^other$|^$/i.test(r.twitch?.language || '') ? String(r.twitch?.language || '').toLowerCase() : '' },
    youtube: {
      categoryId: youtube.CATEGORIES.some(c => c[0] === String(y.categoryId)) ? String(y.categoryId) : d.youtube.categoryId,
      privacy: oneOf(y.privacy, youtube.PRIVACY, d.youtube.privacy),
      latency: oneOf(y.latency, youtube.LATENCY, d.youtube.latency),
      dvr: bool(y.dvr, d.youtube.dvr), embed: bool(y.embed, d.youtube.embed),
      autoStart: bool(y.autoStart, d.youtube.autoStart), autoStop: bool(y.autoStop, d.youtube.autoStop),
      madeForKids: y.madeForKids === true || y.madeForKids === false ? y.madeForKids : 'keep',
      gameIn: oneOf(y.gameIn, GAME_IN, d.youtube.gameIn),
      titleFormat: line(y.titleFormat, 120) || d.youtube.titleFormat,
    },
  };
}

function load() {
  let s = {};
  try { s = JSON.parse(fs.readFileSync(FILE, 'utf8')) || {}; } catch (e) { if (e.code !== 'ENOENT') log('stream', `could not read stream info: ${e.message}`); }
  return {
    info: cleanInfo(s.info),
    presets: (Array.isArray(s.presets) ? s.presets : []).filter(p => p && /^[\w-]{6,40}$/.test(p.id || '')).slice(0, MAX_PRESETS)
      .map(p => ({ id: p.id, name: line(p.name, 40) || 'Preset', at: Number(p.at) || 0, info: cleanInfo(p.info) })),
    recent: (Array.isArray(s.recent) ? s.recent : []).map(g => ({ name: line(g?.name, 120), twitch: game(g?.twitch), kick: game(g?.kick) })).filter(g => g.name).slice(0, MAX_RECENT),
    auto: { onLive: !!s.auto?.onLive, preset: /^[\w-]{6,40}$/.test(s.auto?.preset || '') ? s.auto.preset : '' },
    lastLive: Object.fromEntries(ORDER.map(p => [p, Number(s.lastLive?.[p]) || 0])),
    applied: (Array.isArray(s.applied) ? s.applied : []).filter(k => typeof k === 'string').slice(-30),
    history: (Array.isArray(s.history) ? s.history : []).slice(0, 10),
  };
}
let store = load();

function persist() {
  const tmp = `${FILE}.tmp`;
  try { fs.writeFileSync(tmp, JSON.stringify(store, null, 2), { mode: 0o600 }); fs.renameSync(tmp, FILE); }
  catch (e) { try { fs.writeFileSync(FILE, JSON.stringify(store, null, 2), { mode: 0o600 }); } catch { log('stream', `could not save stream info: ${e.message}`); } }
}

/* ---------- thumbnails ---------- */
const thumbFile = id => path.join(THUMBS, `${id === 'current' ? 'current' : String(id).replace(/[^\w-]/g, '')}.img`);
const MAX_THUMB = 2 * 1024 * 1024; // YouTube's limit

/** The picture's type from its first bytes: JPEG or PNG only. */
function imageType(buf) {
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  return '';
}

/** A data: link from the panel (it already shrank the picture to 1280×720) -> saved as the current thumbnail. */
function setThumbnail(dataUrl) {
  if (dataUrl === null) { try { fs.rmSync(thumbFile('current'), { force: true }); } catch { /* gone */ } store.info.thumbnail = false; persist(); return view(); }
  const m = /^data:image\/(?:jpeg|png);base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ''));
  if (!m) throw new Error('Pick a JPG or PNG picture.');
  const buf = Buffer.from(m[1], 'base64');
  if (!imageType(buf)) throw new Error('Pick a JPG or PNG picture.');
  if (buf.length > MAX_THUMB) throw new Error('That picture is too big. YouTube takes up to 2 MB.');
  fs.mkdirSync(THUMBS, { recursive: true });
  fs.writeFileSync(thumbFile('current'), buf, { mode: 0o600 });
  store.info.thumbnail = true; persist();
  return view();
}

function thumbnail(id = 'current') {
  try { const buf = fs.readFileSync(thumbFile(id)); const type = imageType(buf); return type ? { buf, type } : null; } catch { return null; }
}

/* ---------- the form, presets and recent games ---------- */
function setInfo(patch) {
  const keepThumb = store.info.thumbnail;
  store.info = cleanInfo({ ...store.info, ...(patch && typeof patch === 'object' ? patch : {}), thumbnail: keepThumb });
  const g = store.info.game;
  if (g.name && (g.twitch || g.kick)) {
    store.recent = [{ name: g.name, twitch: g.twitch, kick: g.kick }, ...store.recent.filter(r => r.name.toLowerCase() !== g.name.toLowerCase())].slice(0, MAX_RECENT);
  }
  persist();
  return view();
}

function preset(action, { id, name } = {}) {
  const clean = n => line(n, 40);
  const i = store.presets.findIndex(p => p.id === id);
  if (action === 'save') {
    if (i >= 0) { store.presets[i] = { ...store.presets[i], name: clean(name) || store.presets[i].name, at: Date.now(), info: structuredClone(store.info) }; copyThumb('current', id); }
    else {
      if (store.presets.length >= MAX_PRESETS) throw new Error(`Up to ${MAX_PRESETS} presets. Delete one first.`);
      const nid = crypto.randomBytes(6).toString('hex');
      store.presets.push({ id: nid, name: clean(name) || store.info.game.name || `Preset ${store.presets.length + 1}`, at: Date.now(), info: structuredClone(store.info) });
      copyThumb('current', nid);
    }
  } else if (action === 'load') {
    if (i < 0) throw new Error('That preset is gone.');
    store.info = structuredClone(store.presets[i].info);
    copyThumb(id, 'current');
  } else if (action === 'rename') {
    if (i < 0) throw new Error('That preset is gone.');
    store.presets[i].name = clean(name) || store.presets[i].name;
  } else if (action === 'delete') {
    if (i >= 0) { store.presets.splice(i, 1); try { fs.rmSync(thumbFile(id), { force: true }); } catch { /* gone */ } }
    if (store.auto.preset === id) store.auto.preset = '';
  } else throw new Error('Unknown action.');
  persist();
  return view();
}

function copyThumb(from, to) {
  try {
    if (fs.existsSync(thumbFile(from))) { fs.mkdirSync(THUMBS, { recursive: true }); fs.copyFileSync(thumbFile(from), thumbFile(to)); }
    else fs.rmSync(thumbFile(to), { force: true });
  } catch (e) { log('stream', `thumbnail copy failed: ${e.message}`); }
}

function setAuto({ onLive, preset: p }) {
  if (onLive !== undefined) {
    if (onLive && !store.auto.onLive) check(true);
    store.auto.onLive = !!onLive;
  }
  if (p !== undefined) store.auto.preset = store.presets.some(x => x.id === p) ? p : '';
  persist();
  return view();
}

/* ---------- applying ---------- */
const fill = (tpl, vars) => String(tpl).replace(/\{(title|game)\}/g, (m, k) => vars[k] || '').replace(/\s*[|·-]\s*$/, '').replace(/^\s*[|·-]\s*/, '').trim();

/** What each platform gets from the form. */
function forPlatform(p, info) {
  const g = info.game.name;
  const title = fill(info.titles[p] || info.title, { game: g });
  if (p === 'twitch') return { title, game: info.game.twitch, tags: info.tags, language: info.twitch.language || undefined };
  if (p === 'kick') return { title, game: info.game.kick, tags: info.tags };
  if (p === 'facebook') return { title, description: info.description };
  // YouTube has no game field: put it where you chose
  const y = info.youtube;
  const inTitle = g && (y.gameIn === 'title' || y.gameIn === 'both') && !title.toLowerCase().includes(g.toLowerCase());
  const inTags = g && (y.gameIn === 'tags' || y.gameIn === 'both');
  const inDesc = g && y.gameIn === 'description' && !info.description.toLowerCase().includes(g.toLowerCase());
  return {
    title: inTitle ? fill(y.titleFormat, { title, game: g }) : title,
    description: inDesc ? `${info.description ? `${info.description}\n\n` : ''}Playing: ${g}` : info.description,
    tags: inTags ? [g, ...info.tags] : info.tags,
    categoryId: y.categoryId, privacy: y.privacy, latency: y.latency, dvr: y.dvr, embed: y.embed, autoStart: y.autoStart, autoStop: y.autoStop, madeForKids: y.madeForKids,
    thumbnail: info.thumbnail ? thumbnail('current')?.buf : undefined, thumbnailType: info.thumbnail ? thumbnail('current')?.type : undefined,
  };
}

const ready = p => (p === 'facebook' ? facebook.connected() : !!auth.account(p));
let busy = null;

/**
 * Sends the form to the platforms (all chosen and signed-in ones, or just `only`).
 * Returns { at, results: [{ platform, ok, error?, warnings[] }] } and remembers it.
 */
function apply({ only, info = store.info, auto = false } = {}) {
  if (busy) return busy;
  busy = (async () => {
    const list = ORDER.filter(p => (only ? only.includes(p) : info.platforms[p]) && ready(p));
    const results = [];
    for (const p of list) {
      try {
        const r = await APIS[p].apply(forPlatform(p, info));
        results.push({ platform: p, ok: true, warnings: r.warnings || [] });
      } catch (e) {
        log('stream', `${p}: could not apply stream info: ${e.message}`);
        results.push({ platform: p, ok: false, error: e.message, signedOut: !!e.signedOut, warnings: [] });
      }
    }
    const entry = { at: Date.now(), auto, title: info.title, results };
    if (results.length) { store.history = [entry, ...store.history].slice(0, 10); persist(); }
    onChange(view());
    return entry;
  })().finally(() => { busy = null; });
  return busy;
}

/** What each signed-in platform says now, so the form can start from it. */
async function current(p) {
  if (!APIS[p]) throw new Error('Unknown platform.');
  if (!ready(p)) throw new Error('Sign in first.');
  return APIS[p].current();
}

async function searchGames(p, q) {
  if (p !== 'twitch' && p !== 'kick') throw new Error('Only Twitch and Kick have games to pick.');
  if (!auth.account(p)) throw new Error(`Sign in to ${p === 'twitch' ? 'Twitch' : 'Kick'} to search its games.`);
  return APIS[p].searchGames(q);
}

/* ---------- applying by itself when you go live ---------- */
let manager = null, onChange = () => {};

/**
 * Once per stream on each platform: a YouTube stream (also one that's only scheduled, so latency can still
 * change) by its video id; Twitch, Kick and Facebook when they go live after being off for a while.
 */
function check(markOnly = false) {
  if (!manager || (!store.auto.onLive && !markOnly)) return;
  const now = Date.now();
  const due = [];
  for (const s of settings.get().sources) {
    const c = manager.running.get(s.id);
    const p = s.platform;
    if (!c || s.enabled === false || !Object.hasOwn(store.lastLive, p) || !ready(p)) continue;
    const info = c.liveInfo?.();
    if (!info) continue;
    if (p !== 'youtube' && !info.started) continue;
    const key = info.videoId ? `${p}:${info.videoId}` : '';
    const isNew = key ? !store.applied.includes(key) : now - store.lastLive[p] > QUIET_ENDS;
    store.lastLive[p] = now;
    if (!isNew || due.includes(p)) continue;
    if (key) store.applied = [...store.applied, key].slice(-30);
    due.push(p);
  }
  if (!due.length) return;
  persist();
  if (markOnly) return; // switched on mid-stream: the streams already running keep what they have
  const p = store.presets.find(x => x.id === store.auto.preset);
  if (p) copyThumb(p.id, 'current');
  const info = p ? p.info : store.info;
  const only = due.filter(x => info.platforms[x]);
  if (!only.length) return;
  log('stream', `going live: applying ${p ? `preset "${p.name}"` : 'stream info'} to ${only.join(', ')}`);
  apply({ only, info, auto: true });
}

function start(m, opts = {}) {
  manager = m;
  onChange = opts.onChange || onChange;
  manager.on('status', () => setTimeout(check, 100));
  setInterval(check, 20e3).unref?.();
}

/* ---------- what the panel sees ---------- */
function view() {
  const acc = auth.view();
  return {
    info: store.info, presets: store.presets.map(p => ({ id: p.id, name: p.name, at: p.at, game: p.info.game.name, thumbnail: !!p.info.thumbnail })),
    recent: store.recent, auto: store.auto, history: store.history,
    accounts: { ...acc, facebook: { connected: facebook.connected(), user: null, app: { ready: true, own: true } } },
    signIn: { twitch: twitch.signInView() },
    limits: { twitch: twitch.LIMITS, youtube: youtube.LIMITS, kick: kick.LIMITS, facebook: facebook.LIMITS },
    youtubeCategories: youtube.CATEGORIES,
    follows: require('./follows').view(), // Twitch follow and YouTube subscriber alerts
    busy: !!busy,
  };
}

module.exports = { DEFAULT_INFO, cleanInfo, forPlatform, view, setInfo, preset, setAuto, setThumbnail, thumbnail, apply, current, searchGames, start, check, APIS, auth };
