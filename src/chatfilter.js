/* Chat filters: too many capital letters, links, the same message over and over, and brand-new accounts.
 * Each one has its own switch in settings.filters. A filtered message still reaches the control panel
 * (greyed out, with the reason) but flags.filtered keeps it off the overlays. Repeats fold into the first
 * message, which then shows "×3". Only chat messages are filtered: gifts, subs and follows always show. */
const settings = require('./settings');
const { log } = require('./util');

const IVR = process.env.MERGIO_IVR || 'https://api.ivr.fi/v2/twitch/user';
const WAIT = 1500;        // how long a Twitch message waits for its account age before it shows anyway
const CACHE_MAX = 5000;

const textOf = m => (m.parts || []).map(p => (p.type === 'text' || p.type === 'link' ? p.text : p.name) || '').join('');
const list = s => String(s || '').split(',').map(x => x.trim().toLowerCase()).filter(Boolean);

/** People the filters leave alone: you, and (by the Who's allowed setting) mods, VIPs or subs. */
function exempt(m, level) {
  const r = m.user?.roles || {};
  if (r.broadcaster) return true;
  switch (level) {
    case 'subs': return r.mod || r.vip || r.sub || r.member;
    case 'vips': return r.mod || r.vip;
    case 'mods': return r.mod;
    default: return false;
  }
}

/** True when most of a message's letters are capitals (short messages like "GG" or "LOL" never count). */
function shouting(text, percent, min) {
  const letters = text.match(/\p{L}/gu) || [];
  const upper = letters.filter(c => c !== c.toLowerCase() && c === c.toUpperCase()).length;
  return letters.length >= min && upper / letters.length * 100 >= percent;
}

// a web address with or without http: "https://x.y/z", "www.x.y", "x.com/abc"
const LINK = /\b(?:https?:\/\/|www\.)[^\s<>"]+|\b(?:[a-z0-9-]+\.)+(?:com|net|org|gg|tv|io|ly|me|co|app|xyz|ru|lk|info|link|site|shop|live|store|biz|click|top|fun|online|in|uk|us)\b(?:\/[^\s<>"]*)?/gi;

/** The host of a link found in chat, lower case and without www. */
function host(link) {
  try { return new URL(/^https?:\/\//i.test(link) ? link : `http://${link}`).hostname.toLowerCase().replace(/^www\./, ''); } catch { return ''; }
}
/** A link to a site that isn't on your allowed list. */
function badLink(text, allowed) {
  const ok = list(allowed).map(d => d.replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, ''));
  return (text.match(LINK) || []).some(l => { const hn = host(l); return hn && !ok.some(d => hn === d || hn.endsWith(`.${d}`)); });
}

/** Lower-cases the text of a message (emotes and links stay as they are). */
function lower(m) {
  for (const p of m.parts || []) if (p.type === 'text') p.text = p.text.toLowerCase();
}

/* ---------- account age (Twitch only: other platforms don't tell anyone how old an account is) ---------- */
const born = new Map(); // login -> created time (ms), or 0 when unknown
const asking = new Map(); // login -> Promise
async function accountAge(login) {
  if (born.has(login)) return born.get(login);
  if (!asking.has(login)) {
    asking.set(login, (async () => {
      let t = 0;
      try {
        const r = await fetch(`${IVR}?login=${encodeURIComponent(login)}`, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(5000) });
        if (r.ok) { const j = await r.json(); t = Date.parse((Array.isArray(j) ? j[0] : j)?.createdAt) || 0; }
      } catch (e) { log('filters', `account age for ${login}: ${e.message}`); }
      if (born.size >= CACHE_MAX) born.delete(born.keys().next().value);
      born.set(login, t);
      asking.delete(login);
      return t;
    })());
  }
  return asking.get(login);
}
const tooNew = (t, days) => t > 0 && Date.now() - t < days * 86400000;

/* ---------- repeats ---------- */
const seen = new Map(); // normalized text -> { msg, at }
const norm = s => s.toLowerCase().replace(/\s+/g, ' ').trim();

/**
 * Looks at a new message. Returns:
 *  - 'drop'   it was a repeat and was folded into an earlier message (deliver(earlier) has been called);
 *  - a Promise that resolves when the message may be shown (it waited for its account age);
 *  - nothing  show it now.
 * deliver(m) shows a message (used for the earlier message whose ×N went up).
 */
function check(m, deliver) {
  if (m.type !== 'chat') return;
  const F = settings.get().filters;
  if (!F || exempt(m, F.exempt)) return;
  const text = textOf(m);

  if (F.repeats && text.trim()) {
    const key = norm(text), now = Date.now(), win = F.repeatWindow * 1000;
    for (const [k, v] of seen) if (now - v.at > win) seen.delete(k); else break;
    const first = seen.get(key);
    if (first && now - first.at <= win && first.msg.id !== m.id) {
      first.msg.flags = { ...first.msg.flags, repeat: (first.msg.flags.repeat || 1) + 1 };
      first.at = now;
      seen.delete(key); seen.set(key, first); // keep the map oldest-first
      deliver(first.msg);
      return 'drop';
    }
    seen.set(key, { msg: m, at: now });
    if (seen.size > 2000) seen.delete(seen.keys().next().value);
  }

  const why = [];
  if (F.caps && shouting(text, F.capsPercent, F.capsMin)) { if (F.capsAction === 'lower') lower(m); else why.push('caps'); }
  if (F.links && badLink(text, F.linksAllow)) why.push('link');
  if (why.length) m.flags = { ...m.flags, filtered: why[0] };

  if (F.newAccounts && !why.length && m.platform === 'twitch' && m.user.login) {
    const login = String(m.user.login).toLowerCase();
    const mark = t => { if (tooNew(t, F.newAccountDays)) m.flags = { ...m.flags, filtered: 'new' }; };
    if (born.has(login)) return mark(born.get(login));
    return Promise.race([accountAge(login), new Promise(r => setTimeout(r, WAIT, 0))]).then(mark);
  }
}

function forget() { seen.clear(); born.clear(); }

module.exports = { check, forget, shouting, badLink, exempt };
