/* Sounds & GIFs: your own sound and picture for chosen alerts (a tier, a kind of alert, or a gift by name).
   Files are uploaded to Mergio's data folder; the first rule that fits an alert wins. */
(() => {
  const { h, icon } = MG;
  let files = null; // [{ id, type, kind, name, size }]
  const KINDS = [['follow', 'Follow'], ['sub', 'Sub / member'], ['giftsub', 'Gift subs'], ['gift', 'Gift'], ['cheer', 'Bits / cheer'], ['superchat', 'Super Chat'], ['supersticker', 'Super Sticker'], ['member', 'New member'], ['raid', 'Raid'], ['redemption', 'Channel points'], ['powerup', 'Power-up'], ['share', 'Share'], ['milestone', 'Milestone']];
  const TIERS = [['common', 'Common'], ['rare', 'Rare'], ['epic', 'Epic'], ['legendary', 'Legendary']];
  const PLATS = [['any', 'Any platform'], ['youtube', 'YouTube'], ['twitch', 'Twitch'], ['kick', 'Kick'], ['tiktok', 'TikTok'], ['facebook', 'Facebook']];
  const size = n => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

  async function load() {
    try { files = (await MG.api('GET', '/api/media')).media; } catch (e) { MG.toast(e.message, true); files = []; }
    if (MG.current() === 'alertmedia') MG.render();
  }
  const rules = () => MG.st.settings.alertMedia.rules;
  const setRules = list => { MG.save('alertMedia', 'rules', list); MG.render(); };
  const change = (i, patch) => setRules(rules().map((r, j) => (j === i ? { ...r, ...patch } : r)));

  async function upload(list) {
    for (const f of list) {
      try {
        const r = await fetch(`/api/media?name=${encodeURIComponent(f.name)}`, { method: 'POST', headers: { 'Content-Type': f.type || 'application/octet-stream' }, body: f });
        const j = await r.json();
        if (!r.ok) throw new Error(j.error || `Could not upload ${f.name}`);
        files = j.media;
        MG.toast(`Added ${j.item.name}`);
      } catch (e) { MG.toast(`${f.name}: ${e.message}`, true); }
    }
    MG.render();
  }
  async function remove(it) {
    if (rules().some(r => r.sound === it.id || r.image === it.id) && !await MG.confirm({ title: `Delete ${it.name}?`, text: 'A rule uses it. That rule will play the built-in sound (or show no picture) instead.', ok: 'Delete' })) return;
    try { files = (await MG.api('DELETE', '/api/media', { id: it.id })).media; setRules(rules().map(r => ({ ...r, sound: r.sound === it.id ? '' : r.sound, image: r.image === it.id ? '' : r.image }))); } catch (e) { MG.toast(e.message, true); }
  }
  let playing = null;
  function preview(it) {
    if (it.kind === 'sound') {
      return h('button', { class: 'icon-btn sm', title: 'Play', 'aria-label': `Play ${it.name}`, onclick: () => { try { playing?.pause(); } catch {} playing = new Audio(`/media/${it.id}`); playing.play().catch(() => {}); } }, icon('play'));
    }
    return it.type === 'video/webm' ? h('video', { class: 'am-thumb', src: `/media/${it.id}`, muted: true, autoplay: true, loop: true, playsinline: true }) : h('img', { class: 'am-thumb', src: `/media/${it.id}`, alt: '' });
  }

  function filesCard() {
    const input = h('input', { type: 'file', multiple: true, hidden: true, accept: 'audio/mpeg,audio/wav,audio/ogg,image/gif,image/png,image/webp,image/jpeg,video/webm', onchange: e => { upload([...e.target.files]); e.target.value = ''; } });
    const drop = h('div', { class: 'am-drop', ondragover: e => { e.preventDefault(); drop.classList.add('over'); }, ondragleave: () => drop.classList.remove('over'), ondrop: e => { e.preventDefault(); drop.classList.remove('over'); upload([...e.dataTransfer.files]); } },
      icon('upload'), h('div', {}, h('b', { text: 'Drop sounds and pictures here' }), h('span', { text: 'MP3, WAV or OGG sounds; GIF, PNG, WebP, JPG or WebM pictures. 8 MB each.' })),
      h('button', { class: 'btn', onclick: () => input.click() }, 'Choose files'), input);
    return MG.card('Your files', 'Kept in Mergio’s data folder on this computer.', drop,
      files.length ? h('ul', { class: 'am-files' }, ...files.map(it => h('li', {}, h('span', { class: 'am-ic' }, icon(it.kind === 'sound' ? 'volume' : 'image')), h('b', { text: it.name }), h('span', { class: 'hint', text: size(it.size) }), preview(it),
        h('button', { class: 'icon-btn sm', title: 'Delete', 'aria-label': `Delete ${it.name}`, onclick: () => remove(it) }, icon('trash'))))) : null);
  }

  function ruleRow(r, i, all) {
    const sounds = [['', 'Built-in sound'], ...files.filter(f => f.kind === 'sound').map(f => [f.id, f.name])];
    const pics = [['', 'No picture'], ...files.filter(f => f.kind === 'image').map(f => [f.id, f.name])];
    const value = r.when === 'tier' ? MG.dropdown({ id: `am-t${i}`, value: r.tier, options: TIERS, label: 'Tier', onchange: v => change(i, { tier: v }) })
      : r.when === 'kind' ? MG.dropdown({ id: `am-k${i}`, value: r.kind, options: KINDS, label: 'Alert', onchange: v => change(i, { kind: v }) })
        : h('input', { class: 'input am-gift', value: r.gift, placeholder: 'Rose, Galaxy, Lion…', maxlength: 60, 'aria-label': 'Gift name has', onchange: e => change(i, { gift: e.target.value.trim() }) });
    return h('li', { class: 'am-rule' },
      h('div', { class: 'am-line' },
        h('span', { class: 'am-n', text: String(i + 1) }),
        MG.dropdown({ id: `am-w${i}`, value: r.when, label: 'When', options: [['tier', 'Tier is'], ['kind', 'Alert is'], ['gift', 'Gift name has']], onchange: v => change(i, { when: v }) }),
        value,
        MG.dropdown({ id: `am-p${i}`, value: r.platform, options: PLATS, label: 'Platform', onchange: v => change(i, { platform: v }) }),
        h('span', { class: 'am-move' },
          h('button', { class: 'icon-btn sm', disabled: i === 0, title: 'Move up', 'aria-label': `Move rule ${i + 1} up`, onclick: () => { const l = [...all]; [l[i - 1], l[i]] = [l[i], l[i - 1]]; setRules(l); } }, icon('updown')),
          h('button', { class: 'icon-btn sm', title: 'Delete this rule', 'aria-label': `Delete rule ${i + 1}`, onclick: () => setRules(all.filter((_, j) => j !== i)) }, icon('trash')))),
      h('div', { class: 'am-line' },
        icon('volume'), MG.dropdown({ id: `am-s${i}`, value: r.sound, options: sounds, label: 'Sound', onchange: v => change(i, { sound: v }) }),
        h('input', { type: 'range', class: 'am-vol', min: 0, max: 1, step: 0.05, value: r.volume, 'aria-label': 'Sound volume', title: 'Volume', onchange: e => change(i, { volume: Number(e.target.value) }) }),
        icon('image'), MG.dropdown({ id: `am-i${i}`, value: r.image, options: pics, label: 'Picture', onchange: v => change(i, { image: v, video: files.find(f => f.id === v)?.type === 'video/webm' }) }),
        h('input', { type: 'range', class: 'am-vol', min: 0.3, max: 3, step: 0.1, value: r.size, 'aria-label': 'Picture size', title: 'Picture size', onchange: e => change(i, { size: Number(e.target.value) }) })));
  }

  function render(c) {
    const A = MG.st.settings.alertMedia;
    c.append(MG.card(null, null, MG.fieldList([['alertMedia', { key: 'enabled', icon: 'volume', label: 'Use my own sounds and pictures', hint: 'For the alerts that fit a rule below. Others keep the built-in sound.', type: 'toggle' }]])));
    if (!files) { load(); c.append(MG.card('Your files', null, h('p', { class: 'hint', text: 'Loading…' }))); return; }
    c.append(filesCard());
    const list = rules();
    c.append(MG.card('Rules', 'The first rule that fits an alert gives its sound (instead of the built-in one) and its picture (above the alert). Tiers come from the alert size: Rare, Epic and Legendary are the bigger gifts.',
      list.length ? h('ol', { class: 'am-rules' }, ...list.map((r, i) => ruleRow(r, i, list))) : h('p', { class: 'hint', text: 'No rules yet. Add one, then pick a file for it.' }),
      h('div', { class: 'btn-row' },
        h('button', { class: 'btn primary', disabled: list.length >= 30, onclick: () => setRules([...list, { id: Math.random().toString(36).slice(2, 10), when: 'tier', tier: 'legendary', gift: '', kind: 'sub', platform: 'any', sound: '', image: '', volume: 0.8, size: 1 }]) }, icon('plus'), 'Add a rule'),
        h('button', { class: 'btn', onclick: () => MG.api('POST', '/api/test', { kind: 'burst' }).then(() => MG.toast('Sent test alerts')).catch(e => MG.toast(e.message, true)) }, icon('bell'), 'Send test alerts')),
      A.enabled ? null : h('p', { class: 'hint', text: 'Turn on “Use my own sounds and pictures” above for the rules to work.' })));
  }

  MG.page({ id: 'alertmedia', order: 41, group: 'custom', label: 'Sounds & GIFs', icon: 'volume', title: 'Sounds & GIFs', subtitle: 'Your own sound and picture for big gifts, subs or a gift by name', preview: '/alerts?preview=1', render });
})();
