/* Mergio credits roll: this stream's gifters, subscribers, followers and chatters rolling up like a movie's
 * end credits. Reads /api/credits (the stream history). ?bg=1 adds a dark background, ?speed=1.5 overrides
 * the speed, ?preview=1 shows sample names when there's no stream yet. */
(() => {
  'use strict';
  const q = new URLSearchParams(location.search);
  if (q.get('bg') === '1') document.body.classList.add('bg');
  const roll = document.getElementById('roll');
  const stage = document.getElementById('stage');
  const h = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const SAMPLE = { duration: '2h 14m', messages: 1203, gifters: [['PixelPanda', 'tiktok'], ['TurboTaco', 'twitch']], subs: [['LunaByte', 'youtube']], followers: [['mochi_moo', 'kick'], ['Saffron', 'tiktok'], ['ZenMaster99', 'twitch']], chatters: ['PixelPanda', 'TurboTaco', 'Saffron', 'mochi_moo', 'ZenMaster99', 'LunaByte', 'GhostRider', 'NovaKid'].map((n, i) => [n, ['twitch', 'youtube', 'kick', 'tiktok'][i % 4]]) };
  const asList = l => (l || []).map(x => (Array.isArray(x) ? { name: x[0], platform: x[1] } : x));

  let y = 0, last = 0, speed = 1, loop = false, raf = 0;

  function section(title, list, one) {
    if (!list.length) return null;
    const s = h('section', 'sec');
    s.appendChild(h('h2', '', title));
    const names = h('div', `names ${one ? 'one' : ''}`);
    const seen = new Set();
    for (const x of list) {
      const k = `${x.platform}:${x.name}`;
      if (seen.has(k)) continue; seen.add(k);
      const n = h('span', 'n');
      if (window.mergioIcon && x.platform) n.appendChild(mergioIcon(x.platform));
      n.appendChild(document.createTextNode(x.name));
      names.appendChild(n);
    }
    s.appendChild(names);
    return s;
  }

  function build(data) {
    const st = data.settings, s = data.stream || (q.get('preview') === '1' ? SAMPLE : null);
    speed = Number(q.get('speed')) || st.speed || 1;
    loop = q.get('loop') ? q.get('loop') === '1' : st.loop;
    roll.textContent = '';
    if (!s) { stage.appendChild(h('div', 'empty', 'The credits fill in during your stream.')); return false; }
    roll.appendChild(h('div', 'title', st.title || 'Thanks for watching!'));
    roll.appendChild(h('div', 'sub', `${s.duration} · ${Number(s.messages).toLocaleString()} messages`));
    const parts = [
      st.gifters && section('Supporters', asList(s.gifters), true),
      st.subs && section('Subscribers', asList(s.subs)),
      st.followers && section('New followers', asList(s.followers)),
      st.chatters && section('In the chat', asList(s.chatters)),
    ].filter(Boolean);
    for (const p of parts) roll.appendChild(p);
    roll.appendChild(h('div', 'end', 'See you next stream'));
    return true;
  }

  function frame(t) {
    const dt = last ? Math.min(64, t - last) : 16; last = t;
    y += dt * 0.06 * speed; // about 60 px a second at speed 1
    const end = roll.offsetHeight + stage.clientHeight * 0.5;
    if (y >= end) {
      if (loop) y = 0;
      else { y = end - stage.clientHeight * 0.5; roll.style.transform = `translateY(${-y}px)`; return; } // stays on the last screen
    }
    roll.style.transform = `translateY(${-y}px)`;
    raf = requestAnimationFrame(frame);
  }

  async function start() {
    let data;
    try { data = await (await fetch('/api/credits')).json(); } catch { data = { settings: {}, stream: null }; }
    cancelAnimationFrame(raf);
    y = 0; last = 0;
    if (build(data)) raf = requestAnimationFrame(frame);
  }
  // OBS reloads the page when the scene becomes visible (with "Refresh when the scene becomes active"): each show starts fresh
  start();
})();
