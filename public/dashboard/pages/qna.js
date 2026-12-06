/* Q&A: questions from every chat in one queue. One click puts a question big on the Stage overlay. */
(() => {
  const { h, icon } = MG;
  let data = null; // { queue, shown }

  async function load() {
    try { data = await MG.api('GET', '/api/qna'); } catch (e) { MG.toast(e.message, true); }
    if (MG.current() === 'qna') MG.render();
  }
  const act = async (path, body = {}) => { try { data = await MG.api('POST', path, body); if (MG.current() === 'qna') MG.render(); } catch (e) { MG.toast(e.message, true); } };
  const ago = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : `${Math.floor(m / 60)} h ago`; };

  function row(q) {
    const on = data.shown === q.id;
    return h('li', { class: `qa-row ${on ? 'on' : ''} ${q.shown ? 'was' : ''}`, style: `--pc: var(--${q.platform})` },
      MG.colorIcon(q.platform),
      h('div', { class: 'qa-b' }, h('div', { class: 'qa-h' }, h('b', { text: q.user.name }), h('time', { text: ago(q.time) }), on ? h('span', { class: 'pill live' }, h('span', { class: 'dot' }), 'On screen') : q.shown ? h('span', { class: 'hid-tag', text: 'Shown' }) : null),
        h('p', { text: q.text })),
      h('div', { class: 'qa-act' },
        on ? h('button', { class: 'btn sm', onclick: () => act('/api/qna/hide') }, icon('eyeoff'), 'Hide')
          : h('button', { class: 'btn sm primary', onclick: () => act('/api/qna/show', { id: q.id }) }, icon('eye'), 'Show'),
        h('button', { class: 'icon-btn sm', title: 'Done: take it off the list', 'aria-label': `Done with the question from ${q.user.name}`, onclick: () => act('/api/qna/done', { id: q.id }) }, icon('check'))));
  }

  function render(c) {
    const Q = MG.st.settings.qna;
    if (!data) { load(); c.append(MG.card('Questions', null, h('p', { class: 'hint', text: 'Loading…' }))); return; }
    const url = MG.st.stageUrl || `${location.origin}/stage`;
    const so = MG.overlays.stage || {};

    if (!Q.enabled) {
      c.append(MG.card('Q&A', null, h('div', { class: 'empty' }, icon('help'), h('b', { text: 'Q&A is off' }),
        h('span', { text: `Viewers ask with ${Q.command || '!q'} on any platform, and you pick which question shows big on stream.` }),
        h('button', { class: 'btn primary', onclick: () => MG.save('qna', 'enabled', true) }, 'Turn on Q&A'))));
    } else {
      const shown = data.queue.find(q => q.id === data.shown);
      const waiting = data.queue.filter(q => !q.shown).length;
      c.append(MG.card(`Questions${data.queue.length ? ` (${waiting} waiting)` : ''}`, `Viewers ask with “${Q.command} …”${Q.questionMarks ? ' or any message ending with “?”' : ''}. Newest at the bottom.`,
        shown ? h('div', { class: 'qa-now' }, icon('monitor'), h('span', {}, 'On screen: ', h('b', { text: shown.user.name }), ` · ${shown.text}`), h('button', { class: 'btn sm', onclick: () => act('/api/qna/hide') }, 'Hide')) : null,
        data.queue.length ? h('ul', { class: 'qa-list' }, ...data.queue.map(row))
          : h('div', { class: 'empty' }, icon('chat'), h('b', { text: 'No questions yet' }), h('span', { text: `Ask your chat to type ${Q.command} and their question. You can also add any message from the Live chat page.` })),
        data.queue.length ? h('div', { class: 'btn-row' }, h('button', { class: 'btn ghost', onclick: async () => { if (await MG.confirm({ title: 'Clear all questions?', ok: 'Clear' })) act('/api/qna/clear'); } }, icon('trash'), 'Clear all')) : null));
    }

    c.append(MG.card('Stage overlay', 'Questions show on the Stage overlay. Add it once to OBS as a Browser source; polls and giveaways will use it too.',
      h('div', { class: 'urlbox' }, h('code', { text: url }), h('button', { class: 'btn primary', onclick: () => MG.copy(url) }, icon('copy'), 'Copy link')),
      h('div', { class: 'ov-meta' }, h('span', {}, 'Name it ', h('i', { text: 'Mergio Stage' })), h('span', {}, 'Size ', h('kbd', { text: '1920' }), ' × ', h('kbd', { text: '1080' })),
        so.obs ? h('span', { class: 'pill live' }, h('span', { class: 'dot' }), 'In OBS') : so.count ? h('span', { class: 'pill waiting' }, h('span', { class: 'dot' }), 'Open, not in OBS') : h('span', { class: 'pill' }, 'Not added yet')),
      h('iframe', { class: 'qa-frame', src: '/stage?preview=1&bg=1', title: 'Stage overlay preview' })));

    c.append(MG.card('Q&A settings', null, MG.fieldList([
      ['qna', { key: 'enabled', icon: 'help', label: 'Collect questions', hint: 'From every chat', type: 'toggle' }],
      ['qna', { key: 'command', icon: 'terminal', label: 'Command', hint: 'Viewers type this, then their question', type: 'text', placeholder: '!q', when: s => s.qna.enabled }],
      ['qna', { key: 'questionMarks', icon: 'chat', label: 'Also messages that end with “?”', hint: 'Without the command', type: 'toggle', when: s => s.qna.enabled }],
      ['qna', { key: 'showFor', icon: 'timer', label: 'A question stays on screen for', hint: '0 = until you hide it', type: 'range', min: 0, max: 120, step: 5, unit: 's' }],
      ['qna', { key: 'position', icon: 'layout', label: 'Place on the Stage overlay', type: 'select', options: [['top', 'Top'], ['center', 'Middle'], ['bottom', 'Bottom']] }],
      ['qna', { key: 'size', icon: 'size', label: 'Size', type: 'range', min: 0.6, max: 2, step: 0.1, unit: '×' }],
      ['qna', { key: 'accent', icon: 'palette', label: 'Colour', type: 'color' }],
    ])));
  }

  MG.on('qna', d => { data = d; if (MG.current() === 'qna') MG.render(); });
  MG.on('overlays', () => { if (MG.current() === 'qna') MG.render(); });
  MG.page({ id: 'qna', order: 55, group: 'live', label: 'Q&A', icon: 'help', title: 'Q&A', subtitle: 'Questions from every chat, one click to show them on stream', render });
})();
