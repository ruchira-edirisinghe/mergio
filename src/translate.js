/* Translating chat: a message in another language gets its translation under it (the original stays).
 * Uses Google's free translate endpoint, the one its web widget uses (no key). Romanised Sinhala
 * ("oyata kohomada") isn't a language to it, so when Singlish is on, Latin text that isn't English is
 * first turned into Sinhala letters with Google Input Tools and then translated. Results are cached. */
const settings = require('./settings');
const { log } = require('./util');

const API = process.env.MERGIO_TRANSLATE_API || 'https://translate.googleapis.com/translate_a/single';
const INPUT = process.env.MERGIO_INPUTTOOLS_API || 'https://inputtools.google.com/request';
const CACHE_MAX = 3000;
const cache = new Map(); // `${target}|${text}` -> { text, from, guess } | null

const LANGS = [['en', 'English'], ['si', 'Sinhala'], ['ta', 'Tamil'], ['hi', 'Hindi'], ['ar', 'Arabic'], ['es', 'Spanish'], ['pt', 'Portuguese'], ['fr', 'French'],
  ['de', 'German'], ['ru', 'Russian'], ['tr', 'Turkish'], ['ja', 'Japanese'], ['ko', 'Korean'], ['zh-CN', 'Chinese'], ['th', 'Thai'], ['id', 'Indonesian'], ['ms', 'Malay'], ['tl', 'Filipino']];

const textOf = m => (m.parts || []).filter(p => p.type === 'text').map(p => p.text).join('').replace(/\s+/g, ' ').trim();
const latin = s => /[a-z]/i.test(s) && !/[^\u0000-ɏ -⁯\u{1F000}-\u{1FAFF}☀-➿]/u.test(s);

async function getJson(url) {
  const r = await fetch(url, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(6000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

/** Google's answer: [[["translated","original",…],…], null, "detected language", …] */
async function google(text, target, source = 'auto') {
  const j = await getJson(`${API}?client=gtx&sl=${encodeURIComponent(source)}&tl=${encodeURIComponent(target)}&dt=t&q=${encodeURIComponent(text)}`);
  return { text: (j[0] || []).map(x => x[0] || '').join('').trim(), from: String(j[2] || source), sure: Number(j[6] ?? 1) };
}

/** Romanised Sinhala to Sinhala letters, keeping the punctuation between the pieces Input Tools splits it into. */
async function sinhalaLetters(text) {
  const j = await getJson(`${INPUT}?itc=si-t-i0-und&num=1&cp=0&cs=1&ie=utf-8&oe=utf-8&text=${encodeURIComponent(text)}`);
  if (j[0] !== 'SUCCESS') return '';
  let out = '', pos = 0;
  for (const [src, cands] of j[1] || []) {
    const i = text.indexOf(src, pos);
    if (i < 0) { out += cands?.[0] || src; continue; }
    out += text.slice(pos, i) + (cands?.[0] || src);
    pos = i + src.length;
  }
  return out + text.slice(pos);
}

/** The translation of text into target, or null when it is already in that language (or nothing changed). */
async function translate(text, target = settings.get().translate.target, { singlish = settings.get().translate.singlish } = {}) {
  text = String(text || '').trim().slice(0, 500);
  if (!text || !/\p{L}/u.test(text)) return null;
  const key = `${target}|${singlish ? 's' : ''}|${text}`;
  if (cache.has(key)) return cache.get(key);
  let out = null;
  try {
    let r = await google(text, target);
    let guess = false;
    // Latin letters Google couldn't translate (it gave them back as they were), or wasn't sure which
    // language they are (real languages come back sure, Singlish gets read as Hindi or Japanese at 0.2-0.8)
    const unchanged = r.text.toLowerCase().replace(/\W/g, '') === text.toLowerCase().replace(/\W/g, '');
    if (singlish && target !== 'si' && latin(text) && (unchanged || r.sure < 0.9) && r.from !== target) {
      const si = await sinhalaLetters(text);
      if (si && si !== text) { const t = await google(si, target, 'si'); if (t.text) { r = { text: t.text, from: 'si' }; guess = true; } }
    }
    const same = r.from === target || r.text.toLowerCase().replace(/\W/g, '') === text.toLowerCase().replace(/\W/g, '');
    out = same || !r.text ? null : { text: r.text.slice(0, 600), from: r.from, guess };
  } catch (e) { log('translate', e.message); return null; } // not cached: try again next time
  if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value);
  cache.set(key, out);
  return out;
}

/** Translates a chat message in place (flags.translation) and says whether there is one. */
async function message(m, target) {
  const t = await translate(textOf(m), target);
  if (!t) return false;
  m.flags = { ...m.flags, translation: t };
  return true;
}

/** Auto-translate: every chat message in another language gets its translation, then is sent out again. */
function start(manager) {
  manager.on('message', m => {
    const T = settings.get().translate;
    if (!T.enabled || !T.auto || m.type !== 'chat' || m.flags?.translation || !textOf(m)) return;
    message(m, T.target).then(ok => { if (ok) manager.emit('message', m); });
  });
}

module.exports = { translate, message, start, sinhalaLetters, LANGS, latin };
