/* Giveaways across every chat: viewers type !join (any platform) while entries are open; you draw a winner
 * and the Stage overlay plays the reveal (a roulette strip or a gacha capsule). Draw again picks someone else.
 * Everything lives in memory; the winners of this session are kept for the Giveaways page. */
const { EventEmitter } = require('node:events');
const { randomInt } = require('node:crypto');
const settings = require('./settings');
const stage = require('./stage');

const events = new EventEmitter();
const REEL = 44;          // names on the roulette strip; the winner lands on WIN_AT
const WIN_AT = 38;
let g = null;             // { id, prize, command, who, phase: open|drawn, entrants: Map, winners: [], reel, drawAt, started }
let past = [];            // [{ prize, winner, count, at }]
let pushTimer = null;

const textOf = m => (m.parts || []).map(p => (p.type === 'text' ? p.text : p.name) || '').join('').trim();
const clean = (s, max) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const person = m => ({ key: `${m.platform}:${m.user?.id || m.user?.name}`, name: clean(m.user?.name || 'Someone', 60), platform: m.platform, avatar: /^https:\/\//.test(m.user?.avatar || '') ? m.user.avatar : '' });

/** Who may join: everyone, or only subscribers/members (and VIPs, mods and you). */
function allowed(m, who) {
  if (who !== 'subs') return true;
  const r = m.user?.roles || {};
  return !!(r.broadcaster || r.mod || r.vip || r.sub || r.member);
}

function publicView() {
  if (!g) return null;
  const list = [...g.entrants.values()];
  return {
    id: g.id, prize: g.prize, command: g.command, who: g.who, phase: g.phase, style: settings.get().giveaway.style,
    count: list.length, recent: list.slice(-8).reverse().map(({ name, platform, avatar }) => ({ name, platform, avatar })),
    winner: g.winners[g.winners.length - 1] || null, reel: g.reel, winAt: WIN_AT, drawAt: g.drawAt,
  };
}
const view = () => ({ giveaway: publicView(), entrants: g ? [...g.entrants.values()].map(({ name, platform }) => ({ name, platform })) : [], winners: g ? g.winners : [], past });

function push(now = false) {
  const go = () => { pushTimer = null; stage.set('giveaway', publicView()); events.emit('change', view()); };
  if (now) { clearTimeout(pushTimer); return go(); }
  if (!pushTimer) pushTimer = setTimeout(go, 300);
}

function start({ prize, command, who }) {
  const G = settings.get().giveaway;
  const cmd = clean(command || G.command, 20).split(' ')[0].toLowerCase() || '!join';
  g = { id: `ga${Date.now().toString(36)}`, prize: clean(prize, 100), command: cmd, who: who === 'subs' ? 'subs' : 'everyone', phase: 'open', entrants: new Map(), winners: [], reel: [], drawAt: 0, started: Date.now() };
  push(true);
  return view();
}

/** Picks a winner nobody picked before in this giveaway and builds the strip the overlay spins. */
function draw() {
  if (!g) throw new Error('Start a giveaway first.');
  const pool = [...g.entrants.values()].filter(p => !g.winners.some(w => w.key === p.key));
  if (!pool.length) throw new Error(g.entrants.size ? 'Everyone who joined has already won.' : 'Nobody has joined yet.');
  const win = pool[randomInt(pool.length)];
  const names = [...g.entrants.values()];
  g.reel = Array.from({ length: REEL }, (_, i) => {
    const p = i === WIN_AT ? win : names[randomInt(names.length)];
    return { name: p.name, platform: p.platform, avatar: p.avatar };
  });
  g.winners.push(win);
  g.phase = 'drawn';
  g.drawAt = Date.now();
  past.unshift({ prize: g.prize, winner: { name: win.name, platform: win.platform }, count: g.entrants.size, at: g.drawAt });
  past = past.slice(0, 20);
  push(true);
  return view();
}

/** Opens entries again (after a draw, to let more people in). */
function reopen() { if (g) { g.phase = 'open'; push(true); } return view(); }
function hide() { stage.set('giveaway', null); events.emit('change', view()); return view(); }
function show() { if (g) push(true); return view(); }
function clear() { g = null; stage.set('giveaway', null); events.emit('change', view()); return view(); }

function onMessage(m) {
  if (!g || g.phase !== 'open' || m.type !== 'chat' || !settings.get().giveaway.enabled) return;
  if (textOf(m).toLowerCase().split(/\s+/)[0] !== g.command) return;
  if (!allowed(m, g.who)) return;
  const p = person(m);
  if (g.entrants.has(p.key)) return;
  g.entrants.set(p.key, p);
  push();
}

function listen(manager) { manager.on('message', onMessage); }

module.exports = { start: listen, startGiveaway: start, draw, reopen, hide, show, clear, view, onMessage, events, WIN_AT };
