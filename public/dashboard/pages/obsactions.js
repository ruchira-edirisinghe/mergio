/* OBS actions: gifts and other alerts switch scenes, show a source for a few seconds or play a media source in
   OBS, through OBS's own WebSocket server (OBS 28+). */
(() => {
  const { h, icon } = MG;
  let status = null; // { enabled, connected, error, recent }
  let lists = null;  // { scenes: [{ name, sources }], media }
  const KINDS = [['follow', 'Follow'], ['sub', 'Sub / member'], ['giftsub', 'Gift subs'], ['gift', 'Gift'], ['cheer', 'Bits / cheer'], ['superchat', 'Super Chat'], ['supersticker', 'Super Sticker'], ['member', 'New member'], ['raid', 'Raid'], ['redemption', 'Channel points'], ['powerup', 'Power-up'], ['milestone', 'Milestone']];
  const TIERS = [['common', 'Any size'], ['rare', 'Rare or bigger'], ['epic', 'Epic or bigger'], ['legendary', 'Legendary']];
  const PLATS = [['any', 'Any platform'], ['youtube', 'YouTube'], ['twitch', 'Twitch'], ['kick', 'Kick'], ['tiktok', 'TikTok'], ['facebook', 'Facebook']];

  async function load() {
    try { status = await MG.api('GET', '/api/obs/ws'); } catch (e) { MG.toast(e.message, true); }
    if (status?.connected) { try { lists = await MG.api('GET', '/api/obs/ws/lists'); } catch { lists = null; } }
    if (MG.current() === 'obsactions') MG.render();
  }
  const rules = () => MG.st.settings.obsActions.rules;
  const setRules = l => { MG.save('obsActions', 'rules', l); MG.render(); };
  const change = (i, patch) => setRules(rules().map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const when = t => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

  /** A dropdown of OBS's names when connected, a text box otherwise. */
  function pickName(id, value, names, label, onchange) {
    if (names?.length) {
      const opts = [...new Set([value, ...names].filter(Boolean))].map(n => [n, n]);
      return MG.dropdown({ id, value: value || '', label, options: value ? opts : [['', `Pick a ${label.toLowerCase()}`], ...opts], onchange });
    }
    return h('input', { class: 'input oa-name', value, placeholder: `${label} name in OBS`, 'aria-label': label, maxlength: 200, onchange: e => onchange(e.target.value.trim()) });
  }

  function ruleRow(r, i, all) {
    const scenes = lists?.scenes?.map(s => s.name);
    const sources = lists?.scenes?.find(s => s.name === r.scene)?.sources;
    const cond = r.when === 'tier' ? MG.dropdown({ id: `oa-t${i}`, value: r.tier, options: TIERS, label: 'Size', onchange: v => change(i, { tier: v }) })
      : r.when === 'kind' ? MG.dropdown({ id: `oa-k${i}`, value: r.kind, options: KINDS, label: 'Alert', onchange: v => change(i, { kind: v }) })
        : h('input', { class: 'input oa-name', value: r.gift, placeholder: 'Rose, Galaxy, Lion…', maxlength: 60, 'aria-label': 'Gift name has', onchange: e => change(i, { gift: e.target.value.trim() }) });
    const target = r.do === 'media'
      ? pickName(`oa-m${i}`, r.source, lists?.media, 'Media source', v => change(i, { source: v }))
      : [pickName(`oa-sc${i}`, r.scene, scenes, 'Scene', v => change(i, { scene: v })), r.do === 'show' ? pickName(`oa-so${i}`, r.source, sources, 'Source', v => change(i, { source: v })) : null];
    return h('li', { class: 'am-rule' },
      h('div', { class: 'am-line' },
        h('span', { class: 'am-n', text: String(i + 1) }),
        h('b', { class: 'oa-w', text: 'When' }),
        MG.dropdown({ id: `oa-w${i}`, value: r.when, label: 'When', options: [['tier', 'A gift is'], ['kind', 'The alert is'], ['gift', 'Gift name has']], onchange: v => change(i, { when: v }) }),
        cond,
        MG.dropdown({ id: `oa-p${i}`, value: r.platform, options: PLATS, label: 'Platform', onchange: v => change(i, { platform: v }) }),
        h('span', { class: 'am-move' },
          h('button', { class: 'btn sm', disabled: !status?.connected, title: status?.connected ? 'Run this action in OBS now' : 'Connect to OBS first', onclick: async () => { await MG.flush(); try { await MG.api('POST', '/api/obs/ws/test', { id: r.id }); MG.toast('Done in OBS'); } catch (e) { MG.toast(e.message, true); } } }, icon('play'), 'Test'),
          h('button', { class: 'icon-btn sm', disabled: i === 0, title: 'Move up', 'aria-label': `Move rule ${i + 1} up`, onclick: () => { const l = [...all]; [l[i - 1], l[i]] = [l[i], l[i - 1]]; setRules(l); } }, icon('updown')),
          h('button', { class: 'icon-btn sm', title: 'Delete this rule', 'aria-label': `Delete rule ${i + 1}`, onclick: () => setRules(all.filter((_, j) => j !== i)) }, icon('trash')))),
      h('div', { class: 'am-line' },
        h('b', { class: 'oa-w', text: 'Then' }),
        MG.dropdown({ id: `oa-d${i}`, value: r.do, label: 'Do', options: [['scene', 'Switch to scene'], ['show', 'Show a source'], ['media', 'Play a media source']], onchange: v => change(i, { do: v }) }),
        target,
        r.do === 'media' ? null : h('label', { class: 'oa-secs' }, r.do === 'scene' ? h('input', { type: 'checkbox', checked: r.back, onchange: e => change(i, { back: e.target.checked }) }) : null,
          r.do === 'scene' ? ' switch back after ' : ' for ',
          h('input', { type: 'number', class: 'input oa-n', min: 1, max: 120, value: r.seconds, 'aria-label': 'Seconds', onchange: e => change(i, { seconds: Number(e.target.value) }) }), ' s')));
  }

  function render(c) {
    const A = MG.st.settings.obsActions;
    if (!status) { load(); }
    const conn = !A.enabled ? h('span', { class: 'pill' }, 'Off') : status?.connected ? h('span', { class: 'pill live' }, h('span', { class: 'dot' }), 'Connected to OBS') : h('span', { class: 'pill waiting' }, h('span', { class: 'dot' }), 'Not connected');
    c.append(MG.card('Connect to OBS', 'Mergio uses OBS’s own WebSocket server. In OBS open Tools → WebSocket Server Settings, tick “Enable WebSocket server”, then click “Show Connect Info” and copy the password here.',
      h('div', { class: 'oa-top' }, conn, A.enabled ? h('button', { class: 'btn sm', onclick: async () => { await MG.flush(); status = await MG.api('POST', '/api/obs/ws/connect', {}); setTimeout(load, 1200); } }, icon('refresh'), 'Connect again') : null),
      A.enabled && status && !status.connected && status.error ? h('div', { class: 'banner warn' }, icon('info'), h('div', {}, h('b', { text: 'Can’t reach OBS' }), h('span', { text: status.error }))) : null,
      MG.fieldList([
        ['obsActions', { key: 'enabled', icon: 'monitor', label: 'Let alerts control OBS', hint: 'Switch scenes, show sources, play media', type: 'toggle' }],
        ['advanced', { key: 'obsPassword', icon: 'key', label: 'OBS WebSocket password', hint: 'Leave empty if OBS doesn’t ask for one', type: 'secret', when: s => s.obsActions.enabled }],
        ['obsActions', { key: 'port', icon: 'plug', label: 'Port', type: 'number', min: 1, max: 65535, when: s => s.obsActions.enabled }],
        ['obsActions', { key: 'host', icon: 'monitor', label: 'Computer', hint: '127.0.0.1 = this one. Another PC’s address for a two-PC setup', type: 'text', when: s => s.obsActions.enabled }],
      ])));

    const list = rules();
    c.append(MG.card('Rules', 'The first rule that fits an alert runs. Actions wait for each other, so two big gifts at once don’t fight over the scene.',
      list.length ? h('ol', { class: 'am-rules' }, ...list.map((r, i) => ruleRow(r, i, list))) : h('p', { class: 'hint', text: 'No rules yet. For example: when a gift is Legendary, switch to your “Celebration” scene for 8 seconds.' }),
      h('div', { class: 'btn-row' },
        h('button', { class: 'btn primary', disabled: list.length >= 30, onclick: () => setRules([...list, { id: Math.random().toString(36).slice(2, 10), when: 'tier', tier: 'legendary', gift: '', kind: 'raid', platform: 'any', do: 'scene', scene: '', source: '', seconds: 8, back: true }]) }, icon('plus'), 'Add a rule'),
        status?.connected ? h('button', { class: 'btn', onclick: () => { lists = null; load(); } }, icon('refresh'), 'Reload scenes') : null)));

    if (status?.recent?.length) {
      c.append(MG.card('Recent actions', null, h('ul', { class: 'ga-past' }, ...status.recent.map(x => h('li', {}, icon(x.ok ? 'check' : 'info'), h('b', { text: x.what }), h('span', { class: 'hint', text: ` · ${x.why} · ${when(x.at)}${x.ok ? '' : ` · ${x.error}`}` }))))));
    }
  }

  MG.on('obsws', s => { const was = status?.connected; status = s; if (MG.current() !== 'obsactions') return; if (s.connected && !was) load(); else MG.render(); });
  MG.page({ id: 'obsactions', order: 42, group: 'custom', label: 'OBS actions', icon: 'monitor', title: 'OBS actions', subtitle: 'Gifts and alerts that switch scenes and show sources in OBS', render });
})();
