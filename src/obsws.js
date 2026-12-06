/* Gift -> OBS actions: talks to OBS through obs-websocket (built into OBS 28+, Tools > WebSocket Server
 * Settings). When an alert fits one of your rules, Mergio switches scene, shows a source for a few seconds
 * or restarts a media source (a sound or video), then switches back if you like. Actions run one after
 * another so two big gifts at once don't fight over the scene. Protocol: obs-websocket 5 (rpcVersion 1). */
const WebSocket = require('ws');
const { createHash, randomUUID } = require('node:crypto');
const { EventEmitter } = require('node:events');
const settings = require('./settings');
const { log } = require('./util');

const events = new EventEmitter();
let ws = null, ready = false, lastError = '', retry = 0, retryTimer = null, wantOpen = false;
const pending = new Map(); // requestId -> { resolve, reject, timer }
const queue = [];
let running = false;
const recent = [];         // the last actions, for the page

const sha = s => createHash('sha256').update(s).digest('base64');
/** obs-websocket's answer to its challenge: base64(sha256(base64(sha256(password + salt)) + challenge)) */
const authFor = (password, salt, challenge) => sha(sha(password + salt) + challenge);

function status() { return { enabled: settings.get().obsActions.enabled, connected: ready, error: ready ? '' : lastError, recent }; }
const changed = () => events.emit('change', status());

function close() {
  wantOpen = false;
  clearTimeout(retryTimer);
  if (ws) { try { ws.terminate(); } catch { /* gone */ } }
  ws = null; ready = false;
  for (const p of pending.values()) { clearTimeout(p.timer); p.reject(new Error('Not connected to OBS')); }
  pending.clear();
}

function connect() {
  const A = settings.get().obsActions, adv = settings.get().advanced;
  close();
  if (!A.enabled) { changed(); return; }
  wantOpen = true;
  const url = process.env.MERGIO_OBS_WS || `ws://${A.host}:${A.port}`;
  const sock = new WebSocket(url, 'obswebsocket.json', { handshakeTimeout: 5000 });
  ws = sock;
  sock.on('message', raw => {
    let msg; try { msg = JSON.parse(raw); } catch { return; }
    const d = msg.d || {};
    if (msg.op === 0) { // Hello: say who we are (and answer the password challenge)
      const ident = { rpcVersion: 1, eventSubscriptions: 0 };
      if (d.authentication) {
        if (!adv.obsPassword) { lastError = 'OBS asks for a password. Copy it from OBS (Tools > WebSocket Server Settings > Show Connect Info).'; sock.close(); return; }
        ident.authentication = authFor(adv.obsPassword, d.authentication.salt, d.authentication.challenge);
      }
      sock.send(JSON.stringify({ op: 1, d: ident }));
    } else if (msg.op === 2) { ready = true; retry = 0; lastError = ''; log('obs', 'connected to obs-websocket'); changed(); }
    else if (msg.op === 7) {
      const p = pending.get(d.requestId);
      if (!p) return;
      pending.delete(d.requestId); clearTimeout(p.timer);
      d.requestStatus?.result ? p.resolve(d.responseData || {}) : p.reject(new Error(d.requestStatus?.comment || `OBS said no (${d.requestStatus?.code})`));
    }
  });
  sock.on('close', code => {
    if (ws !== sock) return;
    ready = false;
    if (code === 4009) lastError = 'The OBS password is wrong.';
    else if (code === 4010) lastError = 'This OBS is too old: update to OBS 28 or newer.';
    else if (!lastError) lastError = 'Lost the connection to OBS.';
    changed();
    if (wantOpen && code !== 4009) { clearTimeout(retryTimer); retryTimer = setTimeout(connect, Math.min(30000, 2000 * 2 ** retry++)); retryTimer.unref?.(); }
  });
  sock.on('error', e => { lastError = /ECONNREFUSED/.test(e.message) ? 'OBS isn’t open, or its WebSocket server is off (Tools > WebSocket Server Settings).' : e.message; });
}

function request(requestType, requestData = {}) {
  return new Promise((resolve, reject) => {
    if (!ready || !ws) return reject(new Error('Not connected to OBS'));
    const requestId = randomUUID();
    const timer = setTimeout(() => { pending.delete(requestId); reject(new Error('OBS didn’t answer')); }, 5000);
    pending.set(requestId, { resolve, reject, timer });
    ws.send(JSON.stringify({ op: 6, d: { requestType, requestId, requestData } }));
  });
}

/** Scenes and their sources, and the media inputs, for the page's dropdowns. */
async function lists() {
  const { scenes = [] } = await request('GetSceneList');
  const out = [];
  for (const s of scenes.slice().reverse()) {
    const { sceneItems = [] } = await request('GetSceneItemList', { sceneName: s.sceneName }).catch(() => ({}));
    out.push({ name: s.sceneName, sources: sceneItems.map(i => i.sourceName) });
  }
  const { inputs = [] } = await request('GetInputList').catch(() => ({}));
  return { scenes: out, media: inputs.filter(i => /ffmpeg_source|vlc_source/.test(i.inputKind)).map(i => i.inputName) };
}

const wait = ms => new Promise(r => setTimeout(r, ms));
/** Does one action: { do: scene|show|media, scene, source, seconds, back } */
async function perform(a) {
  const secs = Math.max(1, Math.min(120, Number(a.seconds) || 5));
  if (a.do === 'scene') {
    const { currentProgramSceneName: before } = await request('GetCurrentProgramScene');
    await request('SetCurrentProgramScene', { sceneName: a.scene });
    if (a.back && before && before !== a.scene) { await wait(secs * 1000); await request('SetCurrentProgramScene', { sceneName: before }); }
  } else if (a.do === 'show') {
    const { sceneItemId } = await request('GetSceneItemId', { sceneName: a.scene, sourceName: a.source });
    await request('SetSceneItemEnabled', { sceneName: a.scene, sceneItemId, sceneItemEnabled: true });
    await wait(secs * 1000);
    await request('SetSceneItemEnabled', { sceneName: a.scene, sceneItemId, sceneItemEnabled: false });
  } else if (a.do === 'media') {
    await request('TriggerMediaInputAction', { inputName: a.source, mediaAction: 'OBS_WEBSOCKET_MEDIA_INPUT_ACTION_RESTART' });
  }
}

function enqueue(a, why) {
  if (queue.length >= 10) return; // a gift storm: don't line up minutes of scene switches
  queue.push({ a, why });
  if (!running) drain();
}
async function drain() {
  running = true;
  while (queue.length) {
    const { a, why } = queue.shift();
    let ok = true, error = '';
    try { await perform(a); } catch (e) { ok = false; error = e.message; log('obs', `action failed: ${e.message}`); }
    recent.unshift({ at: Date.now(), why, what: describe(a), ok, error });
    recent.length = Math.min(recent.length, 12);
    changed();
  }
  running = false;
}
const describe = a => (a.do === 'scene' ? `Switch to ${a.scene}${a.back ? ` for ${a.seconds}s` : ''}` : a.do === 'show' ? `Show ${a.source} for ${a.seconds}s` : `Play ${a.source}`);

/* ---------- which alerts fit a rule (the same sizes as the alerts overlay) ---------- */
const TIER_STEPS = { gift: [100, 1000, 10000], kicks: [100, 1000, 10000], cheer: [100, 1000, 10000], superchat: [5, 20, 100], hypechat: [5, 20, 100], supersticker: [5, 20, 100],
  giftsub: [5, 10, 50], giftmember: [5, 10, 50], raid: [10, 50, 250], host: [10, 50, 250], sub: [6, 12, 24] };
const TIERS = ['common', 'rare', 'epic', 'legendary'];
function tierOf(m) {
  const ev = m.event || {}, steps = TIER_STEPS[ev.kind];
  const v = Number(ev.value) || Number(ev.diamonds) || parseFloat(String(ev.amount || '').replace(/[^\d.]/g, '')) || 0;
  if (!steps) return ev.kind === 'follow' ? 0 : ev.kind === 'milestone' ? 2 : 1;
  const t = v >= steps[2] ? 3 : v >= steps[1] ? 2 : v >= steps[0] ? 1 : 0;
  return ev.kind === 'sub' ? Math.max(1, t) : t;
}
function fits(r, m) {
  const ev = m.event || {};
  if (r.platform !== 'any' && r.platform !== m.platform) return false;
  if (r.when === 'tier') return TIERS.indexOf(r.tier) <= tierOf(m); // this tier or bigger
  if (r.when === 'kind') return (ev.kind || m.type) === r.kind;
  return !!r.gift && `${ev.title || ''} ${ev.amount || ''} ${ev.name || ''}`.toLowerCase().includes(r.gift.toLowerCase());
}

const done = new Set();
function onMessage(m) {
  const A = settings.get().obsActions;
  if (!A.enabled || !m.event || ['chat', 'join', 'like', 'share'].includes(m.type) || done.has(m.id)) return;
  const r = A.rules.find(x => x.scene || x.source ? fits(x, m) : false);
  if (!r) return;
  done.add(m.id); // a gift combo counting up is the same alert
  if (done.size > 500) done.delete(done.values().next().value);
  enqueue(r, `${m.user?.name || 'Someone'} · ${ev(m)}`);
}
const ev = m => `${m.event.title || m.type}${m.event.amount ? ` ${m.event.amount}` : ''}`.trim();

function start(manager) {
  manager.on('message', onMessage);
  connect();
}
/** Settings changed: reconnect when the address, password or switch changed. */
let lastKey = '';
function onSettings() {
  const A = settings.get().obsActions, key = `${A.enabled}|${A.host}|${A.port}|${settings.get().advanced.obsPassword}`;
  if (key !== lastKey) { lastKey = key; connect(); }
}

module.exports = { start, connect, close, status, lists, perform, request, onSettings, onMessage, fits, tierOf, authFor, events, describe };
