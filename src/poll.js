/* Polls across every chat: viewers vote by typing the number of an option (1, 2, 3…) or "!vote 2" on any
 * platform. One vote per person (a new number changes it). The bars show live on the Stage overlay; when
 * the poll ends the winner lights up for a while. Polls live in memory, with the last few results kept. */
const { EventEmitter } = require('node:events');
const settings = require('./settings');
const stage = require('./stage');

const events = new EventEmitter();
const MAX_OPTIONS = 6;
let poll = null;          // { id, question, options: [{ text, votes, by: {platform: n} }], started, endsAt, ended, voters: Map }
let past = [];            // the last results
let endTimer = null, hideTimer = null, pushTimer = null;

const textOf = m => (m.parts || []).map(p => (p.type === 'text' ? p.text : p.name) || '').join('').trim();
const clean = (s, max) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

function total(p = poll) { return p ? p.options.reduce((n, o) => n + o.votes, 0) : 0; }
function winners(p = poll) {
  const top = Math.max(...p.options.map(o => o.votes));
  return top > 0 ? p.options.map((o, i) => (o.votes === top ? i : -1)).filter(i => i >= 0) : [];
}
/** What the control panel and the Stage overlay see (no voter list). */
function publicPoll(p = poll) {
  if (!p) return null;
  return { id: p.id, question: p.question, options: p.options.map(o => ({ text: o.text, votes: o.votes, by: o.by })), total: total(p), started: p.started, endsAt: p.endsAt, ended: p.ended, hidden: !!p.hidden, winners: p.ended ? winners(p) : [] };
}
const view = () => ({ poll: publicPoll(), past });

/** Sends the new numbers out, at most a few times a second while votes pour in. */
function push(now = false) {
  const go = () => { pushTimer = null; if (poll && !poll.hidden) stage.set('poll', publicPoll()); events.emit('change', view()); };
  if (now) { clearTimeout(pushTimer); return go(); }
  if (!pushTimer) pushTimer = setTimeout(go, 250);
}

function start({ question, options, duration }) {
  const opts = (Array.isArray(options) ? options : []).map(o => clean(o, 80)).filter(Boolean).slice(0, MAX_OPTIONS);
  if (opts.length < 2) throw new Error('A poll needs at least two answers.');
  const secs = Math.max(0, Math.min(3600, Math.round(Number(duration) || 0)));
  clearTimeout(endTimer); clearTimeout(hideTimer);
  poll = { id: `poll${Date.now().toString(36)}`, question: clean(question, 140), options: opts.map(text => ({ text, votes: 0, by: {} })), started: Date.now(), endsAt: secs ? Date.now() + secs * 1000 : 0, ended: false, voters: new Map(), hidden: false };
  if (secs) { endTimer = setTimeout(end, secs * 1000); endTimer.unref?.(); }
  push(true);
  return view();
}

function end() {
  if (!poll || poll.ended) return view();
  clearTimeout(endTimer);
  poll.ended = true; poll.endsAt = Date.now();
  past.unshift(publicPoll()); past = past.slice(0, 10);
  const secs = settings.get().polls.showFor;
  if (secs > 0) { hideTimer = setTimeout(hide, secs * 1000); hideTimer.unref?.(); }
  push(true);
  return view();
}
function hide() { clearTimeout(hideTimer); if (poll) poll.hidden = true; stage.set('poll', null); events.emit('change', view()); return view(); }
function show() { if (!poll) return view(); poll.hidden = false; push(true); return view(); }
function clear() { clearTimeout(endTimer); clearTimeout(hideTimer); if (poll && !poll.ended) end(); poll = null; stage.set('poll', null); events.emit('change', view()); return view(); }

/** The option a chat message votes for (0-based), or -1. */
function choice(text, count) {
  const m = /^(?:!vote\s+)?#?(\d{1,2})$/i.exec(text.trim());
  const n = m ? Number(m[1]) : 0;
  return n >= 1 && n <= count ? n - 1 : -1;
}

function onMessage(m) {
  if (!poll || poll.ended || m.type !== 'chat' || !settings.get().polls.enabled) return;
  const i = choice(textOf(m), poll.options.length);
  if (i < 0) return;
  const who = `${m.platform}:${m.user?.id || m.user?.name}`;
  const before = poll.voters.get(who);
  if (before === i) return;
  if (before != null) { const o = poll.options[before]; o.votes--; o.by[m.platform]--; }
  poll.voters.set(who, i);
  const o = poll.options[i];
  o.votes++; o.by[m.platform] = (o.by[m.platform] || 0) + 1;
  push();
}

function startListening(manager) { manager.on('message', onMessage); }

module.exports = { start: startListening, startPoll: start, end, hide, show, clear, view, choice, onMessage, events };
