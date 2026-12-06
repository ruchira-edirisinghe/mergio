/* Break screens: Starting soon, Be right back and Thanks for watching, as one OBS browser source with a
   countdown, the live chat and your latest supporters. */
(() => {
  const { h, icon } = MG;
  const SC = 'screens';
  const MODES = [['starting', 'Starting soon', 'clock'], ['brb', 'Be right back', 'timer'], ['ending', 'Thanks for watching', 'heart']];
  const GROUPS = [
    { title: 'Words', sub: 'What each screen says', items: [
      { sub: 'Starting soon' },
      [SC, { key: 'startingTitle', icon: 'type', label: 'Title', type: 'text', placeholder: 'Starting soon' }],
      [SC, { key: 'startingText', icon: 'chat', label: 'Line under it', type: 'text', placeholder: 'Grab a drink and say hi in the chat' }],
      { sub: 'Be right back' },
      [SC, { key: 'brbTitle', icon: 'type', label: 'Title', type: 'text', placeholder: 'Be right back' }],
      [SC, { key: 'brbText', icon: 'chat', label: 'Line under it', type: 'text', placeholder: 'Keep chatting, I can still read it' }],
      { sub: 'Thanks for watching' },
      [SC, { key: 'endingTitle', icon: 'type', label: 'Title', type: 'text', placeholder: 'Thanks for watching' }],
      [SC, { key: 'endingText', icon: 'chat', label: 'Line under it', type: 'text', placeholder: 'See you next stream' }],
    ] },
    { title: 'What shows', sub: 'Switch each part on or off', items: [
      [SC, { key: 'showCountdown', icon: 'timer', label: 'Countdown', hint: 'Shows while a countdown runs, with a progress bar', type: 'toggle' }],
      [SC, { key: 'showChat', icon: 'chat', label: 'Live chat', hint: 'Every platform’s chat beside the title', type: 'toggle' }],
      [SC, { key: 'showAlerts', icon: 'bell', label: 'Alerts and supporters', hint: 'New gifts pop up; the latest supporters are thanked at the bottom', type: 'toggle' }],
      [SC, { key: 'showSocials', icon: 'link', label: 'Your channels', hint: 'A line of links at the bottom', type: 'toggle' }],
      [SC, { key: 'socials', icon: 'at', label: 'Channels to show', type: 'text', placeholder: 'youtube.com/@you · twitch.tv/you', when: s => s.screens.showSocials }],
    ] },
    { title: 'Look', sub: 'Background, colours and font', items: [
      [SC, { key: 'background', icon: 'layers', label: 'Background', hint: 'Clear lets your own OBS background show through', type: 'select', options: [['aurora', 'Aurora'], ['grid', 'Retro grid'], ['clear', 'Clear']] }],
      [SC, { key: 'accent', icon: 'palette', label: 'Main colour', type: 'color' }],
      [SC, { key: 'accent2', icon: 'droplet', label: 'Second colour', type: 'color' }],
      [SC, { key: 'textColor', icon: 'droplet', label: 'Text colour', type: 'color' }],
      [SC, { key: 'font', icon: 'type', label: 'Font', hint: 'Any Google Font or a font on your PC', type: 'font', suggestions: MG.FONTS || [] }],
    ] },
  ];

  const go = async body => { try { MG.screen = await MG.api('POST', '/api/screen', body); MG.render(); } catch (e) { MG.toast(e.message, true); } };
  const two = n => String(n).padStart(2, '0');
  function left() {
    const s = MG.screen;
    if (!s?.endsAt) return '';
    const sec = Math.max(0, Math.ceil((s.endsAt - s.now) / 1000 - (performance.now() - (s._got || 0)) / 1000));
    return sec ? `${two(Math.floor(sec / 60))}:${two(sec % 60)}` : 'Done';
  }
  let timer = null;

  function render(c) {
    const S = MG.st.settings.screens, cur = MG.screen || { mode: '' };
    if (MG.screen && !MG.screen._got) MG.screen._got = performance.now();
    const base = MG.st.overlayUrl.replace(/\/overlay$/, '');

    c.append(MG.card('Show now', 'Pick a screen and it fades in on the break screen in OBS. Off hides it again.',
      MG.fieldList([[SC, { key: 'enabled', icon: 'power', label: 'Break screens', hint: 'Off = the /screen browser source stays empty', type: 'toggle' }]]),
      S.enabled ? h('div', { class: 'scr-modes' },
        ...MODES.map(([id, label, ic]) => h('button', { class: `scr-mode ${cur.mode === id ? 'on' : ''}`, 'aria-pressed': String(cur.mode === id), onclick: () => go({ mode: id }) }, icon(ic), h('span', { text: label }))),
        h('button', { class: `scr-mode ${cur.mode ? '' : 'on'}`, 'aria-pressed': String(!cur.mode), onclick: () => go({ mode: '' }) }, icon('eyeoff'), h('span', { text: 'Off' }))) : null,
      S.enabled ? h('div', { class: 'scr-count' },
        h('b', { class: 'scr-left', id: 'scrLeft', text: left() || 'No countdown' }),
        h('label', { class: 'scr-min' }, h('input', { type: 'number', class: 'scr-n', min: 1, max: 180, value: S.minutes, 'aria-label': 'Minutes', onchange: e => MG.save(SC, 'minutes', Math.max(1, Math.min(180, Math.round(Number(e.target.value) || 5)))) }), ' min'),
        h('button', { class: 'btn primary sm', onclick: () => go({ minutes: MG.st.settings.screens.minutes }) }, icon('play'), cur.endsAt ? 'Restart' : 'Start countdown'),
        cur.endsAt ? h('button', { class: 'btn sm', onclick: () => go({ add: -1 }) }, '−1 min') : null,
        cur.endsAt ? h('button', { class: 'btn sm', onclick: () => go({ add: 1 }) }, '+1 min') : null,
        cur.endsAt ? h('button', { class: 'btn sm ghost', onclick: () => go({ stop: true }) }, 'Stop') : null) : null));

    c.append(MG.card('Add to OBS', 'One browser source that follows the buttons above, or one per scene that always shows the same screen. Size 1920 × 1080.',
      h('div', { class: 'urlbox' }, h('code', { text: `${base}/screen` }), h('button', { class: 'btn primary', onclick: () => MG.copy(`${base}/screen`) }, icon('copy'), 'Copy link')),
      h('div', { class: 'scr-links' }, ...MODES.map(([id, label]) => h('button', { class: 'btn sm ghost', title: `${base}/screen?mode=${id}`, onclick: () => MG.copy(`${base}/screen?mode=${id}`) }, icon('copy'), `Only ${label}`)))));

    for (const g of GROUPS) c.append(MG.card(g.title, g.sub, MG.fieldList(g.items)));

    clearInterval(timer);
    timer = setInterval(() => { const el = document.getElementById('scrLeft'); if (!el) return clearInterval(timer); el.textContent = left() || 'No countdown'; }, 500);
  }

  MG.on('screen', s => { s._got = performance.now(); if (MG.current() === 'screens') MG.render(); });
  MG.page({ id: 'screens', order: 52, group: 'live', label: 'Break screens', icon: 'clock', title: 'Break screens', subtitle: 'Starting soon, Be right back and Thanks for watching, with a countdown and the chat', preview: '/screen?preview=1', render });
})();
