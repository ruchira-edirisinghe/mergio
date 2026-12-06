/* Community: first-time and regulars tags, the viewer card (click any name on the Live chat page), looking
 * someone up, and the history Mergio keeps on this computer. */
(() => {
  const { h, icon } = MG;
  const ago = t => {
    const d = Math.round((Date.now() - t) / 86400000);
    return d < 1 ? 'today' : d === 1 ? 'yesterday' : d < 60 ? `${d} days ago` : new Date(t).toLocaleDateString([], { dateStyle: 'medium' });
  };
  const keyFor = m => m.user.id || m.user.login || m.user.name;

  /** Everything Mergio knows about one viewer, in a dialog. m: a chat message (or { platform, user }). */
  MG.viewerCard = async m => {
    const body = h('div', { class: 'vc-body' }, h('p', { class: 'hint', text: 'Looking…' }));
    const close = h('button', { class: 'btn ghost', text: 'Close' });
    const avatar = h('img', { class: 'vc-av', alt: '', referrerpolicy: 'no-referrer', src: /^(https:\/\/|\/avatar\/)/.test(m.user.avatar || '') ? m.user.avatar : `/avatar/default/${encodeURIComponent(m.user.name || '?')}` });
    const dlg = h('dialog', { class: 'ask vc', 'aria-labelledby': 'vc-t' },
      h('div', { class: 'vc-head' }, avatar, h('div', {}, h('h2', { id: 'vc-t', text: m.user.name }), h('span', { class: 'vc-plat' }, MG.colorIcon(m.platform), MG.pname(m.platform)))),
      body, h('div', { class: 'ask-btns' }, close));
    close.onclick = () => dlg.close();
    dlg.addEventListener('close', () => dlg.remove());
    document.body.append(dlg); dlg.showModal();

    // this stream's messages from the Live chat list, newest first
    const same = MG.feed.filter(x => x.platform === m.platform && keyFor(x) === keyFor(m) && x.type === 'chat').slice(-30).reverse();
    let v = null;
    try { v = await MG.api('GET', `/api/history/viewer?platform=${encodeURIComponent(m.platform)}&id=${encodeURIComponent(String(keyFor(m)).toLowerCase())}`); } catch { /* not seen yet */ }
    const stat = (ic, n, label) => h('div', { class: 'vc-stat' }, icon(ic), h('b', { text: String(n) }), h('span', { text: label }));
    body.replaceChildren(...[
      v ? h('div', { class: 'vc-stats' },
        stat('clock', ago(v.firstSeen), 'first seen'),
        stat('live', v.streams, v.streams === 1 ? 'stream' : 'streams'),
        stat('chat', v.messages.toLocaleString(), 'messages in all'),
        stat('gift', v.gifts ? v.gifts.toLocaleString() : 0, 'gifts (value)'),
        v.followedAt ? stat('follow', ago(v.followedAt), 'followed') : null) :
        h('p', { class: 'hint', text: MG.st.settings.history.enabled ? 'Mergio hasn’t kept anything about this person yet.' : 'Stream history is off (Community page).' }),
      v && v.platforms.length > 1 ? h('p', { class: 'vc-also' }, 'Also seen as ', h('b', { text: v.name }), ' on ', ...v.platforms.filter(p => p !== m.platform).map(p => h('span', { class: 'vc-plat' }, MG.colorIcon(p), MG.pname(p)))) : null,
      h('h3', { text: same.length ? `This stream (${same.length}${same.length === 30 ? '+' : ''})` : 'Nothing said this stream' }),
      same.length ? h('div', { class: 'vc-msgs' }, ...same.map(x => h('div', { class: 'vc-msg' },
        h('span', { class: 'vc-time', text: new Date(x.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) }),
        h('span', { text: (x.parts || []).map(p => p.text ?? p.name ?? '').join('') })))) : null].filter(Boolean));
  };

  async function lookUp(form) {
    const name = form.querySelector('input').value.trim();
    if (!name) return;
    const platform = form.dataset.platform;
    MG.viewerCard({ platform, user: { name, id: name.replace(/^@/, '') } });
  }

  function render(c) {
    const H = MG.st.settings.history;
    c.append(MG.card('Regulars & first-timers', 'Mergio remembers who chatted on your streams (only on this computer), so the chat overlay can welcome new people and celebrate regulars.',
      MG.fieldList([
        ['history', { key: 'enabled', icon: 'folder', label: 'Keep stream history', hint: 'Who chatted, gifted and followed. Needed for everything on this page', type: 'toggle' }],
        { sub: 'Tags on the chat overlay' },
        ['history', { key: 'firstBadge', icon: 'sparkle', label: 'FIRST TIME tag', hint: 'On someone’s first message ever', type: 'toggle', when: s => s.history.enabled,
          help: 'Starts after Mergio has seen one whole stream, or everyone would be new on the first one.' }],
        ['history', { key: 'regularBadge', icon: 'star', label: 'Regulars tag', hint: 'Like “10th stream”, on their first message of a stream', type: 'toggle', when: s => s.history.enabled }],
        ['history', { key: 'regularFrom', icon: 'hash', label: 'Regular from', hint: 'The stream number the tag starts at', type: 'range', min: 2, max: 30, when: s => s.history.enabled && s.history.regularBadge }],
      ])));

    let plat = MG.st.sources[0]?.platform || 'twitch';
    const form = h('form', { class: 'vc-look', 'data-platform': plat, onsubmit: e => { e.preventDefault(); lookUp(form); } },
      MG.dropdown({ id: 'vc-p', value: plat, label: 'Platform', options: MG.PLATFORMS.map(p => [p.id, p.name]), onchange: x => { plat = x; form.dataset.platform = x; } }),
      h('input', { type: 'text', placeholder: 'Their name', 'aria-label': 'Name', maxlength: 80 }),
      h('button', { class: 'btn primary', type: 'submit' }, icon('search'), 'Look up'));
    c.append(MG.card('Viewer card', 'Click any name on the Live chat page to see what they said this stream, when you first saw them, how many of your streams they came to, their gifts and which platforms they use. Or look someone up:', form));

    c.append(MG.card('Your data', 'Stream history stays in the history folder inside Mergio’s data folder. Nothing leaves this computer.',
      h('div', { class: 'btn-row' },
        h('button', { class: 'btn', onclick: () => MG.api('POST', '/api/open-data', {}) }, icon('folder'), 'Open the data folder'),
        h('button', { class: 'btn danger', onclick: async () => {
          if (!await MG.confirm({ title: 'Forget all stream history?', text: 'Every viewer, regular and past stream Mergio kept is deleted. This can’t be undone.', ok: 'Forget everything', danger: true })) return;
          try { await MG.api('POST', '/api/history/forget', {}); MG.toast('Stream history deleted'); } catch (e) { MG.toast(e.message, true); }
        } }, icon('trash'), 'Forget everything'))));
    if (!H.enabled) c.querySelector('.vc-look')?.classList.add('dim');
  }

  MG.page({ id: 'community', order: 53, group: 'live', label: 'Community', icon: 'user', title: 'Community',
    subtitle: 'Regulars, first-timers and what each viewer did', render });
})();
