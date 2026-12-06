/* Recap: the numbers of this (or a past) stream, as a CSV, a picture or a Discord post, and the credits roll
 * overlay that lists everyone who chatted, gifted and followed. */
(() => {
  const { h, icon } = MG;
  let data = null; // GET /api/history: { stream, text, streams }
  let pick = '';   // '' = this or the last stream

  async function load() {
    try { data = await MG.api('GET', `/api/history${pick ? `?id=${encodeURIComponent(pick)}` : ''}`); } catch (e) { MG.toast(e.message, true); }
    if (MG.current() === 'recap') MG.render();
  }
  const dur = ms => { const m = Math.max(1, Math.round(ms / 60000)), hh = Math.floor(m / 60); return hh ? `${hh}h ${m % 60}m` : `${m}m`; };
  const when = t => new Date(t).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });

  /* ---------- the picture ---------- */
  function drawPicture(s) {
    const W = 1080, H = 1350, c = h('canvas', { width: W, height: H }), x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#1b1036'); g.addColorStop(1, '#070611');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    const glow = x.createRadialGradient(W * 0.8, 120, 10, W * 0.8, 120, 600); glow.addColorStop(0, 'rgba(255,45,143,.35)'); glow.addColorStop(1, 'rgba(255,45,143,0)');
    x.fillStyle = glow; x.fillRect(0, 0, W, H);
    const text = (t, px, y, { size = 40, weight = 700, color = '#fff', align = 'left' } = {}) => { x.font = `${weight} ${size}px Inter, Segoe UI, sans-serif`; x.fillStyle = color; x.textAlign = align; x.fillText(String(t), px, y); };
    const name = MG.st.settings.golive?.name || MG.st.sources[0]?.channel || 'My stream';
    text('STREAM RECAP', 80, 130, { size: 30, weight: 800, color: '#ffd36e' });
    text(name, 80, 205, { size: 64, weight: 800 });
    text(`${when(s.start)} · ${dur(s.duration)}`, 80, 260, { size: 30, weight: 500, color: '#c9c3e6' });
    const tiles = [['Messages', s.messages], ['Chatters', s.chatterCount], ['Peak viewers', s.peakTotal || '—'], ['New followers', s.followers.length], ['Subs', s.subs.length], ['First-timers', s.firstTimers.length]];
    tiles.forEach(([l, n], i) => {
      const tx = 80 + (i % 3) * 315, ty = 320 + Math.floor(i / 3) * 190;
      x.fillStyle = 'rgba(255,255,255,.06)'; x.beginPath(); x.roundRect(tx, ty, 290, 165, 24); x.fill();
      text(Number.isFinite(n) ? n.toLocaleString() : n, tx + 28, ty + 92, { size: 58, weight: 800 });
      text(l, tx + 28, ty + 136, { size: 26, weight: 600, color: '#b9b6cc' });
    });
    const list = (title, rows, y0) => {
      text(title, 80, y0, { size: 28, weight: 800, color: '#ffd36e' });
      rows.slice(0, 5).forEach((r, i) => { text(`${i + 1}. ${r[0]}`, 80, y0 + 52 + i * 46, { size: 32, weight: 600 }); text(r[1], W - 80, y0 + 52 + i * 46, { size: 30, weight: 600, color: '#c9c3e6', align: 'right' }); });
    };
    list('TOP CHATTERS', s.topChatters.map(c2 => [c2.name, `${c2.count} msgs`]), 760);
    if (s.biggest) { text('BIGGEST GIFT', 80, 1100, { size: 28, weight: 800, color: '#ffd36e' }); text(`${s.biggest.name}${s.biggest.what ? ` · ${s.biggest.what}` : ''}`.slice(0, 48), 80, 1152, { size: 34, weight: 700 }); }
    text('Made with Mergio', W - 80, H - 60, { size: 24, weight: 600, color: 'rgba(255,255,255,.45)', align: 'right' });
    return c;
  }
  function savePicture(s) {
    drawPicture(s).toBlob(b => {
      const a = h('a', { href: URL.createObjectURL(b), download: `stream-recap-${s.id}.png` });
      document.body.append(a); a.click(); a.remove(); MG.toast('Picture saved');
    }, 'image/png');
  }

  async function postNow(s) {
    await MG.flush();
    if (!await MG.confirm({ title: 'Post the recap to Discord?', text: 'Your go-live bot posts it in your go-live channels, without pinging anyone.', ok: 'Post' })) return;
    try {
      const r = await MG.api('POST', '/api/recap/post', { id: s.live ? '' : s.id });
      const bad = r.results.filter(x => !x.ok);
      MG.toast(bad.length ? bad.map(x => `${x.label}: ${x.error}`).join(' ') : 'Recap posted', !!bad.length);
    } catch (e) { MG.toast(e.message, true); }
  }

  /* ---------- page ---------- */
  function statsCard(s) {
    const tile = (ic, n, label, sub) => h('div', { class: 'rc-tile' }, icon(ic), h('b', { text: typeof n === 'number' ? n.toLocaleString() : n }), h('span', { text: label }), sub ? h('small', { text: sub }) : null);
    const peaks = Object.entries(s.peaks).filter(([, n]) => n).map(([p, n]) => `${MG.pname(p)} ${n.toLocaleString()}`).join(' · ');
    const people = (title, list, fmt) => h('div', { class: 'rc-list' }, h('h3', { text: title }),
      list.length ? h('ol', {}, ...list.slice(0, 10).map(x => h('li', {}, MG.colorIcon(x.platform), h('span', { class: 'rc-n', text: x.name }), h('span', { class: 'rc-v', text: fmt(x) })))) : h('p', { class: 'hint', text: 'Nobody yet' }));
    const options = [['', data.stream?.live ? 'This stream (live now)' : 'The last stream'], ...data.streams.map(x => [x.id, `${when(x.start)} · ${x.messages} messages`])];
    return MG.card(s.live ? 'This stream' : `Stream of ${when(s.start)}`, null,
      h('div', { class: 'rc-top' },
        data.streams.length ? MG.dropdown({ id: 'rc-pick', value: pick, options, label: 'Stream', onchange: v => { pick = v; load(); } }) : null,
        s.live ? h('span', { class: 'pill live' }, h('span', { class: 'dot' }), `Live for ${dur(s.duration)}`) : h('span', { class: 'pill' }, dur(s.duration))),
      h('div', { class: 'rc-tiles' },
        tile('chat', s.messages, 'messages'), tile('user', s.chatterCount, 'chatters'), tile('eye', s.peakTotal || '—', 'peak viewers', peaks),
        tile('follow', s.followers.length, 'new followers'), tile('star', s.subs.length, 'subs'), tile('sparkle', s.firstTimers.length, 'first-timers')),
      s.biggest ? h('div', { class: 'rc-big' }, icon('gem'), h('span', {}, 'Biggest gift: ', h('b', { text: s.biggest.name }), s.biggest.what ? ` · ${s.biggest.what}` : '')) : null,
      h('div', { class: 'rc-lists' }, people('Top chatters', s.topChatters, x => `${x.count}`), people('Top gifters', s.topGifters, x => `${x.count} gift${x.count > 1 ? 's' : ''}`)),
      h('div', { class: 'btn-row' },
        h('a', { class: 'btn', href: `/api/history/csv${s.live ? '' : `?id=${encodeURIComponent(s.id)}`}`, download: '' }, icon('download'), 'Export CSV'),
        h('button', { class: 'btn', onclick: () => savePicture(s) }, icon('image'), 'Save picture'),
        h('button', { class: 'btn', onclick: () => postNow(s) }, icon('megaphone'), 'Post to Discord'),
        s.live ? h('button', { class: 'btn ghost', onclick: async () => { if (await MG.confirm({ title: 'End this stream’s recap now?', text: 'Mergio starts a new recap with the next message. It ends by itself 10 minutes after you go offline.', ok: 'End it' })) { await MG.api('POST', '/api/history/end', {}).catch(e => MG.toast(e.message, true)); pick = ''; load(); } } }, 'End stream now') : null));
  }

  function render(c) {
    if (!MG.st.settings.history.enabled) {
      c.append(MG.card('Recap', null, h('div', { class: 'empty' }, icon('folder'), h('b', { text: 'Stream history is off' }), h('span', { text: 'Turn on Keep stream history on the Community page to get recaps and the credits roll.' }),
        h('button', { class: 'btn primary', onclick: () => MG.go('community') }, 'Open Community'))));
      return;
    }
    if (!data) { load(); c.append(MG.card('Recap', null, h('p', { class: 'hint', text: 'Loading…' }))); return; }
    const s = data.stream;
    c.append(s ? statsCard(s) : MG.card('Recap', null, h('div', { class: 'empty' }, icon('chat'), h('b', { text: 'No streams yet' }), h('span', { text: 'The recap fills in by itself while you stream.' }))));

    c.append(MG.card('Recap on Discord', 'Your go-live Discord bot can post the recap when a stream ends (10 minutes after you go offline). No pings.',
      MG.fieldList([
        ['history', { key: 'recapDiscord', icon: 'megaphone', label: 'Post the recap when a stream ends', hint: 'To your go-live Discord channels', type: 'toggle' }],
        ['history', { key: 'recapMessage', icon: 'type', label: 'Message', type: 'textarea', wide: true }],
      ]),
      h('p', { class: 'hint gl-keys' }, 'Fill-ins: ', ...['{duration}', '{messages}', '{chatters}', '{peak}', '{peaks}', '{topChatters}', '{topGifters}', '{followers}', '{subs}', '{biggest}', '{firstTimers}'].map(k => h('code', { text: k }))),
      s ? h('pre', { class: 'gl-preview plain', text: data.text }) : null));

    const url = `${location.origin}/credits`;
    c.append(MG.card('Credits roll', 'A movie-style end screen with this stream’s supporters, subscribers, new followers and chatters. Add it to OBS as a browser source on your ending scene.',
      h('div', { class: 'rc-credits' },
        h('iframe', { class: 'rc-frame', src: '/credits?preview=1&bg=1', title: 'Credits roll preview' }),
        h('div', {},
          h('div', { class: 'btn-row' }, h('code', { class: 'rc-url', text: url }), h('button', { class: 'btn sm primary', onclick: () => MG.copy(url) }, icon('copy'), 'Copy link'),
            h('button', { class: 'btn sm', onclick: () => { const f = document.querySelector('.rc-frame'); f.src = f.src; } }, icon('refresh'), 'Replay')),
          h('p', { class: 'hint', text: 'Size 1920 × 1080. Tick “Refresh browser when scene becomes active” in OBS so it starts from the top each time. Add ?bg=1 for a dark background.' }),
          MG.fieldList([
            ['history', { key: 'creditsTitle', icon: 'type', label: 'Title', placeholder: 'Thanks for watching!' }],
            ['history', { key: 'creditsSpeed', icon: 'timer', label: 'Speed', type: 'range', min: 0.3, max: 4, step: 0.1, unit: '×' }],
            ['history', { key: 'creditsGifters', icon: 'gift', label: 'Supporters', type: 'toggle' }],
            ['history', { key: 'creditsSubs', icon: 'star', label: 'Subscribers', type: 'toggle' }],
            ['history', { key: 'creditsFollowers', icon: 'follow', label: 'New followers', type: 'toggle' }],
            ['history', { key: 'creditsChatters', icon: 'chat', label: 'Chatters', type: 'toggle' }],
            ['history', { key: 'creditsLoop', icon: 'refresh', label: 'Start again at the end', hint: 'Off = it stays on the last screen', type: 'toggle' }],
          ])))));
  }

  MG.on('saved', () => { if (MG.current() === 'recap') { clearTimeout(render.t); render.t = setTimeout(load, 300); } });
  MG.page({ id: 'recap', order: 54, group: 'live', label: 'Recap', icon: 'bar', title: 'Recap', subtitle: 'Your stream in numbers, and the credits roll', render: c => { render(c); } });
})();
