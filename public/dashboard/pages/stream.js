/* Stream info: one form for the title, game, tags, description and thumbnail, sent to every platform you're
 * signed in to. Presets per game or show, and "apply when I go live". YouTube has no game field: the game goes
 * into its title, tags or description instead, and a button opens YouTube Studio for the game card. */
(() => {
  const { h, icon } = MG;
  const PLATS = [['twitch', 'Twitch'], ['youtube', 'YouTube'], ['kick', 'Kick'], ['facebook', 'Facebook']];
  const PRIVACY = [['public', 'Public'], ['unlisted', 'Unlisted'], ['private', 'Private']];
  const LATENCY = [['normal', 'Normal', 'Best picture for viewers. About 15–30 s behind you.'], ['low', 'Low', 'About 5–10 s behind. No 4K.'], ['ultraLow', 'Ultra-low', 'About 2–5 s, best for talking with chat. No captions, no 1440p or 4K.']];
  const GAME_IN = [['tags', 'As a tag'], ['title', 'In the title'], ['both', 'Title and tag'], ['description', 'In the description'], ['none', 'Nowhere']];
  const KIDS = [['keep', 'Leave as it is'], [false, 'No, not made for kids'], [true, 'Yes, made for kids']];
  const LANGS = [['', 'Leave as it is'], ['en', 'English'], ['si', 'Sinhala'], ['ta', 'Tamil'], ['hi', 'Hindi'], ['es', 'Spanish'], ['pt', 'Portuguese'], ['fr', 'French'], ['de', 'German'], ['ar', 'Arabic'], ['ja', 'Japanese'], ['ko', 'Korean'], ['zh', 'Chinese'], ['ru', 'Russian'], ['other', 'Other']];

  let v = null;        // GET /api/stream
  let info = null;     // the form (saved as you type)
  let results = null;  // the last Apply
  let saveT = null;

  async function load() {
    try { v = await MG.api('GET', '/api/stream'); info = structuredClone(v.info); } catch (e) { MG.toast(e.message, true); }
    if (MG.current() === 'stream') MG.render();
  }
  const signedIn = p => !!v?.accounts?.[p]?.connected;
  const anySigned = () => PLATS.some(([p]) => signedIn(p));

  /** Saves the form a moment after you stop typing. */
  function save(redraw) {
    clearTimeout(saveT);
    saveT = setTimeout(async () => {
      try { v = await MG.api('PUT', '/api/stream/info', { info }); } catch (e) { MG.toast(e.message, true); }
      if (redraw) MG.render();
    }, 300);
  }
  const set = (fn, redraw = false) => { fn(info); counters(); save(redraw); };
  async function flush() { if (saveT) { clearTimeout(saveT); saveT = null; v = await MG.api('PUT', '/api/stream/info', { info }); } }

  /* ---------- accounts ---------- */
  async function signIn(p) {
    try {
      const r = await MG.api('POST', '/api/stream/signin', { platform: p });
      if (p === 'twitch') { v.signIn.twitch = r; MG.render(); window.open(r.url, '_blank', 'noopener'); }
      else window.open(r.url, '_blank', 'noopener');
    } catch (e) { MG.toast(e.message, true); }
  }
  async function signOut(p) {
    if (!await MG.confirm({ title: `Sign out of ${MG.pname(p)}?`, text: 'Mergio forgets the sign-in and asks the platform to cancel it. Your chat keeps working.', ok: 'Sign out', danger: true })) return;
    try { v = await MG.api('POST', '/api/stream/signout', { platform: p }); MG.render(); } catch (e) { MG.toast(e.message, true); }
  }
  /** Fills the form from what the platform shows now. */
  async function loadFrom(p) {
    try {
      const c = await MG.api('GET', `/api/stream/current?platform=${p}`);
      if (p === 'youtube' && !c.broadcast) return MG.toast('No YouTube stream yet: start streaming or schedule one in YouTube Studio.', true);
      if (p === 'facebook' && !c.video) return MG.toast('No Facebook live video yet.', true);
      set(i => {
        if (c.title) i.title = c.title;
        if (c.description !== undefined && p !== 'twitch' && p !== 'kick') i.description = c.description;
        if (c.tags?.length) i.tags = c.tags;
        if (c.game && (p === 'twitch' || p === 'kick')) { i.game[p] = c.game; i.game.name ||= c.game.name; }
        if (p === 'twitch' && c.language) i.twitch.language = c.language;
        if (p === 'youtube') {
          if (c.categoryId) i.youtube.categoryId = c.categoryId;
          if (c.privacy) i.youtube.privacy = c.privacy;
          if (c.latency) i.youtube.latency = c.latency;
          for (const k of ['dvr', 'embed', 'autoStart', 'autoStop']) if (typeof c[k] === 'boolean') i.youtube[k] = c[k];
        }
      }, true);
      MG.toast(`Filled in from ${MG.pname(p)}`);
    } catch (e) { MG.toast(e.message, true); }
  }

  function accountRow(p, name) {
    const a = v.accounts[p];
    const u = a.user;
    const code = p === 'twitch' && v.signIn?.twitch;
    let right;
    if (p === 'facebook') right = a.connected ? [h('span', { class: 'pill live' }, h('span', { class: 'dot' }), 'Page token added'), h('button', { class: 'btn sm', onclick: () => loadFrom(p) }, icon('download'), 'Load')]
      : [h('button', { class: 'btn sm', onclick: () => MG.go('settings') }, icon('key'), 'Add Page token')];
    else if (a.connected) right = [h('button', { class: 'btn sm', onclick: () => loadFrom(p) }, icon('download'), 'Load'), h('button', { class: 'btn sm ghost', onclick: () => signOut(p) }, 'Sign out')];
    else if (!a.app.ready) right = [h('span', { class: 'pill waiting' }, 'Needs an app'), h('button', { class: 'btn sm', onclick: () => { const d = document.getElementById('si-apps'); if (d) { d.open = true; d.scrollIntoView({ behavior: 'smooth' }); } } }, 'Set up')];
    else right = [h('button', { class: 'btn sm primary', onclick: () => signIn(p) }, icon('user'), 'Sign in')];
    // follow / subscriber alerts ride on the same sign-in
    const fa = (p === 'twitch' || p === 'youtube') && a.connected ? v.follows?.[p] : null;
    const alertNote = !fa ? null : fa.status === 'needs-signin' ? h('span', { class: 'si-fa warn' }, 'Sign in again to get follow alerts', h('button', { class: 'link', onclick: () => signIn(p) }, 'Sign in'))
      : fa.status === 'error' ? h('span', { class: 'si-fa warn', title: fa.error }, `${p === 'twitch' ? 'Follow' : 'Subscriber'} alerts: ${fa.error}`)
      : fa.status === 'on' ? h('span', { class: 'si-fa ok' }, icon('check'), p === 'twitch' ? 'Follow alerts on' : 'Subscriber alerts on')
      : fa.status === 'waiting' ? h('span', { class: 'si-fa' }, 'Subscriber alerts start when your YouTube stream does') : null;
    const who = p === 'facebook' ? (a.connected ? 'Changes the title and description of your Page’s live video' : 'Uses the Page token from Settings → Accounts')
      : a.connected ? `Signed in as ${u?.name || u?.login || 'you'}` : 'Not signed in';
    return h('div', { class: `si-acc ${a.connected ? 'on' : ''}` },
      h('span', { class: 'si-acc-ic' }, MG.colorIcon(p)),
      u?.picture ? h('img', { class: 'si-acc-pic', src: u.picture, alt: '', referrerpolicy: 'no-referrer' }) : null,
      h('div', { class: 'si-acc-t' }, h('b', { text: name }), h('span', { text: who }), alertNote),
      h('div', { class: 'si-acc-r' }, ...right),
      code ? h('div', { class: 'si-code' },
        h('span', { text: 'On Twitch’s page, type this code:' }), h('code', { text: code.code }),
        h('button', { class: 'btn sm', onclick: () => window.open(code.url, '_blank', 'noopener') }, icon('external'), 'Open Twitch'),
        h('button', { class: 'link', onclick: async () => { v = await MG.api('DELETE', '/api/stream/signin').catch(() => v); MG.render(); } }, 'Cancel')) : null);
  }

  /* ---------- counters under the title ---------- */
  function counters() {
    const el = document.getElementById('si-count');
    if (!el || !info) return;
    const len = s => [...String(s)].length;
    el.replaceChildren(...PLATS.filter(([p]) => info.platforms[p] && v.limits[p]?.title).map(([p, name]) => {
      const n = len(info.titles[p] || info.title), max = v.limits[p].title;
      return h('span', { class: `si-cnt ${n > max ? 'over' : ''}`, title: `${name} takes up to ${max}` }, MG.colorIcon(p), `${n}/${max}`);
    }));
  }

  /* ---------- the game ---------- */
  function gamePicker() {
    const wrap = h('div', { class: 'si-game' });
    const input = h('input', { type: 'text', value: info.game.name, placeholder: 'Type a game, like GTA V', 'aria-label': 'Game', maxlength: 120 });
    const picks = h('div', { class: 'si-picks' });
    let t = null;
    const chosen = () => h('div', { class: 'si-chosen' }, ...['twitch', 'kick'].map(p => {
      const g = info.game[p];
      return h('span', { class: `si-gchip ${g ? 'on' : ''}`, title: g ? `${MG.pname(p)}: ${g.name}` : `Not set on ${MG.pname(p)}` },
        MG.colorIcon(p), g?.picture ? h('img', { src: g.picture, alt: '', referrerpolicy: 'no-referrer' }) : null, g ? g.name : 'not picked',
        g ? h('button', { class: 'x', 'aria-label': `Clear the ${MG.pname(p)} game`, onclick: () => set(i => { i.game[p] = null; }, true) }, '×') : null);
    }), h('span', { class: 'si-gchip yt', title: 'YouTube has no game field' }, MG.colorIcon('youtube'), info.game.name ? `${GAME_IN.find(x => x[0] === info.youtube.gameIn)[1].toLowerCase()}` : 'no game'));
    const search = async () => {
      const q = input.value.trim();
      if (q.length < 2) { picks.replaceChildren(); return; }
      const on = ['twitch', 'kick'].filter(signedIn);
      if (!on.length) { picks.replaceChildren(h('p', { class: 'hint', text: 'Sign in to Twitch or Kick to pick their game. YouTube uses the name as you typed it.' })); return; }
      picks.replaceChildren(h('p', { class: 'hint', text: 'Searching…' }));
      const lists = await Promise.all(on.map(p => MG.api('GET', `/api/stream/games?platform=${p}&q=${encodeURIComponent(q)}`).then(r => [p, r.games]).catch(e => [p, [], e.message])));
      if (input.value.trim() !== q) return;
      picks.replaceChildren(...lists.map(([p, games, err]) => h('div', { class: 'si-pcol' },
        h('div', { class: 'si-ph' }, MG.colorIcon(p), MG.pname(p)),
        err ? h('p', { class: 'hint', text: err }) : !games.length ? h('p', { class: 'hint', text: 'No match' }) :
          h('div', { class: 'si-plist' }, ...games.map(g => h('button', { class: `si-pick ${info.game[p]?.id === g.id ? 'on' : ''}`, onclick: () => pick(p, g, lists) },
            g.picture ? h('img', { src: g.picture, alt: '', referrerpolicy: 'no-referrer', loading: 'lazy' }) : h('span', { class: 'si-noimg' }), h('span', { text: g.name })))))));
    };
    /** Picking on one platform picks the same name on the other one too, when it has it. */
    const pick = (p, g, lists) => set(i => {
      i.game[p] = g; i.game.name = g.name;
      for (const [o, games] of lists) if (o !== p) { const same = games.find(x => x.name.toLowerCase() === g.name.toLowerCase()); if (same) i.game[o] = same; }
    }, true);
    input.addEventListener('input', () => { clearTimeout(t); t = setTimeout(search, 350); set(i => { i.game.name = input.value.trim(); }); });
    wrap.append(input, chosen(), picks);
    if (v.recent.length) wrap.append(h('div', { class: 'si-recent' }, h('span', { class: 'hint', text: 'Recent:' }),
      ...v.recent.map(r => h('button', { class: 'chip', onclick: () => set(i => { i.game = { name: r.name, twitch: r.twitch, kick: r.kick }; }, true) }, r.name))));
    return wrap;
  }

  /* ---------- tags ---------- */
  function tagBox() {
    const box = h('div', { class: 'si-tags' });
    const input = h('input', { type: 'text', placeholder: info.tags.length ? 'Add a tag' : 'Tags, then Enter (like English, Chill, FPS)', 'aria-label': 'Add a tag', maxlength: 100 });
    const draw = () => box.replaceChildren(...info.tags.map((t, n) => h('span', { class: 'chip on' }, t, h('button', { class: 'x', 'aria-label': `Remove ${t}`, onclick: () => { set(i => { i.tags.splice(n, 1); }); draw(); input.focus(); } }, '×'))), input);
    const add = () => {
      const parts = input.value.split(',').map(s => s.trim()).filter(Boolean);
      if (!parts.length) return;
      set(i => { for (const t of parts) if (!i.tags.some(x => x.toLowerCase() === t.toLowerCase())) i.tags.push(t); });
      input.value = ''; draw(); input.focus();
    };
    input.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add(); }
      if (e.key === 'Backspace' && !input.value && info.tags.length) { set(i => { i.tags.pop(); }); draw(); input.focus(); }
    });
    input.addEventListener('blur', add);
    draw();
    return h('div', {}, box, h('p', { class: 'hint', text: 'Twitch takes 10 tags of letters and numbers (no spaces), Kick 10, YouTube up to 500 letters in all. Mergio fits them to each.' }));
  }

  /* ---------- thumbnail ---------- */
  /** Shrinks the picture to YouTube's 1280×720 (cropped to fill) as a JPG under 1.5 MB. */
  async function toThumb(file) {
    const img = await createImageBitmap(file);
    const c = h('canvas', { width: 1280, height: 720 });
    const k = Math.max(1280 / img.width, 720 / img.height);
    const w = img.width * k, hh = img.height * k;
    c.getContext('2d').drawImage(img, (1280 - w) / 2, (720 - hh) / 2, w, hh);
    for (const q of [0.9, 0.82, 0.72, 0.6]) {
      const url = c.toDataURL('image/jpeg', q);
      if (url.length * 0.75 < 700 * 1024) return url;
    }
    return c.toDataURL('image/jpeg', 0.5);
  }
  function thumbBox() {
    const file = h('input', { type: 'file', accept: 'image/png,image/jpeg', hidden: true, onchange: async e => {
      const f = e.target.files[0]; if (!f) return;
      try { v = await MG.api('POST', '/api/stream/thumb', { data: await toThumb(f) }); info.thumbnail = true; MG.render(); MG.toast('Thumbnail ready. Apply sends it to YouTube.'); } catch (err) { MG.toast(err.message, true); }
    } });
    return h('div', { class: 'si-thumb' },
      info.thumbnail ? h('img', { src: `/api/stream/thumb?t=${Date.now()}`, alt: 'Your stream thumbnail' }) : h('div', { class: 'si-thumb-empty' }, icon('image'), h('span', { text: '1280 × 720' })),
      h('div', { class: 'btn-row' }, file,
        h('button', { class: 'btn sm', onclick: () => file.click() }, icon('upload'), info.thumbnail ? 'Change' : 'Pick a picture'),
        info.thumbnail ? h('button', { class: 'btn sm ghost', onclick: async () => { v = await MG.api('DELETE', '/api/stream/thumb'); info.thumbnail = false; MG.render(); } }, 'Remove') : null),
      h('p', { class: 'hint', text: 'YouTube only. YouTube takes custom thumbnails from verified channels (youtube.com/verify). Twitch and Kick make their own from the stream.' }));
  }

  /* ---------- applying ---------- */
  async function applyNow(only) {
    await flush();
    const btn = document.getElementById('si-apply');
    if (btn) { btn.disabled = true; btn.lastChild.textContent = 'Applying…'; }
    try { results = await MG.api('POST', '/api/stream/apply', only ? { only } : {}); } catch (e) { MG.toast(e.message, true); }
    if (results) {
      const bad = results.results.filter(r => !r.ok);
      if (!results.results.length) MG.toast('Sign in to a platform first', true);
      else MG.toast(bad.length ? `${bad.length} platform${bad.length > 1 ? 's' : ''} didn’t take it. See below.` : 'Stream info updated everywhere', !!bad.length);
    }
    load();
  }
  function resultList(entry) {
    if (!entry?.results?.length) return h('span');
    return h('div', { class: 'si-results' }, ...entry.results.map(r => h('div', { class: `gl-res ${r.ok ? (r.warnings.length ? 'warn' : 'ok') : 'bad'}` },
      MG.colorIcon(r.platform), h('div', {}, h('b', { text: `${MG.pname(r.platform)}: ${r.ok ? 'updated' : 'not updated'}` }),
        ...(r.ok ? r.warnings : [r.error]).map(t => h('span', { text: t }))))));
  }

  /* ---------- presets ---------- */
  async function presetDo(action, id, name) {
    try { await flush(); v = await MG.api('POST', '/api/stream/preset', { action, id, name }); info = structuredClone(v.info); MG.render(); } catch (e) { MG.toast(e.message, true); }
  }
  function presets() {
    const list = v.presets;
    return h('div', {},
      list.length ? h('div', { class: 'si-presets' }, ...list.map(p => h('div', { class: 'si-preset' },
        p.thumbnail ? h('img', { src: `/api/stream/thumb?preset=${encodeURIComponent(p.id)}&t=${p.at}`, alt: '' }) : h('span', { class: 'si-noimg' }, icon('image')),
        h('div', { class: 'si-pt' }, h('b', { text: p.name }), h('span', { text: p.game || 'No game' })),
        h('div', { class: 'si-pb' },
          h('button', { class: 'btn sm primary', onclick: async () => { await presetDo('load', p.id); MG.toast(`“${p.name}” is in the form. Press Apply to send it.`); } }, 'Use'),
          h('button', { class: 'icon-btn', title: 'Save the form over this preset', 'aria-label': `Save over ${p.name}`, onclick: async () => { if (await MG.confirm({ title: `Save over “${p.name}”?`, text: 'The preset gets what’s in the form now.', ok: 'Save' })) presetDo('save', p.id); } }, icon('download')),
          h('button', { class: 'icon-btn', title: 'Rename', 'aria-label': `Rename ${p.name}`, onclick: async () => { const n = await MG.ask({ title: 'Rename preset', value: p.name }); if (n) presetDo('rename', p.id, n); } }, icon('type')),
          h('button', { class: 'icon-btn', title: 'Delete', 'aria-label': `Delete ${p.name}`, onclick: async () => { if (await MG.confirm({ title: `Delete “${p.name}”?`, ok: 'Delete', danger: true })) presetDo('delete', p.id); } }, icon('trash')))))) :
        h('p', { class: 'hint', text: 'No presets yet. Fill in the form for a game or show, then save it here.' }),
      h('div', { class: 'btn-row' }, h('button', { class: 'btn', onclick: async () => { const n = await MG.ask({ title: 'Save as a preset', label: 'Name', value: info.game.name || '' }); if (n !== null) presetDo('save', '', n); } }, icon('plus'), 'Save the form as a preset')));
  }

  /* ---------- page ---------- */
  function paint(c) {
    if (!v || !info) { c.append(MG.card('Stream info', null, h('p', { class: 'hint', text: 'Loading…' }))); return; }
    const yt = info.youtube;

    c.append(MG.card('Accounts', 'Sign in once on each platform you want to change. Reading chat doesn’t need this; changing your title, game and tags does.',
      h('div', { class: 'si-accs' }, ...PLATS.map(([p, name]) => accountRow(p, name))),
      h('p', { class: 'hint', text: 'TikTok has no way for apps to change a LIVE’s title: set it in TikTok LIVE Studio or the app. Copy the title from below.' })));

    const applyBar = h('div', { class: 'si-apply' },
      h('div', { class: 'si-to' }, h('span', { class: 'hint', text: 'Send to' }), ...PLATS.map(([p, name]) => {
        const ok = p === 'facebook' ? v.accounts.facebook.connected : signedIn(p);
        return h('label', { class: `si-to-p ${ok ? '' : 'off'}`, title: ok ? '' : `Sign in to ${name} first` },
          h('input', { type: 'checkbox', checked: info.platforms[p] && ok, disabled: !ok, onchange: e => set(i => { i.platforms[p] = e.target.checked; }) }), MG.colorIcon(p), name);
      })),
      h('button', { class: 'btn primary', id: 'si-apply', disabled: !anySigned() && !v.accounts.facebook.connected, onclick: () => applyNow() }, icon('check'), h('span', { text: 'Apply now' })));

    c.append(MG.card('Stream info', 'What viewers see on every platform. Use {game} in the title to put the game in it.',
      applyBar,
      h('div', { class: 'fields' },
        MG.row('type', 'Title', null, h('div', { class: 'si-title' },
          h('input', { type: 'text', value: info.title, placeholder: 'Ranked grind to Diamond | !discord', maxlength: 300, 'aria-label': 'Title', oninput: e => set(i => { i.title = e.target.value; }) }),
          h('div', { id: 'si-count', class: 'si-counts' }),
          h('button', { class: 'link', onclick: async () => { try { await navigator.clipboard.writeText(info.title); MG.toast('Title copied. Paste it in TikTok LIVE Studio.'); } catch { window.prompt('Copy this:', info.title); } } }, 'Copy for TikTok')), { wide: true }),
        MG.row('target', 'Game', 'Picks the matching category on Twitch and Kick', gamePicker(), { wide: true }),
        MG.row('tag', 'Tags', null, tagBox(), { wide: true }),
        MG.row('rows', 'Description', 'YouTube and Facebook', h('textarea', { placeholder: 'What’s this stream about? Links, schedule…', maxlength: 5000, 'aria-label': 'Description', oninput: e => set(i => { i.description = e.target.value; }) }, info.description), { wide: true }),
        MG.row('image', 'Thumbnail', null, thumbBox(), { wide: true })),
      h('div', { id: 'si-res' }, resultList(results || v.history[0]))));

    // ----- YouTube -----
    const ytRow = (ic, title, hint, ctl) => MG.row(ic, title, hint, ctl);
    const toggle = (key, label) => h('span', { class: 'switch' }, h('input', { type: 'checkbox', checked: !!yt[key], 'aria-label': label, onchange: e => set(i => { i.youtube[key] = e.target.checked; }) }), h('span'));
    const studio = async () => {
      if (info.game.name) { try { await navigator.clipboard.writeText(info.game.name); } catch { /* still open it */ } }
      let id = '';
      try { id = signedIn('youtube') ? (await MG.api('GET', '/api/stream/current?platform=youtube')).broadcast?.id || '' : ''; } catch { /* the channel page */ }
      window.open(id ? `https://studio.youtube.com/video/${encodeURIComponent(id)}/livestreaming` : 'https://studio.youtube.com/', '_blank', 'noopener');
      if (info.game.name) MG.toast(`“${info.game.name}” copied. Paste it in Studio under Game title.`);
    };
    c.append(MG.card('YouTube', 'Visibility, latency and more for your live broadcast. Latency only changes before the stream starts; YouTube locks it once you’re live.',
      h('div', { class: 'fields' },
        ytRow('eye', 'Visibility', 'Changes any time, even while live', MG.segmented({ id: 'si-priv', value: yt.privacy, options: PRIVACY, label: 'Visibility', onchange: x => set(i => { i.youtube.privacy = x; }) })),
        ytRow('timer', 'Stream latency', LATENCY.find(l => l[0] === yt.latency)?.[2], MG.dropdown({ id: 'si-lat', value: yt.latency, options: LATENCY, label: 'Stream latency', onchange: x => set(i => { i.youtube.latency = x; }, true) })),
        ytRow('layers', 'Category', null, MG.dropdown({ id: 'si-cat', value: yt.categoryId, options: v.youtubeCategories, label: 'Category', onchange: x => set(i => { i.youtube.categoryId = x; }) })),
        ytRow('target', 'Put the game', 'YouTube’s API has no game field', MG.dropdown({ id: 'si-gin', value: yt.gameIn, options: GAME_IN, label: 'Put the game', onchange: x => set(i => { i.youtube.gameIn = x; }, true) })),
        (yt.gameIn === 'title' || yt.gameIn === 'both') ? ytRow('type', 'Title with the game', 'Used when the title doesn’t name the game already', h('input', { type: 'text', value: yt.titleFormat, maxlength: 120, 'aria-label': 'Title with the game', onchange: e => set(i => { i.youtube.titleFormat = e.target.value || '{title} | {game}'; }) })) : null,
        ytRow('external', 'Game card', 'Only YouTube Studio can set it. Mergio copies the name for you.', h('button', { class: 'btn sm', onclick: studio }, icon('external'), 'Open YouTube Studio')),
        ytRow('refresh', 'DVR', 'Viewers can rewind the stream', toggle('dvr', 'DVR')),
        ytRow('window', 'Allow embedding', 'On other websites', toggle('embed', 'Allow embedding')),
        ytRow('play', 'Auto-start', 'Goes live when OBS starts sending', toggle('autoStart', 'Auto-start')),
        ytRow('pause', 'Auto-stop', 'Ends when OBS stops sending', toggle('autoStop', 'Auto-stop')),
        ytRow('user', 'Made for kids', null, MG.dropdown({ id: 'si-kids', value: yt.madeForKids, options: KIDS, label: 'Made for kids', onchange: x => set(i => { i.youtube.madeForKids = x; }) })))));

    // ----- per platform -----
    c.append(MG.card('Per platform', 'A different title for one platform, and Twitch’s stream language.',
      h('div', { class: 'fields' },
        ...PLATS.map(([p, name]) => MG.row(p, `${name} title`, 'Empty = the shared title', h('input', { type: 'text', value: info.titles[p], placeholder: info.title || 'The shared title', maxlength: 300, 'aria-label': `${name} title`, oninput: e => set(i => { i.titles[p] = e.target.value; }) }))),
        MG.row('chat', 'Twitch language', null, MG.dropdown({ id: 'si-lang', value: info.twitch.language, options: LANGS, label: 'Twitch language', onchange: x => set(i => { i.twitch.language = x; }) })))));

    // ----- presets & going live -----
    c.append(MG.card('Presets', 'A whole set (title, game, tags, thumbnail, YouTube settings) per game or show. One click puts it in the form.',
      presets(),
      MG.subhead('When I go live', 'Mergio sends it once per stream, as soon as each platform is live (YouTube as soon as the stream is scheduled, so latency still changes).'),
      h('div', { class: 'fields' },
        MG.row('live', 'Apply when I go live', null, h('span', { class: 'switch' }, h('input', { type: 'checkbox', checked: v.auto.onLive, 'aria-label': 'Apply when I go live', onchange: async e => { v = await MG.api('POST', '/api/stream/auto', { onLive: e.target.checked }); MG.render(); } }), h('span'))),
        v.auto.onLive ? MG.row('layers', 'What to send', null, MG.dropdown({ id: 'si-autop', value: v.auto.preset, options: [['', 'The form as it is'], ...v.presets.map(p => [p.id, p.name])], label: 'What to send', onchange: async x => { v = await MG.api('POST', '/api/stream/auto', { preset: x }); } })) : null)));

    // ----- your own apps -----
    c.append(appsCard());
    counters();
  }

  /** Advanced: use your own Twitch, Google or Kick developer app instead of Mergio's. */
  function appsCard() {
    const row = (p, name, needSecret, help) => {
      const a = v.accounts[p].app;
      const id = h('input', { type: 'text', value: a.clientId, placeholder: a.own ? '' : 'Client ID', 'aria-label': `${name} client ID`, autocomplete: 'off' });
      const secret = needSecret ? h('input', { type: 'password', value: a.hasSecret ? '•'.repeat(12) : '', placeholder: 'Client secret', 'aria-label': `${name} client secret`, autocomplete: 'off' }) : null;
      return h('div', { class: 'si-app' }, h('div', { class: 'si-app-h' }, MG.colorIcon(p), h('b', { text: name }), h('span', { class: 'hint', text: help })),
        h('div', { class: 'si-app-f' }, id, secret,
          h('button', { class: 'btn sm', onclick: async () => { try { v = await MG.api('POST', '/api/stream/app', { platform: p, clientId: id.value, clientSecret: secret?.value }); MG.toast(id.value.trim() ? 'Saved. Sign in again with your app.' : 'Back to Mergio’s own app'); MG.render(); } catch (e) { MG.toast(e.message, true); } } }, 'Save')));
    };
    const port = location.port || MG.st.settings.advanced.port;
    return h('details', { class: 'card fold', id: 'si-apps' },
      h('summary', {}, icon('key'), h('b', { text: 'Advanced: your own developer apps' })),
      h('div', { class: 'si-apps' },
        h('p', { class: 'hint', text: 'Mergio signs in with its own apps. If one isn’t set up in your copy, or you’d rather use yours, make a free app on the platform and paste its details here. Redirect addresses to register:' }),
        h('ul', { class: 'hint' },
          h('li', {}, 'Twitch (dev.twitch.tv/console): Client Type ', h('b', { text: 'Public' }), ', redirect ', h('code', { text: 'http://localhost' }), ', turn on Device Code Grant Flow'),
          h('li', {}, 'Google (console.cloud.google.com): enable YouTube Data API v3, OAuth client type ', h('b', { text: 'Desktop app' })),
          h('li', {}, 'Kick (kick.com → Settings → Developer): redirect ', h('code', { text: `http://localhost:${port}/oauth/kick` }))),
        row('twitch', 'Twitch', false, 'Client ID only'),
        row('youtube', 'YouTube (Google)', true, 'Client ID and secret'),
        row('kick', 'Kick', true, 'Client ID and secret')));
  }

  function render(c) { if (!v) load(); paint(c); }
  MG.on('stream', d => {
    v = d.stream;
    if (d.signedIn) { MG.toast(`Signed in to ${MG.pname(d.signedIn)}`); if (d.signedIn === 'twitch') v.signIn.twitch = null; }
    else if (d.error) MG.toast(d.error, true);
    if (MG.current() === 'stream' && !document.activeElement?.closest('input, textarea')) MG.render();
  });

  MG.page({ id: 'stream', order: 52, group: 'live', label: 'Stream info', icon: 'type', title: 'Stream info',
    subtitle: 'Title, game, tags and thumbnail on every platform at once', render });
})();
