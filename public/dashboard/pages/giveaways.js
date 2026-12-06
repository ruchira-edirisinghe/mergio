/* Giveaways: viewers join with !join on any platform; you draw a winner and the Stage overlay plays the reveal. */
(() => {
  const { h, icon } = MG;
  const KEY = 'mergio.giveawayDraft';
  let data = null; // { giveaway, entrants, winners, past }
  let draft = { prize: '', who: 'everyone' };
  try { draft = { ...draft, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch {}
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(draft)); } catch {} };
  let filter = '';

  async function load() {
    try { data = await MG.api('GET', '/api/giveaway'); } catch (e) { MG.toast(e.message, true); }
    if (MG.current() === 'giveaways') MG.render();
  }
  const act = async (path, body = {}) => { try { data = await MG.api('POST', path, body); if (MG.current() === 'giveaways') MG.render(); } catch (e) { MG.toast(e.message, true); } };
  const when = t => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  function people() {
    const list = data.entrants.filter(p => !filter || p.name.toLowerCase().includes(filter));
    return h('div', { class: 'ga-people', id: 'ga-people' },
      list.length ? list.slice(-300).reverse().map(p => h('span', { class: 'ga-p' }, MG.colorIcon(p.platform), p.name)) : h('p', { class: 'hint', text: data.entrants.length ? 'Nobody with that name.' : 'Nobody has joined yet.' }));
  }

  function runningCard(g) {
    const open = g.phase === 'open';
    const winner = g.winner;
    return MG.card(g.prize || 'Giveaway', open ? `Entries are open: viewers type ${g.command}${g.who === 'subs' ? ' (subscribers and members only)' : ''} on any platform.` : 'Entries are closed.',
      h('div', { class: 'ga-top' },
        h('div', { class: 'ga-count' }, h('b', { id: 'ga-n', text: g.count.toLocaleString() }), h('span', { text: g.count === 1 ? 'person joined' : 'people joined' })),
        winner ? h('div', { class: 'ga-winner' }, icon('crown'), h('span', {}, 'Winner: ', h('b', { text: winner.name })), MG.colorIcon(winner.platform)) : null),
      data.winners.length > 1 ? h('p', { class: 'hint', text: `Picked before: ${data.winners.slice(0, -1).map(w => w.name).join(', ')}` }) : null,
      h('div', { class: 'btn-row' },
        h('button', { class: 'btn primary', disabled: !g.count, onclick: () => act('/api/giveaway/draw') }, icon('sparkle'), winner ? 'Draw again' : 'Draw a winner'),
        open ? null : h('button', { class: 'btn', onclick: () => act('/api/giveaway/reopen') }, icon('play'), 'Open entries again'),
        h('button', { class: 'btn', onclick: () => act('/api/giveaway/hide') }, icon('eyeoff'), 'Hide from stream'),
        h('button', { class: 'btn', onclick: () => act('/api/giveaway/show') }, icon('eye'), 'Show on stream'),
        h('button', { class: 'btn ghost', onclick: async () => { if (winner || await MG.confirm({ title: 'Cancel this giveaway?', text: 'Everyone who joined is forgotten.', ok: 'Cancel it' })) act('/api/giveaway/clear'); } }, icon('check'), winner ? 'Finish' : 'Cancel')),
      h('div', { class: 'ga-list-h' }, h('h3', { text: 'Who joined' }), h('input', { class: 'input ga-search', type: 'search', placeholder: 'Find a name', value: filter, 'aria-label': 'Find a name', oninput: e => { filter = e.target.value.trim().toLowerCase(); document.getElementById('ga-people')?.replaceWith(people()); } })),
      people());
  }

  function newCard() {
    const G = MG.st.settings.giveaway;
    return MG.card('New giveaway', `Viewers type ${G.command} on any platform to enter. One entry each.`,
      h('label', { class: 'pl-label', for: 'ga-prize', text: 'Prize' }),
      h('input', { class: 'input', id: 'ga-prize', value: draft.prize, maxlength: 100, placeholder: 'Steam gift card', oninput: e => { draft.prize = e.target.value; keep(); } }),
      h('div', { class: 'pl-go' },
        MG.segmented({ id: 'ga-who', value: draft.who, label: 'Who can join', options: [['everyone', 'Everyone'], ['subs', 'Subs & members']], onchange: v => { draft.who = v; keep(); } }),
        h('button', { class: 'btn primary', onclick: () => act('/api/giveaway/start', { prize: draft.prize.trim(), who: draft.who }) }, icon('play'), 'Open entries')));
  }

  function render(c) {
    const G = MG.st.settings.giveaway;
    if (!G.enabled) {
      c.append(MG.card('Giveaways', null, h('div', { class: 'empty' }, icon('gift'), h('b', { text: 'Giveaways are off' }),
        h('span', { text: `Viewers on every platform join with ${G.command}. You draw a winner and your Stage overlay plays a roulette or gacha reveal.` }),
        h('button', { class: 'btn primary', onclick: () => MG.save('giveaway', 'enabled', true) }, 'Turn on giveaways'))));
    } else if (!data) { load(); c.append(MG.card('Giveaways', null, h('p', { class: 'hint', text: 'Loading…' }))); return; }
    else c.append(data.giveaway ? runningCard(data.giveaway) : newCard());

    if (G.enabled && data?.past?.length) {
      c.append(MG.card('Winners', 'Since Mergio started.', h('ul', { class: 'ga-past' }, ...data.past.map(p => h('li', {}, MG.colorIcon(p.winner.platform), h('b', { text: p.winner.name }), h('span', { class: 'hint', text: ` · ${p.prize || 'Giveaway'} · ${p.count} joined · ${when(p.at)}` }))))));
    }

    c.append(MG.card('Giveaway settings', 'Giveaways show on the Stage overlay. Add it to OBS from the Add to OBS page.', MG.fieldList([
      ['giveaway', { key: 'enabled', icon: 'gift', label: 'Giveaways', hint: 'Let viewers join from every chat', type: 'toggle' }],
      ['giveaway', { key: 'command', icon: 'terminal', label: 'Command', hint: 'Viewers type this to enter', type: 'text', placeholder: '!join' }],
      ['giveaway', { key: 'style', icon: 'sparkle', label: 'Reveal', type: 'select', options: [['roulette', 'Roulette'], ['gacha', 'Gacha capsule']] }],
      ['giveaway', { key: 'position', icon: 'layout', label: 'Place on the Stage overlay', type: 'select', options: [['top', 'Top'], ['center', 'Middle'], ['bottom', 'Bottom']] }],
      ['giveaway', { key: 'size', icon: 'size', label: 'Size', type: 'range', min: 0.6, max: 2, step: 0.1, unit: '×' }],
      ['giveaway', { key: 'accent', icon: 'palette', label: 'Colour', type: 'color' }],
    ])));
  }

  MG.on('giveaway', d => {
    const same = data?.giveaway && d.giveaway && data.giveaway.id === d.giveaway.id && data.giveaway.phase === d.giveaway.phase && data.giveaway.drawAt === d.giveaway.drawAt && !!data.giveaway.count === !!d.giveaway.count; // the first entry turns the Draw button on
    data = d;
    if (MG.current() !== 'giveaways') return;
    if (same && document.getElementById('ga-n')) { document.getElementById('ga-n').textContent = d.giveaway.count.toLocaleString(); document.getElementById('ga-people')?.replaceWith(people()); return; }
    MG.render();
  });
  MG.page({ id: 'giveaways', order: 57, group: 'live', label: 'Giveaways', icon: 'gift', title: 'Giveaways', subtitle: 'Viewers join with one word, a winner is drawn on stream', render });
})();
