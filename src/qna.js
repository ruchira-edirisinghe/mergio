/* Q&A: viewers ask with a command (!q How long have you been streaming?) or, if you like, any message that
 * ends with a question mark. Questions from every platform wait in one queue on the Q&A page; one click
 * shows a question big on the Stage overlay. The queue lives in memory: it starts empty with Mergio. */
const { EventEmitter } = require('node:events');
const settings = require('./settings');
const stage = require('./stage');

const MAX = 200;
const events = new EventEmitter();
let queue = [];   // [{ id, platform, user: { name, avatar, color }, text, time, shown }]
let hideTimer = null;

const textOf = m => (m.parts || []).map(p => (p.type === 'text' || p.type === 'link' ? p.text : p.name) || '').join('').replace(/\s+/g, ' ').trim();
const changed = () => events.emit('change', view());

function item(m, text) {
  return { id: m.id, platform: m.platform, user: { name: String(m.user?.name || 'Someone').slice(0, 60), avatar: m.user?.avatar || '', color: m.user?.color || '' }, text: text.slice(0, 300), time: m.time || Date.now(), shown: false };
}

/** The question in a chat message, or '' when it isn't one. */
function question(text, Q) {
  const cmd = String(Q.command || '').trim().toLowerCase();
  const low = text.toLowerCase();
  if (cmd && (low === cmd || low.startsWith(`${cmd} `))) return text.slice(cmd.length).trim();
  if (Q.questionMarks && /\?\s*$/.test(text) && text.length >= 8 && !text.startsWith('!')) return text;
  return '';
}

function add(it) {
  if (queue.some(q => q.id === it.id || (q.user.name === it.user.name && q.text.toLowerCase() === it.text.toLowerCase()))) return null;
  queue.push(it);
  if (queue.length > MAX) queue.shift();
  changed();
  return it;
}

/** Every chat message passes by here; questions join the queue. */
function onMessage(m) {
  if (m.type !== 'chat' || m.flags?.filtered) return;
  const Q = settings.get().qna;
  if (!Q.enabled) return;
  const q = question(textOf(m), Q);
  if (q) add(item(m, q));
}

/** Adds any chat message to the queue by hand (the Live chat page's "Add to Q&A"). */
function addMessage(m) {
  const text = textOf(m);
  if (!text) return null;
  return add(item(m, text)) || queue.find(q => q.id === m.id) || null;
}

function show(id) {
  const q = queue.find(x => x.id === id);
  if (!q) return null;
  q.shown = true;
  stage.set('qna', { id: q.id, platform: q.platform, user: q.user, text: q.text, at: Date.now() });
  clearTimeout(hideTimer);
  const secs = settings.get().qna.showFor;
  if (secs > 0) { hideTimer = setTimeout(hide, secs * 1000); hideTimer.unref?.(); }
  changed();
  return q;
}
function hide() { clearTimeout(hideTimer); stage.set('qna', null); changed(); }
function done(id) {
  if (stage.get('qna')?.id === id) hide();
  queue = queue.filter(q => q.id !== id);
  changed();
}
function clear() { hide(); queue = []; changed(); }

const view = () => ({ queue, shown: stage.get('qna')?.id || null });

function start(manager) { manager.on('message', onMessage); }

module.exports = { start, onMessage, addMessage, show, hide, done, clear, view, question, events };
