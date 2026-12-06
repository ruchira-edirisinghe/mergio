/* Polls: one question for every chat at once. Viewers vote by typing a number; the bars show on the Stage overlay. */
(() => {
  const { h, icon } = MG;
  const KEY = 'mergio.pollDraft';
  let data = null; // { poll, past }
  let draft = { question: '', options: ['', ''], duration: 60 };
  try { const d = JSON.parse(localStorage.getItem(KEY) || 'null'); if (d && Array.isArray(d.options)) draft = { ...draft, ...d }; } catch {}
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(draft)); } catch {} };

  async function load() {
    try { data = await MG.api('GET', '/api/poll'); } catch (e) { MG.toast(e.message, true); }
    if (MG.current() === 'polls') MG.render();
  }
  const act = async (path, body = {}) => { try { data = await MG.api('POST', path, body); if (MG.current() === 'polls') MG.render(); } catch (e) { MG.toast(e.message, true); } };

  function bars(p) {
    const tot = p.total || 0;
    return h('div', { class: 'pl-bars' }, ...p.options.map((o, i) => {
      const pct = tot ? Math.round(o.votes / tot * 100) : 0;
      const by = Object.entries(o.by || {}).filter(([, n]) => n > 0).map(([pl, n]) => h('span', { class: 'pl-by', title: MG.pname(pl) }, MG.colorIcon(pl), String(n)));
      return h('div', { class: `pl-row ${p.ended && p.winners.includes(i) ? 'win' : ''}` },
        h('div', { class: 'pl-fill', style: `width:${pct}%` }),
        h('span', { class: 'pl-n', text: String(i + 1) }), h('span', { class: 'pl-t', text: o.text }), h('span', { class: 'pl-bys' }, ...by), h('b', { text: `${pct}% · ${o.votes}` }));
    }));
  }

  function liveCard(p) {
    const left = () => { const s = Math.max(0, Math.ceil((p.endsAt - Date.now()) / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} left`; };
    const timer = h('span', { class: 'pill live' }, h('span', { class: 'dot' }), p.ended ? 'Ended' : p.endsAt ? left() : 'Open');
    if (!p.ended && p.endsAt) { const t = setInterval(() => { if (!timer.isConnected) return clearInterval(t); timer.lastChild.textContent = left(); }, 1000); }
    if (p.ended) timer.className = 'pill';
    return MG.card(p.question || 'Poll', `${p.total.toLocaleString()} vote${p.total === 1 ? '' : 's'} from every chat. Viewers type the number of their answer (or !vote 2).`,
      h('div', { class: 'rc-top' }, timer),
      bars(p),
      h('div', { class: 'btn-row' },
        p.ended ? null : h('button', { class: 'btn primary', onclick: () => act('/api/poll/end') }, icon('check'), 'End poll now'),
        p.hidden ? h('button', { class: 'btn', onclick: () => act('/api/poll/show') }, icon('eye'), 'Show on stream')
          : h('button', { class: 'btn', onclick: () => act('/api/poll/hide') }, icon('eyeoff'), 'Hide from stream'),
        h('button', { class: 'btn ghost', onclick: () => act('/api/poll/clear') }, icon('trash'), p.ended ? 'Close' : 'Cancel poll')));
  }

  function newCard() {
    const opts = h('div', { class: 'pl-opts' });
    const fillOpts = () => {
      opts.replaceChildren(...draft.options.map((v, i) => h('div', { class: 'pl-opt' },
        h('span', { class: 'pl-n', text: String(i + 1) }),
        h('input', { class: 'input', value: v, maxlength: 80, placeholder: `Answer ${i + 1}`, 'aria-label': `Answer ${i + 1}`, oninput: e => { draft.options[i] = e.target.value; keep(); } }),
        draft.options.length > 2 ? h('button', { class: 'icon-btn sm', title: 'Remove this answer', 'aria-label': `Remove answer ${i + 1}`, onclick: () => { draft.options.splice(i, 1); keep(); fillOpts(); } }, icon('trash')) : null)),
      draft.options.length < 6 ? h('button', { class: 'btn sm ghost', onclick: () => { draft.options.push(''); keep(); fillOpts(); } }, icon('plus'), 'Add an answer') : '');
    };
    fillOpts();
    const go = () => {
      const options = draft.options.map(s => s.trim()).filter(Boolean);
      if (options.length < 2) return MG.toast('Write at least two answers.', true);
      act('/api/poll/start', { question: draft.question.trim(), options, duration: draft.duration });
    };
    return MG.card('New poll', 'Up to six answers. Viewers on every platform vote by typing 1, 2, 3…',
      h('label', { class: 'pl-label', for: 'pl-q', text: 'Question' }),
      h('input', { class: 'input', id: 'pl-q', value: draft.question, maxlength: 140, placeholder: 'Which game next stream?', oninput: e => { draft.question = e.target.value; keep(); } }),
      h('label', { class: 'pl-label', text: 'Answers' }), opts,
      h('div', { class: 'pl-go' },
        MG.segmented({ id: 'pl-d', value: draft.duration, label: 'How long', options: [[30, '30 s'], [60, '1 min'], [120, '2 min'], [300, '5 min'], [0, 'Until I end it']], onchange: v => { draft.duration = Number(v); keep(); } }),
        h('button', { class: 'btn primary', onclick: go }, icon('play'), 'Start poll')));
  }

  function render(c) {
    const P = MG.st.settings.polls;
    if (!P.enabled) {
      c.append(MG.card('Polls', null, h('div', { class: 'empty' }, icon('bar'), h('b', { text: 'Polls are off' }),
        h('span', { text: 'Ask one question on every platform at once. Viewers vote by typing a number, and the bars show live on your Stage overlay.' }),
        h('button', { class: 'btn primary', onclick: () => MG.save('polls', 'enabled', true) }, 'Turn on polls'))));
    } else if (!data) { load(); c.append(MG.card('Polls', null, h('p', { class: 'hint', text: 'Loading…' }))); return; }
    else c.append(data.poll ? liveCard(data.poll) : newCard());

    if (P.enabled && data?.past?.length) {
      c.append(MG.card('Past polls', 'Since Mergio started.', ...data.past.map(p => h('details', { class: 'fold pl-past' },
        h('summary', {}, h('b', { text: p.question || 'Poll' }), h('span', { class: 'hint', text: ` · ${p.total} votes · ${p.winners.map(i => p.options[i].text).join(' & ') || 'no votes'}` })),
        bars(p)))));
    }

    c.append(MG.card('Poll settings', `Polls show on the Stage overlay (${MG.st.stageUrl || '/stage'}). Add it to OBS from the Add to OBS page.`, MG.fieldList([
      ['polls', { key: 'enabled', icon: 'bar', label: 'Polls', hint: 'Count votes from every chat', type: 'toggle' }],
      ['polls', { key: 'showFor', icon: 'timer', label: 'Results stay on screen for', hint: '0 = until you hide them', type: 'range', min: 0, max: 120, step: 5, unit: 's' }],
      ['polls', { key: 'hideVotes', icon: 'eyeoff', label: 'Hide votes from the chat overlay', hint: 'While a poll is open, “1”, “2”… don’t fill your chat', type: 'toggle' }],
      ['polls', { key: 'showCounts', icon: 'hash', label: 'Show vote numbers', hint: 'Next to the percentages', type: 'toggle' }],
      ['polls', { key: 'position', icon: 'layout', label: 'Place on the Stage overlay', type: 'select', options: [['top', 'Top'], ['center', 'Middle'], ['bottom', 'Bottom']] }],
      ['polls', { key: 'size', icon: 'size', label: 'Size', type: 'range', min: 0.6, max: 2, step: 0.1, unit: '×' }],
      ['polls', { key: 'accent', icon: 'palette', label: 'Colour', type: 'color' }],
    ])));
  }

  MG.on('poll', d => {
    const had = data?.poll?.id, same = d.poll && had === d.poll.id && !!data.poll.ended === !!d.poll.ended;
    data = d;
    if (MG.current() !== 'polls') return;
    const box = document.querySelector('.pl-bars');
    if (same && box) { const sub = box.closest('.card')?.querySelector('.sub'); box.replaceWith(bars(d.poll)); if (sub) sub.textContent = sub.textContent.replace(/^[\d,]+ votes?/, `${d.poll.total.toLocaleString()} vote${d.poll.total === 1 ? '' : 's'}`); return; }
    MG.render();
  });
  MG.page({ id: 'polls', order: 56, group: 'live', label: 'Polls', icon: 'bar', title: 'Polls', subtitle: 'One poll for every chat, live bars on stream', render });
})();
