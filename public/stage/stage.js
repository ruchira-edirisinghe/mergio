/* Mergio Stage: one browser source for the things you put on screen while live. Each widget (the Q&A
   question, and more) has its own place (top, centre or bottom) and slides in and out by itself. */
(() => {
  'use strict';
  const C = window.MGCounter, { h } = C;
  const preview = C.isPreview, demo = C.params.get('demo') === '1';
  let S = null;              // all public settings
  let state = {};            // what the server says is on stage
  const shown = new Map();   // widget key -> { el, sig }

  if (C.params.get('bg') === '1') document.documentElement.classList.add('bg');
  // everything is laid out on a 1920x1080 stage and scaled to the browser source (or a preview frame)
  const root = document.getElementById('stage');
  const fit = () => { root.style.transform = `scale(${Math.min(innerWidth / 1920, innerHeight / 1080)})`; };
  addEventListener('resize', fit); fit();

  const safeImg = u => (/^(https:\/\/|\/avatar\/)/.test(u || '') ? u : '');
  function avatar(user) {
    const img = h('img', 'av');
    img.alt = ''; img.referrerPolicy = 'no-referrer'; img.decoding = 'async';
    const fallback = `/avatar/default/${encodeURIComponent(user.name || '?')}`;
    img.src = safeImg(user.avatar) || fallback;
    img.onerror = () => { img.onerror = null; img.src = fallback; };
    return img;
  }

  /* ---------- widgets: each turns its data into an element, and says where it goes ---------- */
  const WIDGETS = {
    qna: {
      pos: () => S.qna?.position || 'bottom',
      sig: d => `${d.id}|${d.at}`,
      render(d) {
        const Q = S.qna || {};
        const el = h('section', `w qna p-${d.platform}`);
        el.style.setProperty('--accent', Q.accent || '#8b5cf6');
        el.style.setProperty('--size', Q.size || 1);
        el.style.setProperty('--pc', C.COLORS[d.platform] || '#8b5cf6');
        const label = h('div', 'q-label');
        label.append(C.icon('help', 'q-ic'), h('span', null, 'Question'));
        const who = h('div', 'q-who');
        const plat = C.icon(d.platform, 'q-plat');
        const name = h('b', null, d.user.name);
        who.append(avatar(d.user), plat, name);
        el.append(label, h('p', 'q-text', d.text), who);
        return el;
      },
    },
  };

  WIDGETS.poll = {
    pos: () => S.polls?.position || 'top',
    sig: d => `${d.id}|${d.ended}`,
    render(d) {
      const P = S.polls || {};
      const el = h('section', `w poll ${d.ended ? 'ended' : ''}`);
      el.style.setProperty('--accent', P.accent || '#22d3ee');
      el.style.setProperty('--size', P.size || 1);
      const head = h('div', 'p-head');
      const label = h('div', 'p-label');
      label.append(C.icon('bar', 'p-ic'), h('span', null, d.ended ? 'Results' : 'Poll'));
      head.append(label, h('span', 'p-time'));
      el.append(head, d.question ? h('h2', 'p-q', d.question) : '');
      const list = h('div', 'p-opts');
      d.options.forEach((o, i) => {
        const row = h('div', 'p-opt');
        row.dataset.i = i;
        const bar = h('div', 'p-bar');
        const line = h('div', 'p-line');
        line.append(h('span', 'p-num', String(i + 1)), h('span', 'p-text', o.text), h('span', 'p-pct'));
        row.append(bar, line);
        list.append(row);
      });
      const foot = h('div', 'p-foot');
      foot.append(h('span', 'p-total'), h('span', 'p-how', d.ended ? '' : `Type ${d.options.map((_, i) => i + 1).join(', ')} in chat to vote`));
      el.append(list, foot);
      this.update(el, d);
      return el;
    },
    update(el, d) {
      const P = S.polls || {};
      const tot = d.total || 0;
      el.querySelectorAll('.p-opt').forEach(row => {
        const o = d.options[row.dataset.i];
        const pct = tot ? Math.round(o.votes / tot * 100) : 0;
        row.querySelector('.p-bar').style.width = `${pct}%`;
        row.querySelector('.p-pct').textContent = P.showCounts !== false ? `${pct}% · ${o.votes}` : `${pct}%`;
        row.classList.toggle('win', d.ended && d.winners.includes(Number(row.dataset.i)));
      });
      el.querySelector('.p-total').textContent = `${tot.toLocaleString()} vote${tot === 1 ? '' : 's'}`;
      clearInterval(el._tick);
      const t = el.querySelector('.p-time');
      const tick = () => { const s = Math.max(0, Math.ceil((d.endsAt - Date.now()) / 1000)); t.textContent = d.ended ? 'Ended' : d.endsAt ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : ''; };
      tick();
      if (!d.ended && d.endsAt) el._tick = setInterval(tick, 500);
    },
  };

  function draw() {
    if (!S) return;
    const want = demo || (preview && !Object.keys(state).length) ? sample() : state;
    for (const [key, w] of Object.entries(WIDGETS)) {
      const d = want[key];
      const cur = shown.get(key);
      const sig = d ? `${w.sig(d)}|${w.pos()}|${JSON.stringify(S[key] || {})}` : '';
      if (cur && cur.sig === sig) { w.update?.(cur.el, d); continue; }
      if (cur) leave(cur.el);
      shown.delete(key);
      if (!d) continue;
      const el = w.render(d);
      document.querySelector(`.slot[data-pos="${w.pos()}"]`)?.append(el);
      requestAnimationFrame(() => el.classList.add('in'));
      shown.set(key, { el, sig });
    }
  }
  function leave(el) {
    el.classList.remove('in'); el.classList.add('out');
    setTimeout(() => el.remove(), 600);
  }

  function sample() {
    return { poll: { id: 'demo', question: 'Which game next stream?', options: [{ text: 'GTA VI', votes: 48 }, { text: 'Minecraft', votes: 27 }, { text: 'Valorant', votes: 15 }], total: 90, endsAt: Date.now() + 42000, ended: false, winners: [] }, qna: { id: 'demo', at: 1, platform: 'youtube', user: { name: 'PixelPanda', avatar: '' }, text: 'What game are you playing next week, and will you stream it on Kick too?' } };
  }

  function connect() {
    let retry = 0;
    const open = () => {
      const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws?client=${preview ? 'preview' : 'stage'}${window.obsstudio ? '&obs=1' : ''}`);
      ws.onopen = () => { retry = 0; };
      ws.onmessage = e => {
        const d = JSON.parse(e.data);
        if (d.op === 'hello') { S = d.settings; state = d.stage || {}; draw(); }
        if (d.op === 'settings') { S = d.settings; draw(); }
        if (d.op === 'stage') { state = d.stage || {}; draw(); }
      };
      ws.onclose = () => setTimeout(open, Math.min(10000, 1000 * 2 ** retry++));
    };
    open();
  }
  connect();
})();
