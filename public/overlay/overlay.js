/* Mergio overlay: connects to the local Mergio app and renders chat + events. No user text is ever set as HTML. */
(() => {
  'use strict';
  const chat = document.getElementById('chat');
  const connBadge = document.getElementById('conn');
  const params = new URLSearchParams(location.search);
  const isPreview = params.has('preview');

  let S = null;                 // settings (appearance, general, per-platform)
  let history = [];             // messages we know about (for re-render on settings change)
  let mentionNames = [];
  const els = new Map();        // message id -> element
  let lastChat = null;          // { key, time, el } for grouping consecutive messages
  let joinPill = null;          // the single rolling "X joined" pill
  let openPoll = 0;             // answers in the poll that's open now (0 = none): its votes stay off the chat
  const pronounCache = new Map();
  const loadedFonts = new Set();
  const SYSTEM_FONTS = ['', 'system-ui', 'Segoe UI', 'Arial', 'Verdana', 'Tahoma', 'Trebuchet MS', 'Georgia', 'Times New Roman', 'Courier New', 'Impact', 'Comic Sans MS', 'Consolas'];

  const PLATFORM_KEYS = {
    twitch: { chat: 'messages', superchat: 'messages', cheer: 'cheers', announcement: 'announcements', sub: 'subs', notice: 'subs', giftsub: 'giftSubs', raid: 'raids', redemption: 'redemptions', powerup: 'redemptions', streak: 'watchStreaks', follow: 'follows', join: 'joins' },
    youtube: { chat: 'messages', superchat: 'superChats', supersticker: 'superStickers', member: 'memberships', milestone: 'milestones', giftsub: 'giftedMemberships', follow: 'subscribers' },
    kick: { chat: 'messages', sub: 'subs', giftsub: 'giftSubs', raid: 'hosts', redemption: 'rewards', gift: 'kicksGifts', follow: 'follows' },
    tiktok: { chat: 'messages', join: 'joins', gift: 'gifts', like: 'likes', follow: 'follows', share: 'shares', sub: 'subs' },
    facebook: { chat: 'messages' },
  };
  const COMPACT = new Set(['join', 'like', 'share']);
  // Alerts that can move to the separate alerts overlay (everything but chat and the small notes).
  const NOT_ALERTS = new Set(['chat', 'join', 'like', 'share', 'announcement']);
  const isAlert = m => !!m.event && !NOT_ALERTS.has(m.type);
  const PLATFORM_NAMES = { twitch: 'Twitch', youtube: 'YouTube', kick: 'Kick', tiktok: 'TikTok', facebook: 'Facebook' };
  const LABELS = {
    sub: 'New subscriber', giftsub: 'Gifted subs', giftmember: 'Gifted memberships', follow: 'New follower', gift: 'Gift', kicks: 'Kicks',
    cheer: 'Bits', superchat: 'Super Chat', hypechat: 'Hype Chat', supersticker: 'Super Sticker', member: 'New member', milestone: 'Member milestone',
    giftreceived: 'Gift membership', raid: 'Raid', host: 'Host', redemption: 'Reward', powerup: 'Power-up', streak: 'Watch streak', announcement: 'Announcement', notice: 'Alert',
  };
  const CELEBRATE = new Set(['sub', 'giftsub', 'giftmember', 'follow', 'member', 'milestone', 'raid', 'host']);
  const ART = { gift: 'gift', kicks: 'coin', sub: 'star', giftsub: 'gift', giftmember: 'gift', raid: 'raid', host: 'raid', cheer: 'cheer', superchat: 'money', hypechat: 'money', supersticker: 'sparkle', member: 'crown', milestone: 'crown', giftreceived: 'crown', redemption: 'sparkle', powerup: 'bolt', streak: 'flame', announcement: 'megaphone', follow: 'follow', join: 'join', like: 'heart', share: 'share', notice: 'star' };
  const BADGE_GLYPH = {
    owner: ['camera', 'g-host'], broadcaster: ['camera', 'g-host'], 'tt-host': ['camera', 'g-host'], 'kick-broadcaster': ['camera', 'g-host'],
    moderator: ['sword', 'g-mod'], 'tt-mod': ['sword', 'g-mod'], 'kick-moderator': ['sword', 'g-mod'],
    vip: ['gem', 'g-vip'], 'kick-vip': ['gem', 'g-vip'],
    verified: ['check', 'g-verified'], 'kick-verified': ['check', 'g-verified'],
    member: ['star', 'g-sub'], subscriber: ['star', 'g-sub'], 'tt-sub': ['star', 'g-sub'], 'kick-subscriber': ['star', 'g-sub'],
    'tt-gifter': ['gift', 'g-gifter'], 'kick-sub_gifter': ['gift', 'g-gifter'],
  };

  /* ---------------- helpers ---------------- */
  const h = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const safeUrl = u => (typeof u === 'string' && (/^https:\/\//i.test(u) || /^\/(avatar|shared)\//.test(u)) ? u : '');
  const hexA = (hex, a) => {
    const m = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})/i.exec(hex || '#000000');
    return m ? `rgba(${parseInt(m[1], 16)},${parseInt(m[2], 16)},${parseInt(m[3], 16)},${a})` : `rgba(0,0,0,${a})`;
  };
  const NAME_PALETTE = ['#ff7a7a', '#ffb86b', '#ffe066', '#8dff8a', '#6bf3ff', '#8fa8ff', '#c792ff', '#ff8fd8', '#7cf2c4', '#ffd0a1'];
  function readable(hex) {
    const m = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(hex || '');
    if (!m) return hex;
    let [r, g, b] = [1, 2, 3].map(i => parseInt(m[i], 16));
    const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    if (lum < 0.38) { const k = 0.38 / Math.max(lum, 0.05) * 0.6; r = Math.min(255, r + (255 - r) * Math.min(.7, k * .5)); g = Math.min(255, g + (255 - g) * Math.min(.7, k * .5)); b = Math.min(255, b + (255 - b) * Math.min(.7, k * .5)); }
    return `rgb(${r | 0},${g | 0},${b | 0})`;
  }
  function nameColor(m) {
    const a = S.appearance;
    if (a.nameColorMode === 'custom') return a.nameColor;
    if (a.nameColorMode === 'platform') return `var(--${m.platform})`;
    if (m.user.color) return readable(m.user.color);
    let hsh = 0; for (const ch of m.user.name || '') hsh = (hsh * 31 + ch.codePointAt(0)) >>> 0;
    return NAME_PALETTE[hsh % NAME_PALETTE.length];
  }
  const fmtTime = t => {
    const d = new Date(t);
    return S.appearance.timeFormat === '24' ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })
      : d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: true });
  };
  const list = s => String(s || '').split(/[,\n]/).map(x => x.trim().toLowerCase()).filter(Boolean);
  const plainText = m => (m.parts || []).map(p => p.text || p.name || '').join('');
  function uwu(t) {
    return t.replace(/[rl]/g, 'w').replace(/[RL]/g, 'W').replace(/n([aeiou])/g, 'ny$1').replace(/N([aeiou])/g, 'Ny$1')
      + (Math.random() < 0.3 ? ' ' + ['uwu', 'owo', '>w<', '^w^'][Math.floor(Math.random() * 4)] : '');
  }
  const canEmbed = roles => {
    switch (S.general.imageEmbedPermissionLevel) {
      case 'everyone': return true;
      case 'subs': return roles.broadcaster || roles.mod || roles.vip || roles.sub || roles.member;
      case 'vips': return roles.broadcaster || roles.mod || roles.vip;
      case 'mods': return roles.broadcaster || roles.mod;
      case 'broadcaster': return roles.broadcaster;
      default: return false;
    }
  };

  /* ---------------- settings ---------------- */
  function withOverrides(s) {
    // Any appearance/general key can be overridden per browser source: /overlay?fontSize=28&theme=neon
    const out = JSON.parse(JSON.stringify(s));
    // ?slot=2: this browser source uses saved look 2 (Chat style → Saved looks)
    const look = s.templates?.chat?.[Number(params.get('slot')) - 1];
    if (look) for (const sec of ['appearance', 'general']) Object.assign(out[sec], look.values?.[sec] || {});
    for (const [k, v] of params) {
      for (const sec of ['appearance', 'general']) {
        if (k in out[sec]) {
          const cur = out[sec][k];
          out[sec][k] = typeof cur === 'number' ? Number(v) : typeof cur === 'boolean' ? v === 'true' || v === '1' : v;
        }
      }
    }
    return out;
  }

  function applySettings(raw) {
    S = withOverrides(raw);
    const a = S.appearance, r = document.documentElement.style, b = document.body.classList;
    const font = (a.font || '').trim();
    if (font && !SYSTEM_FONTS.includes(font) && !loadedFonts.has(font)) {
      loadedFonts.add(font);
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(font).replace(/%20/g, '+')}:wght@400;500;600;700;800;900&display=swap`;
      document.head.appendChild(link);
    }
    r.setProperty('--font', `${font ? `'${font.replace(/'/g, '')}', ` : ''}'Segoe UI', system-ui, sans-serif`);
    r.setProperty('--fs', `${a.fontSize}px`);
    r.setProperty('--fw', a.fontWeight);
    r.setProperty('--gap', `${a.lineSpacing}em`);
    r.setProperty('--text', a.textColor);
    r.setProperty('--bubble', hexA(a.bubbleColor, a.bubbleOpacity));
    r.setProperty('--bubble-solid', hexA(a.bubbleColor, Math.max(0.85, a.bubbleOpacity)));
    r.setProperty('--radius', `${a.bubbleRadius}px`);
    r.setProperty('--page', hexA(a.background, a.opacity));
    r.setProperty('--emote', a.emoteScale);
    r.setProperty('--av', `${a.avatarSize}em`);
    b.toggle('bubbles', a.useChatBubbles);
    b.toggle('accent', a.accentBar);
    b.toggle('shadow', a.textShadow);
    b.toggle('inline', S.general.inlineChat);
    b.toggle('reversed', S.general.scrollDirection === 'reversed');
    b.toggle('align-right', a.align === 'right');
    for (const c of [...b]) if (c.startsWith('theme-')) b.remove(c);
    b.add(`theme-${a.theme}`);
    rerender();
  }

  /* ---------------- filtering ---------------- */
  function allowed(m) {
    const sec = S[m.platform];
    if (!sec) return false;
    const key = PLATFORM_KEYS[m.platform]?.[m.type] || 'messages';
    if (sec[key] === false) return false;
    if (m.type === 'join' && S.general.showJoins === false) return false;
    if (m.type === 'like' && S.general.showLikes === false) return false;
    if (S.alerts?.placement === 'overlay' && isAlert(m)) return false; // shown on the alerts overlay instead
    if (m.flags?.filtered) return false; // caught by a chat filter (shows greyed out in the control panel only)
    if (m.platform === 'tiktok' && m.type === 'gift' && (m.event?.diamonds || 0) < (sec.minGiftDiamonds || 0)) return false;
    if (m.platform === 'twitch' && m.flags?.shared && sec.sharedChat === 'hide') return false;
    const g = S.general;
    const who = [m.user.name, m.user.login].map(x => String(x || '').toLowerCase());
    if (list(g.ignoreChatters).some(n => who.includes(n))) return false;
    const text = plainText(m);
    if (m.type === 'chat' && openPoll && S.polls?.hideVotes !== false && isVote(text)) return false;
    if (m.type === 'chat' && g.excludeCommands && /^\s*!/.test(text)) return false;
    const bad = list(g.blockedWords);
    if (bad.length && bad.some(w => text.toLowerCase().includes(w))) return false;
    return true;
  }

  /** A poll vote: "2" or "!vote 2" for an answer that exists. */
  const isVote = t => { const n = Number((/^\s*(?:!vote\s+)?#?(\d{1,2})\s*$/i.exec(t) || [])[1]); return n >= 1 && n <= openPoll; };
  const pollFrom = st => { const p = st?.poll; return p && !p.ended ? p.options.length : 0; };

  /* ---------------- building blocks ---------------- */
  function platIcon(m) { const s = h('span', 'plat'); s.title = m.platform; s.appendChild(mergioIcon(m.platform)); return s; }
  function avatar(m, cls = 'av') {
    const src = safeUrl(m.user.avatar);
    const img = h('img', cls);
    img.alt = ''; img.decoding = 'async'; img.referrerPolicy = 'no-referrer';
    img.src = src || `/avatar/default/${encodeURIComponent(m.user.name || '?')}`;
    img.onerror = () => { img.onerror = null; img.src = `/avatar/default/${encodeURIComponent(m.user.name || '?')}`; };
    return img;
  }
  function badges(m) {
    const wrap = h('span', 'badges');
    for (const b of m.user.badges || []) {
      const url = safeUrl(b.img);
      if (url) {
        const img = h('img', 'badge'); img.src = url; img.alt = b.title || ''; img.title = b.title || ''; img.referrerPolicy = 'no-referrer';
        const g = BADGE_GLYPH[b.id];
        img.onerror = () => { const fb = g ? glyphBadge(g, b) : textBadge(b); img.replaceWith(fb); };
        wrap.appendChild(img);
      } else if (BADGE_GLYPH[b.id]) wrap.appendChild(glyphBadge(BADGE_GLYPH[b.id], b));
      else wrap.appendChild(textBadge(b));
    }
    return wrap;
  }
  function glyphBadge([icon, cls], b) { const s = h('span', `badge glyph ${cls}`); s.title = b.title || ''; s.appendChild(mergioIcon(icon, { stroke: 2.6 })); return s; }
  function textBadge(b) { return h('span', 'badge txt', String(b.title || b.id || '').replace(/^kick-/, '').slice(0, 12)); }

  function nameEl(m) {
    // <bdi> keeps a right-to-left name (Arabic, Hebrew…) in its own direction, with the ":" still after it
    const n = h('span', 'name');
    n.appendChild(h('bdi', null, m.user.name));
    n.style.color = nameColor(m);
    return n;
  }

  function pronounsEl(m) {
    if (!S.appearance.showPronouns || m.platform !== 'twitch' || !m.user.login) return null;
    const span = h('span', 'pron');
    span.hidden = true;
    const login = m.user.login.toLowerCase();
    const fill = p => { if (p) { span.textContent = p; span.hidden = false; } };
    if (pronounCache.has(login)) { const v = pronounCache.get(login); if (typeof v === 'string') fill(v); else v.then(fill); }
    else {
      const pr = fetch(`/api/pronouns/${encodeURIComponent(login)}`).then(r => r.json()).then(j => j.pronouns || '').catch(() => '');
      pronounCache.set(login, pr);
      pr.then(v => { pronounCache.set(login, v); fill(v); });
    }
    return span;
  }

  /** "FIRST TIME" on someone's first message ever, "10th stream" on a regular's first message of a stream. */
  const ordinal = n => `${n}${(n % 100 >= 11 && n % 100 <= 13) ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'}`;
  function visitTag(m) {
    const v = m.flags?.visit, H = S.history;
    if (!v || !H?.enabled) return null;
    if (v.first && H.firstBadge) { const t = h('span', 'visit-tag first'); t.appendChild(mergioIcon('sparkle')); t.appendChild(document.createTextNode('FIRST TIME')); return t; }
    if (v.streams && H.regularBadge) { const t = h('span', 'visit-tag regular'); t.appendChild(mergioIcon('star')); t.appendChild(document.createTextNode(`${ordinal(v.streams)} stream`)); return t; }
    return null;
  }

  function head(m) {
    const a = S.appearance, hd = h('span', 'head');
    if (a.showTimestamps) hd.appendChild(h('span', 'time', fmtTime(m.time)));
    if (a.showPlatform) hd.appendChild(platIcon(m));
    if (a.showBadges && m.user.badges?.length) hd.appendChild(badges(m));
    if (m.flags?.shared && S.twitch.sharedChat === 'highlight') hd.appendChild(h('span', 'shared-tag', 'SHARED'));
    if (a.showUsername) hd.appendChild(nameEl(m));
    const p = pronounsEl(m); if (p) hd.appendChild(p);
    const v = visitTag(m); if (v) hd.appendChild(v);
    return hd;
  }

  function body(m) {
    const bd = h('span', 'body');
    if (m.flags?.action) bd.style.setProperty('--uc', nameColor(m));
    const names = mentionNames;
    let embedded = 0;
    for (const p of m.parts || []) {
      if (p.type === 'emote') {
        const url = safeUrl(p.url);
        if (!url) { bd.appendChild(document.createTextNode(p.name)); continue; }
        const img = h('img', 'emote'); img.src = url; img.alt = p.name; img.title = p.name; img.referrerPolicy = 'no-referrer';
        bd.appendChild(img);
      } else if (p.type === 'cheer') {
        const img = h('img', 'cheer'); img.src = safeUrl(p.url); img.alt = p.name;
        bd.appendChild(img);
        const amt = h('span', 'cheer-amt', String(p.amount)); amt.style.color = p.color; bd.appendChild(amt);
      } else if (p.type === 'link') {
        if (embedded < 1 && /\.(png|jpe?g|gif|webp)(\?|$)/i.test(p.url) && canEmbed(m.user.roles) && safeUrl(p.url)) {
          const img = h('img', 'embed'); img.src = p.url; img.alt = ''; img.referrerPolicy = 'no-referrer';
          img.onerror = () => img.replaceWith(h('span', 'link', p.text));
          bd.appendChild(img); embedded++;
        } else bd.appendChild(h('span', 'link', p.text));
      } else {
        let text = p.text || '';
        if (S.general.uwuMode) text = uwu(text);
        if (S.general.highlightMentions && names.length && /@?\w/.test(text)) {
          const re = new RegExp(`(@?\\b(?:${names.map(n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})\\b)`, 'ig');
          const chunks = text.split(re);
          for (let i = 0; i < chunks.length; i++) {
            if (!chunks[i]) continue;
            if (i % 2) bd.appendChild(h('span', 'mention-hl', chunks[i])); else bd.appendChild(document.createTextNode(chunks[i]));
          }
        } else bd.appendChild(document.createTextNode(text));
      }
    }
    if (m.flags?.repeat > 1) bd.appendChild(h('span', 'rep', `\u00d7${m.flags.repeat}`));
    const tr = translation(m);
    if (tr) bd.appendChild(tr);
    return bd;
  }

  /** The translation line under a message (when translations are on for the overlay). */
  function translation(m) {
    const t = m.flags?.translation;
    if (!t?.text || !S.translate?.enabled || S.translate.overlay === false) return null;
    const el = h('span', 'tr');
    el.appendChild(mergioIcon('chat'));
    el.appendChild(document.createTextNode(t.text));
    return el;
  }

  function isEmoteOnly(m) {
    const ps = (m.parts || []).filter(p => !(p.type === 'text' && !p.text.trim()));
    return ps.length > 0 && ps.length <= 6 && ps.every(p => p.type === 'emote');
  }
  function hasMention(m) {
    if (!S.general.highlightMentions || !mentionNames.length || m.type !== 'chat') return false;
    const t = plainText(m).toLowerCase();
    return mentionNames.some(n => new RegExp(`(^|[^\\w])@?${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\b|$)`, 'i').test(t));
  }

  /* ---------------- renderers ---------------- */
  /** The profile picture sits in its own column next to the message (like a phone chat), so the name,
      time and message all line up to its right and follow-up messages line up under the first one. */
  function withAvatar(el, m) {
    if (!S.appearance.showAvatar) return el;
    const col = h('span', 'av-col');
    col.appendChild(avatar(m));
    el.prepend(col);
    el.classList.add('has-av');
    return el;
  }

  function renderChat(m) {
    const el = h('div', `msg chat p-${m.platform}`);
    const bubble = h('div', 'bubble');
    if (m.flags?.reply) {
      const r = h('span', 'reply');
      r.appendChild(mergioIcon('reply'));
      r.appendChild(document.createTextNode(`${m.flags.reply.name}: ${m.flags.reply.text || ''}`));
      bubble.appendChild(r);
    }
    bubble.appendChild(head(m));
    if (S.appearance.showMessage) bubble.appendChild(body(m));
    el.appendChild(bubble);
    withAvatar(el, m);
    if (S.appearance.bigEmotes && isEmoteOnly(m)) el.classList.add('emote-only');
    if (m.flags?.gigantify) el.classList.add('gigantify');
    if (m.flags?.firstMessage) el.classList.add('first');
    if (m.flags?.action) el.classList.add('action');
    if (hasMention(m)) el.classList.add('mention');
    return el;
  }

  /** An alert as a calm chat line: the gift picture (or an icon), what happened and the amount, with a thin coloured edge. */
  function renderLine(m) {
    const ev = m.event || {};
    const el = h('div', `msg chat alert-line ev-${m.type} ev-${ev.kind || m.type} p-${m.platform}`);
    if (ev.color) el.style.setProperty('--ev', ev.color);
    const bubble = h('div', 'bubble');
    const hd = head(m);
    const what = h('span', 'what');
    const ic = h('span', 'ev-ic');
    const imgUrl = safeUrl(ev.image);
    if (imgUrl) { const img = h('img'); img.src = imgUrl; img.alt = ''; img.referrerPolicy = 'no-referrer'; img.onerror = () => img.replaceWith(mergioIcon(ART[ev.kind] || 'star')); ic.appendChild(img); }
    else ic.appendChild(mergioIcon(ART[ev.kind] || 'star'));
    what.appendChild(ic);
    if (ev.title) what.appendChild(h('span', 'ev-title', ev.title));
    // Only real amounts, and only when the title doesn't already say it ("gifted 5 subs" doesn't need "5 gifts").
    const num = String(ev.amount || '').match(/\d[\d.,]*/)?.[0];
    if (num && (/^[×x]/i.test(ev.amount) || !(ev.title || '').includes(num))) what.appendChild(h('span', 'amount', ev.amount));
    if (ev.live) el.classList.add('live-combo');
    hd.appendChild(what);
    bubble.appendChild(hd);
    if (S.appearance.showMessage && (m.parts || []).length) bubble.appendChild(body(m));
    el.appendChild(bubble);
    return withAvatar(el, m);
  }

  function renderCard(m) {
    const ev = m.event || {};
    const el = h('div', `msg event ev-${m.type} ev-${ev.kind || m.type} p-${m.platform}`);
    const card = h('div', 'card');
    if (ev.color) card.style.setProperty('--ev', ev.color);
    if (ev.live) card.classList.add('live-combo');
    const art = h('div', 'art');
    const imgUrl = safeUrl(ev.image);
    if (imgUrl) { const img = h('img'); img.src = imgUrl; img.alt = ''; img.referrerPolicy = 'no-referrer'; img.onerror = () => img.replaceWith(mergioIcon(ART[ev.kind] || 'star')); art.appendChild(img); }
    else art.appendChild(mergioIcon(ART[ev.kind] || 'star'));
    if (S.appearance.showAvatar && m.user.avatar) art.appendChild(avatar(m, 'av-mini'));
    if (CELEBRATE.has(ev.kind) && S.appearance.animation !== 'none') {
      const burst = h('span', 'burst');
      for (let i = 0; i < 8; i++) { const d = h('i'); d.style.setProperty('--a', `${i * 45}deg`); burst.appendChild(d); }
      art.appendChild(burst);
      card.classList.add('celebrate');
    }
    const info = h('div', 'info');
    if (S.appearance.showEventLabels) {
      let label = LABELS[ev.kind] || '';
      if (ev.kind === 'sub' && /resub|continued/i.test(ev.title || '')) label = 'Resubscribed';
      if (ev.kind === 'follow' && m.platform === 'youtube') label = 'New subscriber'; // YouTube calls followers subscribers
      const rib = h('div', 'ribbon');
      if (label) rib.appendChild(h('span', 'rlabel', label));
      const chip = h('span', 'pchip');
      chip.appendChild(mergioIcon(m.platform));
      chip.appendChild(document.createTextNode(`on ${PLATFORM_NAMES[m.platform] || m.platform}`));
      rib.appendChild(chip);
      info.appendChild(rib);
    }
    const top = h('div', 'top');
    if (S.appearance.showPlatform && !S.appearance.showEventLabels) top.appendChild(platIcon(m));
    if (S.appearance.showBadges && m.user.badges?.length) top.appendChild(badges(m));
    top.appendChild(nameEl(m));
    if (ev.title) top.appendChild(h('span', 'title', ev.title));
    info.appendChild(top);
    if (ev.amount) info.appendChild(h('span', 'amount', ev.amount));
    if (S.appearance.showMessage && (m.parts || []).length) { const bd = body(m); bd.classList.add('body'); info.appendChild(bd); }
    card.append(art, info);
    el.appendChild(card);
    return el;
  }

  function renderPill(m) {
    const ev = m.event || {};
    const el = h('div', `msg compact ev-${m.type} p-${m.platform}`);
    const pill = h('div', 'pill');
    if (S.appearance.showPlatform) { const g = h('span', 'gl'); g.appendChild(mergioIcon(m.platform)); pill.appendChild(g); }
    if (S.appearance.showAvatar) pill.appendChild(avatar(m));
    const g2 = h('span', 'gl'); g2.appendChild(mergioIcon(ART[ev.kind] || 'star')); pill.appendChild(g2);
    const nm = h('b', '', m.user.name); nm.style.color = nameColor(m);
    pill.append(nm, document.createTextNode(` ${ev.title || ''}${S.appearance.showEventLabels && m.type !== 'like' ? ` on ${PLATFORM_NAMES[m.platform] || m.platform}` : ''}`));
    if (ev.amount) pill.appendChild(h('span', 'amt', ` ${ev.amount}`));
    el.appendChild(pill);
    return el;
  }

  /** Likes look like a normal message from that viewer, with a red-pink glow and a beating heart.
      The count keeps going up in place while they keep tapping. */
  function renderLike(m) {
    const ev = m.event || {};
    const el = h('div', `msg chat like-msg p-${m.platform}`);
    const bubble = h('div', 'bubble');
    bubble.appendChild(head(m));
    const text = h('div', 'body');
    const heart = h('span', 'lk-ic'); heart.appendChild(mergioIcon('heart'));
    text.append(heart, h('span', 'lk', ` ${ev.title || 'liked the LIVE'}`));
    if (ev.amount) text.appendChild(h('span', 'amt', ev.amount));
    bubble.appendChild(text);
    el.appendChild(bubble);
    return withAvatar(el, m);
  }

  function build(m) {
    const compact = COMPACT.has(m.type) || (m.type === 'follow' && S.appearance.followStyle === 'pill');
    const el = m.type === 'like' ? renderLike(m)
      : compact ? renderPill(m)
      : m.event && m.type !== 'chat' ? (S.appearance.eventStyle === 'card' ? renderCard(m) : renderLine(m))
      : renderChat(m);
    el.dataset.id = m.id;
    el.dataset.user = `${m.sourceId}:${m.user.id}`;
    el.dataset.source = m.sourceId;
    el.style.setProperty('--pc', `var(--${m.platform})`);
    return el;
  }

  /* ---------------- placement ---------------- */
  const hideAfter = () => (S.general.fadeMessages ? Math.max(1, S.general.hideAfter) : 0);

  function insert(el) {
    if (S.general.scrollDirection === 'reversed') chat.prepend(el); else chat.appendChild(el);
    const max = Math.max(5, S.appearance.maxMessages | 0);
    while (chat.children.length > max) {
      const old = S.general.scrollDirection === 'reversed' ? chat.lastElementChild : chat.firstElementChild;
      els.delete(old.dataset.id); old.remove();
    }
  }

  function scheduleHide(el, seconds) {
    if (!seconds) return;
    clearTimeout(el._hide);
    el._hide = setTimeout(() => removeEl(el), seconds * 1000);
  }

  function removeEl(el) {
    if (!el || !el.isConnected) return;
    els.delete(el.dataset.id);
    if (el === joinPill) joinPill = null;
    el.classList.add('leaving');
    setTimeout(() => el.remove(), 420);
  }

  function show(m, animate = true) {
    if (!allowed(m)) return;
    const existing = els.get(m.id);
    if (existing && existing.isConnected) return update(existing, m);

    // Joins: one rolling pill instead of a flood of separate rows.
    if (m.type === 'join') {
      const el = build(m);
      if (joinPill && joinPill.isConnected) { joinPill.replaceWith(el); }
      else { insert(el); if (animate) el.classList.add(`enter-${S.appearance.animation}`); }
      joinPill = el;
      els.set(m.id, el);
      scheduleHide(el, S.general.joinLifetime || 6);
      lastChat = null;
      return;
    }

    const key = `${m.platform}:${m.user.id}`;
    const grouped = m.type === 'chat' && S.general.groupConsecutiveMessages && lastChat && lastChat.key === key && m.time - lastChat.time < 90000 && lastChat.el.isConnected && !m.flags?.reply;
    if (grouped && S.general.groupStyle === 'merge' && S.appearance.showMessage) return mergeInto(lastChat.first, m, key, animate);

    const el = build(m);
    if (grouped) el.classList.add('grouped');
    if (animate && S.appearance.animation !== 'none') el.classList.add(`enter-${S.appearance.animation}`);
    insert(el);
    els.set(m.id, el);
    lastChat = m.type === 'chat' ? { key, time: m.time, el, first: grouped ? lastChat.first : el } : null;
    const secs = hideAfter();
    if (secs) scheduleHide(el, m.event && m.type !== 'chat' ? secs * 2 : secs);
  }

  /** Follow-up messages from the same person, "same box" style: the message becomes another line in
      the first message's box, with only the line spacing between them. */
  const MAX_LINES = 8;
  function mergeInto(group, m, key, animate) {
    const bubble = group.querySelector(':scope > .bubble');
    const line = body(m);
    line.classList.add('more');
    line.dataset.id = m.id;
    line.dataset.user = `${m.sourceId}:${m.user.id}`;
    if (S.appearance.bigEmotes && isEmoteOnly(m)) line.classList.add('emote-only');
    if (hasMention(m)) line.classList.add('mention');
    if (animate && S.appearance.animation !== 'none') line.classList.add('line-in');
    bubble.appendChild(line);
    els.set(m.id, line);
    // A long run from one person keeps only the newest lines in the box.
    const lines = bubble.querySelectorAll(':scope > .body');
    for (let i = 0; i < lines.length - MAX_LINES; i++) { els.delete(lines[i].dataset.id); lines[i].remove(); }
    lastChat = { key, time: m.time, el: group, first: group };
    const secs = hideAfter();
    if (secs) scheduleHide(group, secs);
  }

  /** Same id again = an update (gift combo count, like counter): patch in place with a little bump. */
  function update(el, m) {
    const amount = el.querySelector('.amount, .amt');
    if (amount && m.event?.amount) {
      amount.textContent = m.event.amount.startsWith(' ') ? m.event.amount : (amount.classList.contains('amt') ? ' ' : '') + m.event.amount;
      amount.classList.remove('bump'); void amount.offsetWidth; amount.classList.add('bump');
    }
    const heart = el.querySelector('.lk-ic');
    if (heart) { heart.classList.remove('beat'); void heart.offsetWidth; heart.classList.add('beat'); }
    const card = el.querySelector('.card');
    if (card) card.classList.toggle('live-combo', !!m.event?.live);
    if (el.classList.contains('alert-line')) el.classList.toggle('live-combo', !!m.event?.live);
    if (m.flags?.repeat > 1) { // the same message again: its counter goes up
      const bd = el.matches('.body') ? el : el.querySelector('.body');
      if (bd) {
        let rep = bd.querySelector(':scope > .rep');
        if (!rep) rep = bd.appendChild(h('span', 'rep'));
        rep.textContent = `\u00d7${m.flags.repeat}`;
        rep.classList.remove('bump'); void rep.offsetWidth; rep.classList.add('bump');
      }
    }
    if (m.flags?.translation && !el.querySelector('.tr')) { // the translation arrived after the message
      const bd = el.matches('.body') ? el : el.querySelector('.body');
      const tr = translation(m);
      if (bd && tr) { tr.classList.add('tr-in'); bd.appendChild(tr); }
    }
    if (hideAfter()) scheduleHide(el, hideAfter() * 2);
  }

  function rerender() {
    chat.textContent = ''; els.clear(); lastChat = null; joinPill = null;
    const now = Date.now();
    const max = Math.max(5, S.appearance.maxMessages | 0);
    const keep = history.filter(m => m.type !== 'join' && (!hideAfter() || now - m.time < hideAfter() * 1000));
    for (const m of keep.slice(-max)) show(m, false);
  }

  function remember(m) {
    const i = history.findIndex(x => x.id === m.id);
    if (i >= 0) history[i] = m; else { history.push(m); if (history.length > 120) history.shift(); }
  }

  function onDelete(d) {
    const match = m => (d.all ? m.sourceId === d.sourceId : d.ids ? d.ids.includes(m.id) : d.userId ? m.sourceId === d.sourceId && m.user.id === d.userId : false);
    history = history.filter(m => !match(m));
    for (const el of [...chat.children]) {
      const hit = d.all ? el.dataset.source === d.sourceId
        : d.ids ? d.ids.includes(el.dataset.id)
        : d.userId ? el.dataset.user === `${d.sourceId}:${d.userId}` : false;
      const merged = el.querySelectorAll('.bubble > .body.more');
      if (d.ids) for (const line of merged) if (d.ids.includes(line.dataset.id)) removeEl(line);
      // Deleting the first message of a "same box" group only takes out its own line.
      if (hit && d.ids && merged.length) { el.querySelector('.bubble > .body:not(.more)')?.remove(); continue; }
      if (hit) removeEl(el);
    }
  }

  function setSources(sources) {
    mentionNames = [...new Set([...(sources || []).flatMap(s => [s.channel, s.target]).map(x => String(x || '').replace(/^@/, '').toLowerCase()).filter(x => x && !/^[\w-]{11}$/.test(x) && !/^\d+$/.test(x)),
      ...list(S?.general.mentionNames)])];
  }

  /* ---------------- pinned message: stays at the top (bottom when newest is on top) until unpinned ---------------- */
  let pinned = null, pinBox = null;
  function renderPin(animate) {
    if (!pinned || !S) { if (pinBox) { const old = pinBox; pinBox = null; old.classList.add('leaving'); setTimeout(() => old.remove(), 420); } fitPin(); return; }
    const el = build(pinned);
    el.classList.add('pinned');
    const tag = h('span', 'pin-tag'); tag.append(mergioIcon('pin', { stroke: 2.4 }), document.createTextNode('Pinned'));
    (el.querySelector('.bubble') || el).prepend(tag);
    const box = h('div', 'pin-box'); box.append(el);
    if (animate && S.appearance.animation !== 'none') box.classList.add('pin-in');
    if (pinBox) pinBox.replaceWith(box); else document.body.append(box);
    pinBox = box;
    fitPin();
  }
  /** keeps the chat from running under the pinned message */
  function fitPin() {
    const rev = S?.general.scrollDirection === 'reversed';
    // the chat box itself ends where the pin starts, so older messages are cut off there instead of sliding under it
    chat.style.top = ''; chat.style.bottom = '';
    chat.classList.toggle('under-pin', !!pinBox && !rev); chat.classList.toggle('over-pin', !!pinBox && rev);
    if (pinBox) { pinBox.classList.toggle('at-bottom', rev); chat.style[rev ? 'bottom' : 'top'] = `${pinBox.offsetHeight + 12}px`; }
  }
  if (window.ResizeObserver) new ResizeObserver(() => fitPin()).observe(document.body);
  function setPin(m, animate = true) { pinned = m && m.id ? m : null; renderPin(animate); }

  /* ---------------- connection ---------------- */
  /* ---------------- read chat aloud: one message at a time, the voice made by Mergio (src/chattts.js picks them) ---------------- */
  const readQueue = [], readDone = new Set();
  let reading = false;
  function readChat(m) {
    const T = S?.chatTts;
    if (!T?.enabled || !m.flags?.speak || isPreview || params.get('tts') === '0' || readDone.has(m.id)) return;
    readDone.add(m.id);
    if (readDone.size > 300) readDone.delete(readDone.values().next().value);
    readQueue.push(m.id);
    while (readQueue.length > 6) readQueue.shift(); // a busy chat: skip the oldest rather than fall behind
    if (!reading) nextRead();
  }
  async function nextRead() {
    const id = readQueue.shift();
    if (!id) { reading = false; return; }
    reading = true;
    const done = () => setTimeout(nextRead, 400);
    try {
      const r = await fetch(`/api/tts/chat?id=${encodeURIComponent(id)}`);
      const vol = Math.min(1, Math.max(0, Number(S.chatTts.volume) || 0));
      if (r.status === 200) {
        const url = URL.createObjectURL(await r.blob()), a = new Audio(url);
        a.volume = vol;
        a.onended = a.onerror = () => { URL.revokeObjectURL(url); done(); };
        await a.play().catch(() => { URL.revokeObjectURL(url); done(); });
      } else if (r.status === 503 && window.speechSynthesis) {
        const u = new SpeechSynthesisUtterance((await r.json()).text);
        u.volume = vol; u.onend = u.onerror = done;
        speechSynthesis.speak(u);
      } else done();
    } catch { done(); }
  }

  let retry = 0, lastSources = [];
  function connect() {
    const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws?client=${isPreview ? 'preview' : 'overlay'}${window.obsstudio ? '&obs=1' : ''}`);
    ws.onopen = () => { retry = 0; connBadge.hidden = true; };
    ws.onmessage = e => {
      const d = JSON.parse(e.data);
      switch (d.op) {
        case 'hello':
          lastSources = d.sources; history = d.recent || [];
          applySettings(d.settings); setSources(lastSources); rerender();
          setPin(d.live?.pinned, false);
          openPoll = pollFrom(d.stage);
          break;
        case 'stage': openPoll = pollFrom(d.stage); break;
        case 'settings': applySettings(d.settings); setSources(lastSources); renderPin(false); break;
        case 'pin': setPin(d.msg); break;
        case 'sources': lastSources = d.sources; setSources(d.sources); break;
        case 'msg': remember(d.msg); show(d.msg); readChat(d.msg); break;
        case 'delete': onDelete(d); break;
        case 'clear': history = Array.isArray(d.keep) ? history.filter(m => d.keep.includes(m.id)) : []; rerender(); break;
      }
    };
    ws.onclose = () => {
      if (!isPreview) connBadge.hidden = retry < 2;
      setTimeout(connect, Math.min(10000, 1000 * 2 ** retry++));
    };
  }
  connect();
})();
