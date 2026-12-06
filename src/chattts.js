/* Read chat aloud: picks which chat messages the chat overlay reads out (with the same offline voice as
 * the alerts) and marks them with flags.speak before they go out. Who gets read: anyone who types the
 * command (!say hello), everyone, or only people who supported you (a gift, sub, cheer or Super Chat)
 * while Mergio has been running. Short, linky, blocked or too-frequent messages are skipped. */
const settings = require('./settings');
const tts = require('./tts');

const supporters = new Set();      // `${platform}:${user id or name}` of everyone who supported this session
const lastRead = new Map();        // person -> time their last message was read
const texts = new Map();           // message id -> the words to read
const MAX = 200;

const who = m => `${m.platform}:${m.user?.id || m.user?.name}`;
const list = s => String(s || '').split(/[,\n]/).map(x => x.trim().toLowerCase()).filter(Boolean);
const isSupport = m => m.event && ['gift', 'sub', 'giftsub', 'cheer', 'superchat', 'supersticker', 'member', 'powerup'].includes(m.type || m.event.kind);

/** The words to read for a chat message, or '' when it shouldn't be read. */
function pick(m, now = Date.now()) {
  const all = settings.get(), T = all.chatTts;
  if (!T.enabled || m.type !== 'chat' || m.flags?.filtered) return '';
  const g = all.general;
  const name = [m.user?.name, m.user?.login].map(x => String(x || '').toLowerCase());
  if (list(g.ignoreChatters).some(n => name.includes(n))) return '';
  let text = (m.parts || []).filter(p => p.type === 'text').map(p => p.text).join('').replace(/\s+/g, ' ').trim();
  const cmd = String(T.command || '').trim().toLowerCase();
  const low = text.toLowerCase();
  const usedCommand = !!cmd && (low === cmd || low.startsWith(`${cmd} `));
  if (T.who === 'command' && !usedCommand) return '';
  if (T.who === 'supporters' && !supporters.has(who(m)) && !m.user?.roles?.broadcaster) return '';
  if (usedCommand) text = text.slice(cmd.length).trim();
  else if (text.startsWith('!')) return ''; // other bot commands
  if (T.skipLinks) text = text.replace(/\bhttps?:\/\/\S+|\bwww\.\S+/gi, ' ').replace(/\s+/g, ' ').trim();
  const bad = list(g.blockedWords);
  if (bad.some(w => text.toLowerCase().includes(w))) return '';
  if ((text.match(/\p{L}/gu) || []).length < T.minLength) return '';
  const last = lastRead.get(who(m)) || 0;
  if (T.cooldown && now - last < T.cooldown * 1000) return '';
  text = tts.clean(text);
  if (text.length > T.maxLength) text = `${text.slice(0, T.maxLength).replace(/\s+\S*$/, '')}…`;
  lastRead.set(who(m), now);
  if (lastRead.size > 5000) lastRead.delete(lastRead.keys().next().value);
  const name1 = tts.clean(m.user?.name || '').slice(0, 40);
  return T.sayName && name1 ? `${name1} says: ${text}` : text;
}

/** Looks at each message before it goes out (start this before the server's broadcast listener). */
function start(manager) {
  manager.on('message', m => {
    if (isSupport(m)) { supporters.add(who(m)); return; }
    if (m.flags?.speak || texts.has(m.id)) return; // the same message again (an update)
    const text = pick(m);
    if (!text) return;
    m.flags = { ...m.flags, speak: true };
    texts.set(m.id, text);
    if (texts.size > MAX) texts.delete(texts.keys().next().value);
  });
}

const textFor = id => texts.get(id) || '';
function forget() { supporters.clear(); lastRead.clear(); texts.clear(); }

module.exports = { start, pick, textFor, forget, supporters, who };
