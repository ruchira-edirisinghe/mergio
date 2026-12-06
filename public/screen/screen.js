/* Mergio break screens: "Starting soon", "Be right back" and "Thanks for watching" as one full-screen
   browser source, with a countdown, the live chat and your latest supporters. Drawn on a 1920x1080 canvas
   that scales to the browser source. ?mode=brb pins one screen to an OBS scene; otherwise the control
   panel picks which one shows. */
(() => {
  'use strict';
  const C = window.MGCounter, { h } = C;
  const $ = s => document.querySelector(s);
  const canvas = $('#canvas');
  const pinned = ['starting', 'brb', 'ending'].includes(C.params.get('mode')) ? C.params.get('mode') : '';
  const LABEL = { starting: ['Starting in', 'Any second now', 'Live soon'], brb: ['Back in', 'Back any second', 'Short break'], ending: ['Ending in', 'That’s a wrap', 'Stream over'] };
  const safeUrl = u => (typeof u === 'string' && (/^https:\/\//i.test(u) || /^\/(avatar|shared)\//.test(u)) ? u : '');

  let S = null;                          // screens settings
  let state = { mode: '', endsAt: 0, startedAt: 0 }, skew = 0; // the panel's choice; skew = Mergio's clock minus ours
  const chat = [], fans = [];            // the latest chat messages and supporters (newest last)
  const popQ = [];

  /* ---------- fit the 1920x1080 canvas to the browser source ---------- */
  const fit = () => { const k = Math.min(innerWidth / 1920, innerHeight / 1080); canvas.style.transform = `translate(-50%, -50%) scale(${k})`; };
  addEventListener('resize', fit); fit();

  const mode = () => pinned || state.mode || (C.isPreview ? 'starting' : '');

  function applySettings(all) {
    S = all.screens || {};
    const r = document.documentElement.style;
    r.setProperty('--font', C.font(S.font));
    r.setProperty('--accent', S.accent); r.setProperty('--accent2', S.accent2); r.setProperty('--text', S.textColor);
    draw();
  }

  function draw() {
    if (!S) return;
    const m = mode();
    const on = !!m && (S.enabled || C.isPreview);
    canvas.className = `bg-${S.background} m-${m || 'none'} ${on ? 'on' : ''} ${S.showChat ? 'has-chat' : ''}`;
    if (!m) return;
    $('.kicker').textContent = LABEL[m][2];
    $('.title').textContent = S[`${m}Title`] || '';
    $('.text').textContent = S[`${m}Text`] || '';
    $('.socials').hidden = !(S.showSocials && S.socials);
    $('.socials').textContent = S.socials || '';
    $('.chat').hidden = !S.showChat;
    $('.fans').hidden = !(S.showAlerts && fans.length);
    drawChat(); drawFans(); tick();
  }

  /* ---------- the countdown ---------- */
  const two = n => String(n).padStart(2, '0');
  function tick() {
    if (!S) return;
    const m = mode(), box = $('.count');
    const ends = state.endsAt || (C.isPreview ? demoEnds : 0);
    box.hidden = !(m && S.showCountdown && ends);
    if (box.hidden) return;
    const now = Date.now() + skew, left = Math.max(0, Math.ceil((ends - now) / 1000));
    const start = state.endsAt ? state.startedAt : demoEnds - 5 * 60000;
    box.classList.toggle('done', left === 0);
    box.querySelector('.lbl').textContent = left ? LABEL[m][0] : '';
    box.querySelector('.time').textContent = left ? (left >= 3600 ? `${Math.floor(left / 3600)}:${two(Math.floor(left / 60) % 60)}:${two(left % 60)}` : `${two(Math.floor(left / 60))}:${two(left % 60)}`) : LABEL[m][1];
    const total = ends - start;
    box.querySelector('.bar i').style.transform = `scaleX(${total > 0 ? Math.min(1, Math.max(0, (now - start) / total)) : 1})`;
  }
  setInterval(tick, 250);
  let demoEnds = Date.now() + 4 * 60000 + 32000;

  /* ---------- chat and supporters ---------- */
  const isAlert = m => m.event && !['join', 'like', 'share'].includes(m.type);
  const isChat = m => m.type === 'chat' && !m.flags?.filtered && !m.flags?.hidden;
  function body(m) {
    const span = h('span', 'msg');
    for (const p of m.parts || []) {
      const url = p.type === 'emote' ? safeUrl(p.url) : '';
      if (url) { const img = h('img', 'emote'); img.src = url; img.alt = p.name; img.referrerPolicy = 'no-referrer'; span.appendChild(img); }
      else span.appendChild(document.createTextNode(p.type === 'emote' ? p.name : p.text || ''));
    }
    return span;
  }
  const who = m => h('b', 'nm', m.user?.name || 'Someone');
  const plat = m => { const s = h('span', `pi p-${m.platform}`); s.style.color = C.COLORS[m.platform] || '#fff'; s.appendChild(mergioIcon(m.platform)); return s; };
  const what = m => `${m.event.title || ''}${m.event.amount && !(m.event.title || '').includes(m.event.amount) ? ` ${m.event.amount}` : ''}`.trim();

  function drawChat() {
    const ol = $('.chat ol');
    ol.textContent = '';
    for (const m of chat.slice(-9)) {
      const li = h('li');
      const nm = who(m); if (m.user?.color) nm.style.color = m.user.color;
      li.append(plat(m), nm, body(m));
      ol.appendChild(li);
    }
  }
  function drawFans() {
    const ol = $('.fans ol');
    ol.textContent = '';
    for (const m of fans.slice(-4).reverse()) { const li = h('li'); li.append(plat(m), who(m), h('span', 'w', what(m))); ol.appendChild(li); }
    $('.fans').hidden = !(S?.showAlerts && fans.length);
  }

  /* a new alert pops up in the middle for a few seconds, one after another */
  let popping = false;
  function pop() {
    if (popping || !popQ.length) return;
    const m = popQ.shift(), el = $('.pop');
    popping = true;
    el.textContent = '';
    el.append(plat(m), h('div', 'pt', ''), h('div', 'pw', what(m)));
    el.querySelector('.pt').append(who(m));
    el.hidden = false; C.replay(el, 'in');
    setTimeout(() => { el.classList.remove('in'); el.classList.add('out'); }, 4200);
    setTimeout(() => { el.hidden = true; el.classList.remove('out'); popping = false; pop(); }, 4700);
  }

  function add(m, live) {
    if (isChat(m)) { if (chat.some(x => x.id === m.id)) return; chat.push(m); if (chat.length > 30) chat.shift(); }
    else if (isAlert(m)) {
      const i = fans.findIndex(x => x.id === m.id); // a gift combo counting up updates its line
      if (i >= 0) fans[i] = m; else { fans.push(m); if (fans.length > 20) fans.shift(); if (live && S?.showAlerts && mode() && S.enabled) { popQ.push(m); if (popQ.length > 5) popQ.shift(); pop(); } }
    } else return;
    if (live) { drawChat(); drawFans(); }
  }

  /* ---------- sample chat for the control panel's preview ---------- */
  function demo() {
    if (!C.isPreview || chat.length) return;
    const u = (name, platform, color) => ({ name, color, platform });
    const lines = [[u('NimalPlays', 'youtube', '#ffb341'), 'hype!! 🔥🔥'], [u('kasun_lk', 'twitch', '#9df'), 'just got here, what are we playing?'], [u('Sachi', 'tiktok', '#ff7ab6'), 'good evening everyone'],
      [u('dilan99', 'kick', '#7f7'), 'let’s gooo'], [u('Amaya', 'youtube', ''), 'can’t wait'], [u('ruwan.g', 'facebook', '#8ab4ff'), 'hi from Kandy 👋']];
    lines.forEach(([x, t], i) => add({ id: `d${i}`, type: 'chat', platform: x.platform, user: { name: x.name, color: x.color }, parts: [{ type: 'text', text: t }] }, false));
    [['Tharu', 'tiktok', 'sent Galaxy', '×3'], ['GamerGuy', 'twitch', 'cheered', '500 bits'], ['Ishara', 'youtube', 'Super Chat', '$10.00']]
      .forEach(([n, p, t, a], i) => add({ id: `f${i}`, type: 'gift', platform: p, user: { name: n }, event: { kind: 'gift', title: t, amount: a } }, false));
  }

  /* ---------- live connection ---------- */
  let retry = 0;
  function open() {
    const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws?client=${C.isPreview ? 'preview' : 'screen'}${window.obsstudio ? '&obs=1' : ''}`);
    ws.onopen = () => { retry = 0; };
    ws.onmessage = e => {
      const d = JSON.parse(e.data);
      if (d.op === 'hello') {
        chat.length = fans.length = 0;
        for (const m of d.recent || []) add(m, false);
        demo();
        if (d.screen) { state = d.screen; skew = d.screen.now - Date.now(); }
        applySettings(d.settings);
      }
      if (d.op === 'settings') applySettings(d.settings);
      if (d.op === 'screen') { state = d.screen; skew = d.screen.now - Date.now(); draw(); }
      if (d.op === 'msg') add(d.msg, true);
      if (d.op === 'delete') { // a moderator removed a message, a user's messages or a whole chat
        const hit = m => (d.all ? m.sourceId === d.sourceId : d.ids ? d.ids.includes(m.id) : d.userId ? m.sourceId === d.sourceId && m.user?.id === d.userId : false);
        for (const l of [chat, fans]) for (let i = l.length - 1; i >= 0; i--) if (hit(l[i])) l.splice(i, 1);
        drawChat(); drawFans();
      }
      if (d.op === 'clear') { chat.length = 0; drawChat(); }
    };
    ws.onclose = () => setTimeout(open, Math.min(10000, 1000 * 2 ** retry++));
  }
  open();
})();
