// Quick self-test: syntax-checks every source file and unit-tests link detection and settings handling.
//   npm run check
import { readdirSync, statSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
process.env.MERGIO_DATA = mkdtempSync(join(tmpdir(), 'mergio-check-'));
const require = createRequire(import.meta.url);
let failed = 0;
const test = (name, fn) => { try { fn(); console.log(`  ok  ${name}`); } catch (e) { failed++; console.log(`  FAIL ${name}\n       ${e.message}`); } };

console.log('Syntax');
const files = [];
const walk = d => readdirSync(d).forEach(n => { const p = join(d, n); statSync(p).isDirectory() ? walk(p) : p.endsWith('.js') && files.push(p); });
walk(join(root, 'src')); walk(join(root, 'public'));
for (const f of files) test(f.slice(root.length + 1), () => execFileSync(process.execPath, ['--check', f]));

console.log('Link detection');
const { detect } = require(join(root, 'src/detect.js'));
const cases = [
  ['https://www.twitch.tv/SomeOne', 'twitch', 'someone'],
  ['twitch.tv/popout/abc/chat', 'twitch', 'abc'],
  ['kick:xqc', 'kick', 'xqc'],
  ['https://kick.com/Some_Streamer', 'kick', 'some_streamer'],
  ['https://www.tiktok.com/@cool.user/live', 'tiktok', 'cool.user'],
  ['tiktok:@cool.user', 'tiktok', 'cool.user'],
  ['https://www.youtube.com/watch?v=jfKfPfyJRdk&t=1', 'youtube', 'jfKfPfyJRdk'],
  ['https://youtu.be/jfKfPfyJRdk', 'youtube', 'jfKfPfyJRdk'],
  ['https://www.youtube.com/live/jfKfPfyJRdk?si=x', 'youtube', 'jfKfPfyJRdk'],
  ['https://www.youtube.com/@LofiGirl', 'youtube', '@LofiGirl'],
  ['https://studio.youtube.com/video/jfKfPfyJRdk/livestreaming', 'youtube', 'jfKfPfyJRdk'],
  ['https://www.youtube.com/@%E0%B6%BB%E0%B7%94%E0%B6%A0%E0%B7%92%E0%B6%BB', 'youtube', '@රුචිර'],
  ['https://www.youtube.com/channel/UCSJ4gkVC6NrvII8umztf0Ow', 'youtube', 'channel/UCSJ4gkVC6NrvII8umztf0Ow'],
  ['https://www.facebook.com/somepage/videos/1234567890123/', 'facebook', '1234567890123'],
  ['https://www.facebook.com/watch/?v=1234567890123', 'facebook', '1234567890123'],
  ['https://www.facebook.com/somepage', 'facebook', 'page:somepage'],
  ['https://www.facebook.com/somepage/live', 'facebook', 'page:somepage'],
  ['fb:somepage', 'facebook', 'page:somepage'],
  ['https://www.facebook.com/profile.php?id=100089123456', 'facebook', 'page:100089123456'],
];
for (const [input, platform, target] of cases) test(input, () => { const r = detect(input); assert.equal(r.platform, platform); assert.equal(r.target, target); });
for (const bad of ['', 'hello world', 'https://example.com/x', 'https://www.facebook.com/watch/live/', 'yt:@a/../../x', 'yt:jfKfPfyJRdk?x=1', 'https://www.youtube.com/watch?v=../../evil', 'twitch:a b', 'fb:page:a/b']) test(`rejects "${bad}"`, () => assert.throws(() => detect(bad)));

console.log('Settings');
const settings = require(join(root, 'src/settings.js'));
test('coerces types and drops unknown keys', () => {
  const s = settings.update({ appearance: { fontSize: '28', showAvatar: 'false', nope: 1 }, bogus: true });
  assert.equal(s.appearance.fontSize, 28);
  assert.equal(s.appearance.showAvatar, false);
  assert.equal('nope' in s.appearance, false);
  assert.equal('bogus' in s, false);
});
test('alert sounds by size accept known sounds only', () => {
  const s = settings.update({ alerts: { tierSounds: 'true', soundEpic: 'fanfare', soundLegendary: 'sparkle', soundRare: 'nope' } });
  assert.equal(s.alerts.tierSounds, true);
  assert.equal(s.alerts.soundEpic, 'fanfare');
  assert.equal(s.alerts.soundLegendary, 'sparkle');
  assert.equal(s.alerts.soundRare, 'same');
  settings.update({ alerts: { tierSounds: false, soundEpic: 'same', soundLegendary: 'same' } });
});
test('space between alerts stays between 0 and 30 seconds', () => {
  assert.equal(settings.update({ alerts: { gap: '5' } }).alerts.gap, 5);
  assert.equal(settings.update({ alerts: { gap: 99 } }).alerts.gap, 30);
  assert.equal(settings.update({ alerts: { gap: -3 } }).alerts.gap, 0);
  settings.update({ alerts: { gap: 0 } });
});
test('read aloud: what gets said', () => {
  const tts = require(join(root, 'src/tts.js'));
  const m = { user: { name: 'LunaByte' }, parts: [{ type: 'text', text: 'Keep it up!!!!!!! https://x.example/a' }, { type: 'emote', name: 'Kappa' }], event: { kind: 'superchat', title: 'sent a Super Chat', amount: '$20.00' } };
  assert.equal(tts.textFor(m, { readWhat: 'message', ttsMaxLength: 200 }, ''), 'Keep it up!!! link');
  assert.equal(tts.textFor(m, { readWhat: 'full', ttsMaxLength: 200 }, ''), 'LunaByte sent a Super Chat $20.00. Keep it up!!! link');
  assert.equal(tts.textFor(m, { readWhat: 'message', ttsMaxLength: 200 }, 'keep'), '', 'blocked words are never read');
  const g = { user: { name: 'Nova' }, parts: [], event: { kind: 'gift', title: 'sent Galaxy', amount: '×3' } };
  assert.equal(tts.textFor(g, { readWhat: 'full', ttsMaxLength: 200 }, ''), 'Nova sent Galaxy times 3.');
  const long = { user: { name: 'A' }, parts: [{ type: 'text', text: 'word '.repeat(80) }], event: {} };
  assert.ok(tts.textFor(long, { readWhat: 'message', ttsMaxLength: 50 }, '').length <= 50);
});
test('read aloud settings stay in range', () => {
  const s = settings.update({ alerts: { readAloud: 'true', readMin: 'epic', readWhat: 'nope', ttsRate: 9, ttsMaxLength: 5 } });
  assert.equal(s.alerts.readAloud, true);
  assert.equal(s.alerts.readMin, 'epic');
  assert.equal(s.alerts.readWhat, 'message');
  assert.equal(s.alerts.ttsRate, 1.8);
  assert.equal(s.alerts.ttsMaxLength, 20);
  settings.update({ alerts: { readAloud: false, readMin: 'all', ttsRate: 1, ttsMaxLength: 200 } });
});
test('every matching pack uses only values the settings accept', () => {
  const MG = { h: () => ({}), icon: () => ({}) };
  new Function('MG', readFileSync(join(root, 'public/dashboard/packs.js'), 'utf8'))(MG);
  assert.ok(MG.PACKS.length >= 8);
  const keep = structuredClone(settings.get());
  for (const p of MG.PACKS) {
    const patch = MG.packPatch(p), s = settings.update(structuredClone(patch));
    for (const [sec, vals] of Object.entries(patch)) for (const [k, v] of Object.entries(vals)) assert.deepEqual(s[sec][k], v, `${p.name}: ${sec}.${k}`);
  }
  settings.update({ appearance: keep.appearance, alerts: keep.alerts, viewers: keep.viewers, followers: keep.followers });
});
test('public view hides tokens', () => {
  settings.update({ advanced: { facebookAccessToken: 'secret' } });
  assert.equal(JSON.stringify(settings.publicView()).includes('secret'), false);
});
test('control panel view masks tokens', () => {
  settings.update({ advanced: { facebookAccessToken: 'EAAsecretvalue' } });
  const v = settings.panelView();
  assert.equal(JSON.stringify(v).includes('EAAsecretvalue'), false);
  assert.equal(v.advanced.facebookAccessToken, settings.MASK);
  assert.equal(settings.panelView({ ...settings.get(), advanced: { ...settings.get().advanced, tiktokSignApiKey: '' } }).advanced.tiktokSignApiKey, '');
});
test('the YouTube key is masked like the other tokens', () => {
  settings.update({ advanced: { youtubeApiKey: 'AIzaSyFakeKey0123456789abcdefghijklmn' } });
  assert.equal(settings.panelView().advanced.youtubeApiKey, settings.MASK);
  assert.equal(JSON.stringify(settings.publicView()).includes('AIza'), false);
  settings.update({ advanced: { youtubeApiKey: '' } });
});
test('follower lookup errors shown on overlays hide tokens', () => {
  const stats = require(join(root, 'src/stats.js'));
  stats.setFollowers('s-test', null, 'HTTP 400 for https://www.googleapis.com/youtube/v3/channels?part=statistics&key=AIzaSyFakeKey0123456789');
  assert.equal(stats.followers.get('s-test').err.includes('AIza'), false);
});
test('the hidden browser only opens TikTok and Facebook pages', () => {
  const { ALLOWED } = require(join(root, 'src/browser.js'));
  for (const ok of ['https://www.tiktok.com/@someone?lang=en', 'https://www.facebook.com/somepage']) assert.equal(ALLOWED.test(ok), true, ok);
  for (const bad of ['https://evil.example/', 'http://www.tiktok.com/@a', 'https://www.tiktok.com.evil.example/', 'file:///C:/x', '--remote-debugging-port=9222']) assert.equal(ALLOWED.test(bad), false, bad);
});
test("the hidden browser keeps its profile in Mergio's own data folder", () => {
  const { PROFILE } = require(join(root, 'src/browser.js'));
  const { DATA_DIR } = require(join(root, 'src/util.js'));
  assert.equal(PROFILE.startsWith(DATA_DIR), true, PROFILE);
});
test('tokens are hidden in logs and error messages', () => {
  const { redact } = require(join(root, 'src/util.js'));
  const out = redact('HTTP 400 for https://graph.facebook.com/v21.0/123?fields=id&access_token=EAABsbCS1iHgBAKZBZCq12345678901234567890 &key=AIzaXYZ token EAAG0123456789abcdefghijABCDEFGHIJ0123');
  assert.equal(/EAAB|AIza|EAAG/.test(out), false, out);
  assert.match(out, /fields=id&access_token=\[hidden\]/);
});
test('sending the mask back keeps the saved token', () => {
  settings.update({ advanced: { facebookAccessToken: settings.MASK } });
  assert.equal(settings.get().advanced.facebookAccessToken, 'EAAsecretvalue');
  settings.update({ advanced: { facebookAccessToken: '���' } });
  assert.equal(settings.get().advanced.facebookAccessToken, 'EAAsecretvalue');
  settings.update({ advanced: { facebookAccessToken: settings.MASK.slice(2) } });
  assert.equal(settings.get().advanced.facebookAccessToken, 'EAAsecretvalue');
});
test('a key typed after the mask replaces the saved one', () => {
  settings.update({ advanced: { facebookAccessToken: `${settings.MASK}EAAnewvalue ` } });
  assert.equal(settings.get().advanced.facebookAccessToken, 'EAAnewvalue');
  settings.update({ advanced: { facebookAccessToken: `${settings.MASK.slice(3)}EAAother` } });
  assert.equal(settings.get().advanced.facebookAccessToken, 'EAAother');
  settings.update({ advanced: { facebookAccessToken: 'EAA一二' } });
  assert.equal(settings.get().advanced.facebookAccessToken, 'EAAother');
  settings.update({ advanced: { facebookAccessToken: '' } });
  assert.equal(settings.get().advanced.facebookAccessToken, '');
});
test('settings stay in range, on real choices and real colours', () => {
  const before = structuredClone(settings.get());
  const s = settings.update({
    appearance: { fontSize: 1e9, maxMessages: 1e7, bubbleOpacity: -3, theme: 'x"><b', animation: 'zzz', textColor: 'url(https://e.x/a)', font: "Inter'; color: red" },
    general: { hideAfter: -50 }, alerts: { duration: -1, size: 99, style: 'nope' }, followers: { goalStep: -100, barColor: 'red' }, viewers: { fontSize: 'big' },
  });
  assert.equal(s.appearance.fontSize, 48);
  assert.equal(s.appearance.maxMessages, 80);
  assert.equal(s.appearance.bubbleOpacity, 0);
  assert.equal(s.appearance.theme, before.appearance.theme);
  assert.equal(s.appearance.animation, before.appearance.animation);
  assert.equal(s.appearance.textColor, before.appearance.textColor);
  assert.equal(s.appearance.font, before.appearance.font);
  assert.equal(s.general.hideAfter, 5);
  assert.equal(s.alerts.duration, 2);
  assert.equal(s.alerts.size, 2);
  assert.equal(s.alerts.style, before.alerts.style);
  assert.equal(s.followers.goalStep, 1);
  assert.equal(s.followers.barColor, before.followers.barColor);
  assert.equal(s.viewers.fontSize, before.viewers.fontSize);
  const ok = settings.update({ appearance: { theme: 'neon', textColor: '#AABBCC', font: 'Noto Sans Sinhala' }, alerts: { duration: 7.5 } });
  assert.equal(ok.appearance.theme, 'neon');
  assert.equal(ok.appearance.textColor, '#AABBCC');
  assert.equal(ok.appearance.font, 'Noto Sans Sinhala');
  assert.equal(ok.alerts.duration, 7.5);
  settings.reset();
});

test('the viewer count can hide single platforms and shorten big numbers', () => {
  const s = settings.update({ viewers: { kick: false, numberFormat: 'short', totalAll: 'false' } });
  assert.equal(s.viewers.kick, false);
  assert.equal(s.viewers.twitch, true);
  assert.equal(s.viewers.numberFormat, 'short');
  assert.equal(s.viewers.totalAll, false);
  assert.equal(settings.update({ viewers: { numberFormat: 'huge' } }).viewers.numberFormat, 'short');
  settings.reset();
});

test('saved looks: save, use, rename, delete, and nothing else can change them', () => {
  settings.update({ appearance: { theme: 'neon', fontSize: 30 }, general: { blockedWords: 'spoiler' } });
  settings.template('save', 'chat', 0, 'Neon  big');
  assert.equal(settings.get().templates.chat[0].name, 'Neon big');
  assert.equal('blockedWords' in settings.get().templates.chat[0].values.general, false);
  settings.update({ appearance: { theme: 'soft', fontSize: 18 }, general: { blockedWords: 'other' } });
  const s = settings.template('load', 'chat', 0);
  assert.equal(s.appearance.theme, 'neon');
  assert.equal(s.appearance.fontSize, 30);
  assert.equal(s.general.blockedWords, 'other');
  settings.update({ templates: { chat: [{ name: 'evil', values: {} }] } });
  assert.equal(settings.get().templates.chat[0].name, 'Neon big');
  assert.throws(() => settings.template('load', 'chat', 2));
  assert.throws(() => settings.template('save', 'constructor', 0));
  assert.throws(() => settings.template('save', 'chat', 5));
  settings.template('rename', 'chat', 0, 'Night');
  assert.equal(settings.get().templates.chat[0].name, 'Night');
  settings.template('delete', 'chat', 0);
  assert.equal(settings.get().templates.chat[0], null);
  settings.reset();
});

test('OBS docks are added to OBS settings without touching anything else', () => {
  const { withDocks, readDocks } = require(join(root, 'src/obsdocks.js'));
  const ini = '[General]\r\nName=x\r\n\r\n[BasicWindow]\r\nDockState=abc\r\nExtraBrowserDocks=[{"title":"Mine","url":"https://example.com","uuid":"1"},{"title":"Old","url":"http://localhost:8787/dock/chat","uuid":"2"}]\r\nAlwaysOnTop=false\r\n';
  const out = withDocks(ini, 8790);
  const docks = readDocks(out);
  assert.deepEqual(docks.map(d => d.title), ['Mine', 'Mergio Chat', 'Mergio Gifts', 'Mergio Viewers']);
  assert.equal(docks[1].url, 'http://localhost:8790/dock/chat');
  assert.ok(out.includes('DockState=abc\r\n') && out.includes('AlwaysOnTop=false') && out.includes('[General]\r\nName=x'));
  assert.equal(readDocks(withDocks('[General]\nA=1\n', 8787)).length, 3);
  assert.equal(readDocks(withDocks('[BasicWindow]\nX=1\n', 8787)).length, 3);
});

// a made-up bot token, built from pieces so it never looks like a real one in the source
const FAKE_BOT = ['MTIzNDU2Nzg5MDEyMzQ1Njc4OQ', 'GaBcDe', 'abcdefghijklmnopqrstuvwxyz0123456789AB'].join('.');
test('go-live post: the bot token is checked and kept secret, channels are cleaned, nothing reaches the overlays', () => {
  const token = FAKE_BOT;
  let s = settings.update({ golive: { discordBotToken: token, discordTargets: [{ server: ' Zenitron  Gaming ', channel: '#live-alerts', ping: '@CUSTOMERS' }, { server: 'x' }, 'bad'], trigger: 'nope', delay: 9999, statusTheme: 'nope', statusHeadline: '' } });
  assert.equal(s.golive.discordBotToken, token);
  assert.deepEqual(s.golive.discordTargets, [{ server: 'Zenitron Gaming', channel: 'live-alerts', ping: '@CUSTOMERS' }]);
  s = settings.update({ golive: { discordTargets: [{ server: '', channel: 'https://discord.com/channels/111111111111111111/222222222222222222' }, { server: '', channel: '222222222222222222' }] } });
  assert.deepEqual(s.golive.discordTargets, [{ server: '111111111111111111', channel: 'https://discord.com/channels/111111111111111111/222222222222222222', ping: '' }],
    'a channel link fills in its server; a bare channel ID still needs one');
  assert.equal(s.golive.trigger, 'youtube');
  assert.equal(s.golive.delay, 600);
  assert.equal(s.golive.statusTheme, 'thumb');
  assert.equal(s.golive.statusHeadline, 'LIVE NOW');
  assert.equal(settings.panelView().golive.discordBotToken, settings.MASK);
  assert.equal('golive' in settings.publicView(), false);
  s = settings.update({ golive: { discordBotToken: settings.MASK } });
  assert.equal(s.golive.discordBotToken, token, 'the mask sent back keeps the saved token');
  s = settings.update({ golive: { discordBotToken: 'not-a-token' } });
  assert.equal(s.golive.discordBotToken, token, 'something that is not a token is not saved');
  s = settings.update({ golive: { message: '   ', caption: '' } });
  assert.equal(s.golive.message, settings.GOLIVE_MESSAGE);
  assert.equal(s.golive.caption, settings.GOLIVE_CAPTION);
  settings.reset();
  assert.equal(settings.get().golive.discordBotToken, token, 'reset all keeps the go-live post');
  settings.update({ golive: { discordBotToken: '', discordTargets: [], delay: 30 } });
});

console.log('Android app');
test('the phone screens script parses', () => { new Function(readFileSync(join(root, 'public/phone/phone.js'), 'utf8')); });
test('the phone entry point only starts what the phone needs', () => {
  const src = readFileSync(join(root, 'src/phone.js'), 'utf8');
  for (const no of ['obsdocks', 'autostart', 'openBrowser', 'protectDataDir']) assert.ok(!src.includes(no), no);
});

console.log('Connections');
test('Twitch is live again after a reconnect to the same channel', () => {
  const { TwitchConnector } = require(join(root, 'src/connectors/twitch.js'));
  const c = new TwitchConnector({ id: 's-tw', platform: 'twitch', target: 'someone', label: 'someone' }, { settings: () => settings.get() });
  c.lookViewers = async () => {}; // no network in the check
  c.handle({ command: 'ROOMSTATE', tags: { 'room-id': '42' } });
  assert.equal(c.state, 'live');
  c.attempt = 3;
  c.setState('connecting', 'Joining Twitch chat…');
  c.handle({ command: 'ROOMSTATE', tags: { 'room-id': '42' } });
  assert.equal(c.state, 'live');
  assert.equal(c.attempt, 0);
  c.stopped = true;
});

test('a follower error goes away when the lookup works again', () => {
  const stats = require(join(root, 'src/stats.js'));
  stats.setFollowers('s-err', 120);
  stats.setFollowers('s-err', null, 'network down');
  let sent = 0;
  const on = () => sent++;
  stats.on('change', on);
  stats.timer && (clearTimeout(stats.timer), stats.timer = null);
  stats.setFollowers('s-err', 120);
  assert.equal(stats.followers.get('s-err').err, null);
  assert.ok(stats.timer, 'an update is on its way');
  clearTimeout(stats.timer); stats.timer = null;
  stats.off('change', on);
});

console.log('Go-live post');
{
  const golive = require(join(root, 'src/golive.js'));
  const discord = require(join(root, 'src/discord.js'));
  const g = { ...settings.get().golive };
  const post = { platform: 'youtube', url: 'https://www.youtube.com/watch?v=N1Jz8-GHx_I', title: 'GTA 6 IS HERE!!', name: 'Zenitron Gaming',
    links: { youtube: 'https://www.youtube.com/watch?v=N1Jz8-GHx_I', twitch: 'https://www.twitch.tv/zen', tiktok: 'https://www.tiktok.com/@zen/live' } };
  test('the Discord post has the ping, the title, the stream link and the other channels', () => {
    const t = golive.textFor(post, g, 'discord', '<@&42424242>');
    assert.equal(t, '<@&42424242> 🚨\n\n🔴 Zenitron Gaming is now LIVE!\n\n🎬 GTA 6 IS HERE!!\nhttps://www.youtube.com/watch?v=N1Jz8-GHx_I\n\nAlso live on:\n🟣 Twitch: <https://www.twitch.tv/zen>\n⚫ TikTok: <https://www.tiktok.com/@zen/live>');
  });
  test('the share and status caption lists every stream, without a ping', () => {
    assert.equal(golive.textFor(post, g, 'caption', '<@&1>'), '🔴 Zenitron Gaming is LIVE now!\n\n🎬 GTA 6 IS HERE!!\n\n🔴 YouTube: https://www.youtube.com/watch?v=N1Jz8-GHx_I\n🟣 Twitch: https://www.twitch.tv/zen\n⚫ TikTok: https://www.tiktok.com/@zen/live');
  });
  test('a live YouTube stream gets its own card, so its link stays plain and Discord adds no second card', () => {
    const live = { ...post, thumb: 'N1Jz8-GHx_I' };
    assert.equal(golive.textFor(live, g, 'discord', ''), '🚨\n\n🔴 Zenitron Gaming is now LIVE!\n\n🎬 GTA 6 IS HERE!!\n<https://www.youtube.com/watch?v=N1Jz8-GHx_I>', 'the card lists the other links');
    assert.ok(golive.textFor(live, g, 'caption').includes('🔴 YouTube: https://www.youtube.com/watch?v=N1Jz8-GHx_I'), 'the caption is for other apps: plain links');
  });
  test('lines with nothing to show are left out', () => {
    assert.equal(golive.render('A {name}\n🎬 {title}\n{link}\n\n\n\n{others}\nB', { name: 'Z', title: '', link: 'L', others: '', mention: '' }), 'A Z\nL\n\nB');
    assert.equal(golive.render('{unknown} stays', { name: '' }), '{unknown} stays');
  });
  test('servers, channels and roles are found by name', () => {
    assert.equal(discord.pick([{ name: '📢┃live-alerts' }, { name: 'general' }], '#Live Alerts').name, '📢┃live-alerts');
    assert.equal(discord.pick([{ name: 'live-a' }, { name: 'live-b' }], 'live'), null, 'two channels match a part: no guess');
    const m = discord.mentionFor('@everyone, @Customers, 555555, @Nobody', [{ id: '1', name: '@everyone' }, { id: '77777', name: 'CUSTOMERS' }]);
    assert.equal(m.text, '@everyone <@&77777> <@&555555>');
    assert.deepEqual(m.allowed, { parse: ['everyone'], roles: ['77777', '555555'], users: [] });
    assert.deepEqual(m.missing, ['@Nobody']);
  });
  test('servers and channels can also be Discord IDs, channel mentions or channel links', () => {
    const S = '111111111111111111', C = '222222222222222222';
    assert.deepEqual(discord.channelRef(C), { id: C, server: null });
    assert.deepEqual(discord.channelRef(`#${C}`), { id: C, server: null });
    assert.deepEqual(discord.channelRef(`<#${C}>`), { id: C, server: null });
    assert.deepEqual(discord.channelRef(`https://discord.com/channels/${S}/${C}`), { id: C, server: S });
    assert.deepEqual(discord.channelRef(`ptb.discordapp.com/channels/${S}/${C}/`), { id: C, server: S });
    assert.equal(discord.channelRef('live-alerts'), null, 'a name');
    assert.equal(discord.channelRef('2024'), null, 'a short number is a name, not an ID');
    assert.equal(discord.channelRef(`https://example.com/channels/${S}/${C}`), null);
    assert.equal(discord.serverRef(S), S);
    assert.equal(discord.serverRef(`https://discord.com/channels/${S}`), S);
    assert.equal(discord.serverRef('Zenitron Gaming'), null);
  });
  test('channel links from the chats', () => {
    assert.equal(golive.channelLink({ platform: 'youtube', target: '@zen' }), 'https://www.youtube.com/@zen/live');
    assert.equal(golive.channelLink({ platform: 'facebook', target: 'page:zenitrongaming' }), 'https://www.facebook.com/zenitrongaming');
    assert.equal(golive.channelLink({ platform: 'tiktok', target: 'zen' }), 'https://www.tiktok.com/@zen/live');
  });
  test('one post per stream', () => {
    const st = { keys: ['youtube:abc'], open: true, platform: 'youtube' };
    assert.equal(golive.isNew(st, 'youtube', 'youtube:abc'), false, 'same stream after a restart');
    assert.equal(golive.isNew(st, 'youtube', 'youtube:def'), true, 'a new stream link');
    assert.equal(golive.isNew(st, 'tiktok', 'tiktok:1'), false, 'another platform joining the same stream');
    assert.equal(golive.isNew({ keys: [], open: true, platform: 'twitch' }, 'twitch', ''), false);
    assert.equal(golive.isNew({ keys: [], open: false, platform: '' }, 'twitch', ''), true);
  });

  // the whole way, against a stand-in Discord: a stream starts, the bot posts once, a second platform doesn't post again
  const http = require('node:http');
  const posted = [];
  const fakeDiscord = http.createServer((req, res) => {
    let b = ''; req.on('data', c => (b += c)); req.on('end', () => {
      const json = x => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(x)); };
      // YouTube's thumbnails: this stream has no live-sized one yet, so the next size is used
      if (req.url.startsWith('/yt/')) { if (req.url === '/yt/vi/N1Jz8-GHx_I/maxresdefault.jpg') return res.end('jpeg'); res.statusCode = 404; return res.end(); }
      if (req.headers.authorization !== `Bot ${FAKE_BOT}`) { res.statusCode = 401; return json({ message: '401: Unauthorized', code: 0 }); }
      const u = req.url.replace(/^\/api/, '');
      if (u === '/users/@me') return json({ id: '900', username: 'Mergio Bot' });
      if (u === '/users/@me/guilds') return json([{ id: '10', name: 'Zenitron Gaming' }, { id: '111111111111111111', name: 'Night Owls' }]);
      if (u === '/guilds/111111111111111111/channels') return json([{ id: '222222222222222222', name: 'alerts', type: 0 }, { id: '333333333333333333', name: 'Lounge', type: 2 }]);
      if (u === '/guilds/10/channels') return json([{ id: '20', name: '📢┃live-alerts', type: 0 }, { id: '21', name: 'general', type: 0 }, { id: '22', name: 'Voice', type: 2 }]);
      if (u === '/guilds/10/roles') return json([{ id: '10', name: '@everyone' }, { id: '30', name: 'CUSTOMERS' }]);
      if (u.startsWith('/channels/20/messages') && req.method === 'GET') return json(posted.map(p => ({ author: { id: '900' }, content: p.content })));
      if (u === '/channels/20/messages' && req.method === 'POST') { posted.push(JSON.parse(b)); return json({ id: String(posted.length) }); }
      res.statusCode = 404; json({ message: 'Unknown', code: 10003 });
    });
  });
  await new Promise(r => fakeDiscord.listen(0, '127.0.0.1', r));
  process.env.MERGIO_DISCORD_API = `http://127.0.0.1:${fakeDiscord.address().port}/api`;
  process.env.MERGIO_YTIMG = `http://127.0.0.1:${fakeDiscord.address().port}/yt`;
  const { EventEmitter } = require('node:events');
  const conn = (info, extra = {}) => ({ liveInfo: () => info.current, channelName: '@zen', ...extra });
  const yt = { current: null }, tt = { current: null };
  const fake = Object.assign(new EventEmitter(), { running: new Map([['s-yt', conn(yt)], ['s-tt', conn(tt)]]) });
  const saved = settings.get().sources;
  settings.update({ golive: { enabled: true, trigger: 'any', delay: 0, name: 'Zenitron Gaming', discordBotToken: FAKE_BOT,
    discordTargets: [{ server: 'zenitron gaming', channel: 'live-alerts', ping: '@CUSTOMERS' }, { server: 'Other server', channel: 'x', ping: '' }] } });
  settings.get().sources = [{ id: 's-yt', platform: 'youtube', target: '@zen', label: '@zen' }, { id: 's-tt', platform: 'tiktok', target: 'zen', label: 'zen' }];
  golive.start(fake);
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const atest = async (name, fn) => { try { await fn(); console.log(`  ok  ${name}`); } catch (e) { failed++; console.log(`  FAIL ${name}\n       ${e.message}`); } };
  await atest('the bot finds the channels by name and says what it cannot find', async () => {
    const c = await discord.check(settings.get().golive.discordBotToken, settings.get().golive.discordTargets);
    assert.equal(c.bot.name, 'Mergio Bot');
    assert.ok(c.invite.includes('client_id=900'));
    assert.equal(c.targets[0].ok, true);
    assert.equal(c.targets[0].label, 'Zenitron Gaming › #📢┃live-alerts');
    assert.equal(c.targets[1].ok, false);
    assert.match(c.targets[1].error, /isn't in a server called “Other server”/);
    assert.match((await discord.check('MTIz.bad.token-xxxxxxxxxxxxxxxxxxxxxxxx', [])).error, /token is wrong/);
  });
  await atest('the bot also finds servers and channels by ID or channel link', async () => {
    const S = '111111111111111111', C = '222222222222222222';
    const c = await discord.check(FAKE_BOT, [
      { server: S, channel: C }, { server: 'Night Owls', channel: `<#${C}>` }, { server: '', channel: `https://discord.com/channels/${S}/${C}` },
      { server: S, channel: '333333333333333333' }, { server: '999999999999999999', channel: C }, { server: '', channel: `https://discord.com/channels/999999999999999999/${C}` },
    ]);
    assert.deepEqual(c.targets.slice(0, 3).map(t => [t.ok, t.label]), [[true, 'Night Owls › #alerts'], [true, 'Night Owls › #alerts'], [true, 'Night Owls › #alerts']]);
    assert.match(c.targets[3].error, /no text channel with ID 333333333333333333 in Night Owls/, 'a voice channel');
    assert.match(c.targets[4].error, /isn't in the server with ID 999999999999999999/);
    assert.match(c.targets[5].error, /isn't in the server with ID 999999999999999999/);
  });
  await atest('posts when the stream starts, once, and pings the role by name', async () => {
    golive.check(); await wait(50);
    assert.equal(posted.length, 0, 'nothing is live yet');
    yt.current = { url: 'https://www.youtube.com/watch?v=N1Jz8-GHx_I', title: 'GTA 6', videoId: 'N1Jz8-GHx_I', started: false };
    golive.check(); await wait(50);
    assert.equal(posted.length, 0, 'a scheduled stream that has not started');
    yt.current = { ...yt.current, started: true };
    golive.check(); await wait(400);
    assert.equal(posted.length, 1);
    assert.ok(posted[0].content.startsWith('<@&30> 🚨'));
    assert.ok(posted[0].content.includes('🎬 GTA 6\n<https://www.youtube.com/watch?v=N1Jz8-GHx_I>'), 'the stream link, shown as a link');
    const card = posted[0].embeds?.[0];
    assert.equal(card?.url, 'https://www.youtube.com/watch?v=N1Jz8-GHx_I', 'the card opens the stream itself, not the channel');
    assert.equal(card.title, 'GTA 6');
    assert.equal(card.author.name, 'Zenitron Gaming is live on YouTube');
    assert.equal(card.description, '🔴 YouTube: https://www.youtube.com/watch?v=N1Jz8-GHx_I\n⚫ TikTok: https://www.tiktok.com/@zen/live', 'every live link');
    assert.equal(card.footer.text, '🔴 @zen  ·  ⚫ @zen', 'the channel names, under the thumbnail');
    assert.ok(!posted[0].content.includes('Also live on'), 'the card lists the other links');
    assert.equal(card.image.url, `${process.env.MERGIO_YTIMG}/vi/N1Jz8-GHx_I/maxresdefault.jpg`, 'the biggest thumbnail there is');
    assert.equal(await golive.cardFor({ ...post, thumb: '' }), null, 'not started yet: no card');
    assert.equal(await golive.cardFor({ ...post, platform: 'twitch', thumb: 'N1Jz8-GHx_I' }), null, 'only YouTube gets one');
    assert.deepEqual(posted[0].allowed_mentions, { parse: [], roles: ['30'], users: [] });
    tt.current = { url: 'https://www.tiktok.com/@zen/live', title: '', videoId: '77', started: true };
    golive.check(); golive.check(); await wait(300);
    assert.equal(posted.length, 1, 'TikTok joining the same stream does not post again');
    const h = golive.view().history[0];
    assert.equal(h.results.find(r => r.label.startsWith('Zenitron')).ok, true);
    assert.equal(h.results.find(r => r.label.startsWith('Other')).ok, false);
  });
  await atest('posting by hand skips a channel that already has this stream (PC and phone)', async () => {
    const e = await golive.postNow();
    assert.equal(posted.length, 1);
    assert.equal(e.results.find(r => r.label.startsWith('Zenitron')).skipped, true);
  });
  await atest('a test post says it is a test and pings nobody', async () => {
    await golive.sendTest();
    assert.equal(posted.length, 2);
    assert.ok(posted[1].content.includes('[Test]'));
    assert.deepEqual(posted[1].allowed_mentions, { parse: [] });
    assert.ok(!posted[1].content.includes('<@&'));
  });
  settings.get().sources = saved;
  settings.update({ golive: { enabled: false, trigger: 'youtube', delay: 30, name: '', discordBotToken: '', discordTargets: [] } });
  delete process.env.MERGIO_DISCORD_API;
  delete process.env.MERGIO_YTIMG;
  fakeDiscord.close();
}

console.log('Stream info');
{
  const stream = require(join(root, 'src/stream/index.js'));
  const twitchApi = require(join(root, 'src/stream/twitch.js'));
  const ytApi = require(join(root, 'src/stream/youtube.js'));
  const base = stream.cleanInfo({ title: 'Ranked {game}', description: 'Chill', tags: ['English', 'Chill Vibes', 'FPS!'],
    game: { name: 'Grand Theft Auto V', twitch: { id: '32982', name: 'Grand Theft Auto V' }, kick: { id: '5', name: 'GTA V' } } });
  test('keeps the form well formed', () => {
    const i = stream.cleanInfo({ title: 'a\nb', youtube: { privacy: 'secret', latency: 'ultraLow', categoryId: '999' }, game: { twitch: { id: 'x' } }, tags: 'a, b ,,c' });
    assert.equal(i.title, 'a b');
    assert.equal(i.youtube.privacy, 'public');
    assert.equal(i.youtube.latency, 'ultraLow');
    assert.equal(i.youtube.categoryId, '20');
    assert.equal(i.game.twitch, null);
    assert.deepEqual(i.tags, ['a', 'b', 'c']);
  });
  test('fills {game} into the title', () => assert.equal(stream.forPlatform('twitch', base).title, 'Ranked Grand Theft Auto V'));
  test('a title of its own for one platform', () => assert.equal(stream.forPlatform('kick', { ...base, titles: { ...base.titles, kick: 'Kick only' } }).title, 'Kick only'));
  test('each platform gets its own game', () => { assert.equal(stream.forPlatform('twitch', base).game.id, '32982'); assert.equal(stream.forPlatform('kick', base).game.id, '5'); });
  test('YouTube gets the game as a tag (no game field)', () => assert.deepEqual(stream.forPlatform('youtube', base).tags.slice(0, 2), ['Grand Theft Auto V', 'English']));
  test('YouTube game in the title only when the title lacks it', () => {
    const t = stream.cleanInfo({ ...base, title: 'Ranked', youtube: { gameIn: 'title' } });
    assert.equal(stream.forPlatform('youtube', t).title, 'Ranked | Grand Theft Auto V');
    assert.equal(stream.forPlatform('youtube', { ...t, title: 'Ranked Grand Theft Auto V' }).title, 'Ranked Grand Theft Auto V');
  });
  test('Twitch tags: letters and numbers, 25 long, 10 at most', () => {
    assert.deepEqual(twitchApi.cleanTags(['Chill Vibes', 'FPS!', 'fps', 'x'.repeat(30)]), ['ChillVibes', 'FPS', 'x'.repeat(25)]);
    assert.equal(twitchApi.cleanTags(Array.from({ length: 15 }, (_, i) => `t${i}`)).length, 10);
  });
  test('YouTube tags stay under 500 letters', () => {
    const tags = ytApi.cleanTags(Array.from({ length: 40 }, (_, i) => `tag number ${i}`));
    assert.ok(tags.join(',').length + tags.filter(t => t.includes(' ')).length * 2 <= 500);
  });
}

console.log('Stream history');
{
  const history = require(join(root, 'src/history.js'));
  const msg = (name, type = 'chat', extra = {}) => ({ id: `h${Math.random()}`, platform: 'twitch', type, user: { id: name.toLowerCase(), name }, parts: [{ type: 'text', text: 'hi' }], flags: {}, ...extra });
  history.forget();
  test('counts a stream: messages, chatters, gifts, follows, the biggest gift', () => {
    for (const n of ['Ann', 'Ann', 'Bob']) history.observe(msg(n));
    history.observe(msg('Cat', 'follow', { event: { kind: 'follow', title: 'followed' } }));
    history.observe(msg('Bob', 'cheer', { event: { kind: 'cheer', title: 'cheered', amount: '500 Bits', value: 5 } }));
    const s = history.latest();
    assert.equal(s.messages, 3);
    assert.equal(s.chatterCount, 2);
    assert.equal(s.topChatters[0].name, 'Ann');
    assert.equal(s.followers[0].name, 'Cat');
    assert.equal(s.biggest.name, 'Bob');
  });
  test('no FIRST TIME tags during the very first stream', () => {
    const m = msg('Dan'); history.observe(m);
    assert.equal(m.flags.visit, undefined);
  });
  test('test messages are not counted', () => { const n = history.latest().messages; history.observe(msg('Eve', 'chat', { flags: { test: true } })); assert.equal(history.latest().messages, n); });
  test('the next stream tags first-timers and regulars', () => {
    history.maybeEnd(true);
    const neu = msg('Newbie'); history.observe(neu);
    assert.deepEqual(neu.flags.visit, { first: true });
    const again = msg('Ann'); history.observe(again);
    assert.equal(again.flags.visit, undefined, 'a 2nd stream is below regularFrom (3)');
    history.maybeEnd(true);
    const third = msg('Ann'); history.observe(third);
    assert.deepEqual(third.flags.visit, { streams: 3 });
    const second = msg('Ann'); history.observe(second);
    assert.equal(second.flags.visit, undefined, 'only their first message of a stream');
  });
  test('viewer card adds up every stream', () => {
    const v = history.viewer('twitch', 'ann');
    assert.equal(v.streams, 3);
    assert.equal(v.messages, 5);
    assert.equal(v.thisStream, 2);
  });
  test('CSV quotes names', () => assert.match(history.csv(history.summary({ ...history.get(history.list()[0].id), start: 0, end: 1, chatters: {}, gifters: {}, followers: [{ n: 'A "q"', p: 'kick' }], subs: [], firstTimers: [], peaks: {}, perPlatform: {} })), /"A ""q"""/));
  history.forget();
}

console.log('Recap');
{
  const recap = require(join(root, 'src/recap.js'));
  test('duration in hours and minutes', () => { assert.equal(recap.duration(134 * 60000), '2h 14m'); assert.equal(recap.duration(5 * 60000), '5m'); });
  test('lines with nothing to fill in are left out', () => {
    const s = { duration: 3600000, messages: 1203, chatterCount: 40, peakTotal: 0, peaks: {}, topChatters: [{ name: 'Ann', count: 9 }], topGifters: [], followers: [], subs: [], biggest: null, firstTimers: [] };
    const t = recap.render('Thanks for {duration}!\nPeak {peak}\nTop: {topChatters}\nGifters: {topGifters}', recap.vars(s));
    assert.equal(t, 'Thanks for 1h 0m!\nTop: Ann (9)');
  });
}

console.log('Chat filters');
{
  const cf = require(join(root, 'src/chatfilter.js'));
  const roles = { broadcaster: false, mod: false, vip: false, sub: false };
  let n = 0;
  const chat = (text, extra = {}) => ({ id: `cf${n++}`, platform: 'youtube', type: 'chat', user: { id: 'u1', name: 'Ann', login: 'ann', roles: { ...roles } }, parts: [{ type: 'text', text }], flags: {}, ...extra });
  test('shouting counts only long, mostly capital messages', () => {
    assert.ok(cf.shouting('WHY IS NOBODY TALKING HERE', 70, 12));
    assert.ok(!cf.shouting('GG', 70, 12));
    assert.ok(!cf.shouting('Hello there friends of mine', 70, 12));
  });
  test('links to allowed sites (and their subdomains) are fine', () => {
    assert.ok(!cf.badLink('watch https://www.youtube.com/watch?v=x', 'youtube.com'));
    assert.ok(!cf.badLink('clip at clips.twitch.tv/abc', 'twitch.tv'));
    assert.ok(cf.badLink('free coins at scam-site.xyz/claim', 'youtube.com'));
    assert.ok(cf.badLink('go to https://evil.example/', ''));
    assert.ok(!cf.badLink('version 1.2 is out', 'youtube.com'));
  });
  test('filters are off until switched on', () => {
    settings.update({ filters: { caps: false, links: false, repeats: false, newAccounts: false } });
    const m = chat('BUY FOLLOWERS AT CHEAP-FOLLOWS.XYZ NOW');
    assert.equal(cf.check(m, () => {}), undefined);
    assert.ok(!m.flags.filtered);
  });
  test('caps: hide, or make lower case', () => {
    settings.update({ filters: { caps: true, capsAction: 'hide', exempt: 'vips' } });
    const a = chat('WHY IS NOBODY TALKING HERE'); cf.check(a, () => {}); assert.equal(a.flags.filtered, 'caps');
    settings.update({ filters: { capsAction: 'lower' } });
    const b = chat('WHY IS NOBODY TALKING HERE'); cf.check(b, () => {}); assert.ok(!b.flags.filtered); assert.equal(b.parts[0].text, 'why is nobody talking here');
    const vip = chat('WHY IS NOBODY TALKING HERE'); vip.user.roles.vip = true; cf.check(vip, () => {}); assert.equal(vip.parts[0].text, 'WHY IS NOBODY TALKING HERE');
    settings.update({ filters: { caps: false, capsAction: 'hide' } });
  });
  test('links: marked as filtered; gifts are never filtered', () => {
    settings.update({ filters: { links: true, linksAllow: 'youtube.com' } });
    const a = chat('free coins at scam-site.xyz/claim'); cf.check(a, () => {}); assert.equal(a.flags.filtered, 'link');
    const g = chat('scam-site.xyz', { type: 'gift', event: { kind: 'gift' } }); cf.check(g, () => {}); assert.ok(!g.flags.filtered);
    settings.update({ filters: { links: false } });
  });
  test('repeats fold into the first message with a count', () => {
    cf.forget();
    settings.update({ filters: { repeats: true, repeatWindow: 30 } });
    const shown = [];
    const first = chat('W W W');
    assert.equal(cf.check(first, x => shown.push(x)), undefined);
    assert.equal(cf.check(chat('w  w w'), x => shown.push(x)), 'drop');
    assert.equal(cf.check(chat('W W W'), x => shown.push(x)), 'drop');
    assert.equal(first.flags.repeat, 3);
    assert.equal(shown.length, 2);
    assert.equal(cf.check(chat('something else'), () => {}), undefined);
    settings.update({ filters: { repeats: false } });
  });
  test('filter settings stay in range', () => {
    const s = settings.update({ filters: { capsPercent: 5, repeatWindow: 99999, exempt: 'everyone', capsAction: 'nope' } });
    assert.equal(s.filters.capsPercent, 40); assert.equal(s.filters.repeatWindow, 600);
    assert.equal(s.filters.exempt, 'vips'); assert.equal(s.filters.capsAction, 'hide');
  });
}

console.log('Q&A');
{
  const qna = require(join(root, 'src/qna.js'));
  const stage = require(join(root, 'src/stage.js'));
  let n = 0;
  const chat = (name, text) => ({ id: `qa${n++}`, platform: 'twitch', type: 'chat', time: Date.now(), user: { name, avatar: '' }, parts: [{ type: 'text', text }], flags: {} });
  test('questions come from the command, or a question mark when that is on', () => {
    const Q = { command: '!q', questionMarks: false };
    assert.equal(qna.question('!q how are you', Q), 'how are you');
    assert.equal(qna.question('!Q How are you', Q), 'How are you');
    assert.equal(qna.question('how long have you been live?', Q), '');
    assert.equal(qna.question('!quit', Q), '');
    assert.equal(qna.question('how long have you been live?', { ...Q, questionMarks: true }), 'how long have you been live?');
    assert.equal(qna.question('!so who?', { ...Q, questionMarks: true }), '');
  });
  test('the queue fills only while Q&A is on, without doubles or filtered messages', () => {
    qna.clear();
    settings.update({ qna: { enabled: false, command: '!q', questionMarks: false } });
    qna.onMessage(chat('Ann', '!q one?'));
    assert.equal(qna.view().queue.length, 0);
    settings.update({ qna: { enabled: true } });
    qna.onMessage(chat('Ann', '!q one?'));
    qna.onMessage(chat('Ann', '!q one?'));
    const bad = chat('Bob', '!q spam.xyz'); bad.flags.filtered = 'link'; qna.onMessage(bad);
    qna.onMessage(chat('Cy', 'hello'));
    assert.deepEqual(qna.view().queue.map(q => q.text), ['one?']);
  });
  test('showing a question puts it on the stage; done takes it off', () => {
    const id = qna.view().queue[0].id;
    qna.show(id);
    assert.equal(stage.get('qna').text, 'one?');
    assert.equal(qna.view().shown, id);
    qna.done(id);
    assert.equal(stage.get('qna'), null);
    assert.equal(qna.view().queue.length, 0);
    settings.update({ qna: { enabled: false } });
  });
  test('Q&A settings stay valid', () => {
    const s = settings.update({ qna: { command: '  !ask me  ', accent: 'red', position: 'left', showFor: 9999 } });
    assert.equal(s.qna.command, '!ask'); assert.equal(s.qna.accent, '#8b5cf6');
    assert.equal(s.qna.position, 'bottom'); assert.equal(s.qna.showFor, 300);
    settings.update({ qna: { command: '!q' } });
  });
}

console.log('Polls');
{
  const poll = require(join(root, 'src/poll.js'));
  const stage = require(join(root, 'src/stage.js'));
  let n = 0;
  const vote = (who, text, platform = 'youtube') => poll.onMessage({ id: `pv${n++}`, platform, type: 'chat', user: { id: who, name: who }, parts: [{ type: 'text', text }], flags: {} });
  test('a vote is a number for an answer that exists', () => {
    assert.equal(poll.choice('2', 3), 1);
    assert.equal(poll.choice('!vote 3', 3), 2);
    assert.equal(poll.choice(' #1 ', 3), 0);
    assert.equal(poll.choice('4', 3), -1);
    assert.equal(poll.choice('0', 3), -1);
    assert.equal(poll.choice('2 please', 3), -1);
  });
  test('a poll needs two answers', () => {
    assert.throws(() => poll.startPoll({ question: 'x', options: ['only one', ' '] }), /two answers/);
  });
  test('one vote per person; a new number changes it; other chat is ignored', () => {
    settings.update({ polls: { enabled: true, showFor: 0 } });
    poll.startPoll({ question: 'Next game?', options: ['A', 'B', 'C'], duration: 0 });
    vote('ann', '1'); vote('bob', '2', 'twitch'); vote('cy', '!vote 2', 'kick'); vote('ann', '3'); vote('ann', '3'); vote('dee', 'hello');
    const p = poll.view().poll;
    assert.deepEqual(p.options.map(o => o.votes), [0, 2, 1]);
    assert.equal(p.total, 3);
    assert.equal(p.options[1].by.twitch, 1);
  });
  test('ending shows the winner and keeps the result; clear takes it off the stage', () => {
    const v = poll.end();
    assert.equal(v.poll.ended, true);
    assert.deepEqual(v.poll.winners, [1]);
    assert.equal(v.past[0].question, 'Next game?');
    vote('eve', '1');
    assert.equal(poll.view().poll.total, 3, 'no votes after the end');
    poll.clear();
    assert.equal(stage.get('poll'), null);
    assert.equal(poll.view().poll, null);
    settings.update({ polls: { enabled: false } });
  });
}

console.log('Giveaways');
{
  const ga = require(join(root, 'src/giveaway.js'));
  const stage = require(join(root, 'src/stage.js'));
  let n = 0;
  const say = (who, text, platform = 'youtube', roles = {}) => ga.onMessage({ id: `ga${n++}`, platform, type: 'chat', user: { id: who, name: who, roles }, parts: [{ type: 'text', text }], flags: {} });
  test('people join once with the command, from any platform', () => {
    settings.update({ giveaway: { enabled: true, command: '!join' } });
    ga.startGiveaway({ prize: 'Gift card' });
    say('ann', '!join'); say('ann', '!JOIN'); say('bob', '!join please', 'kick'); say('cy', 'join', 'twitch'); say('dee', '!join', 'tiktok');
    assert.deepEqual(ga.view().entrants.map(p => p.name), ['ann', 'bob', 'dee']);
    assert.equal(ga.view().giveaway.count, 3);
  });
  test('subscriber-only giveaways skip everyone else', () => {
    ga.startGiveaway({ prize: 'x', who: 'subs' });
    say('ann', '!join'); say('bob', '!join', 'twitch', { sub: true }); say('cy', '!join', 'youtube', { member: true });
    assert.deepEqual(ga.view().entrants.map(p => p.name), ['bob', 'cy']);
  });
  test('drawing picks someone who joined, puts them on the reel, and never picks them twice', () => {
    ga.startGiveaway({ prize: 'x' });
    assert.throws(() => ga.draw(), /Nobody has joined/);
    say('ann', '!join'); say('bob', '!join');
    const first = ga.draw().giveaway;
    assert.ok(['ann', 'bob'].includes(first.winner.name));
    assert.equal(first.reel[first.winAt].name, first.winner.name);
    assert.equal(first.phase, 'drawn');
    say('cy', '!join');
    assert.equal(ga.view().entrants.length, 2, 'entries are closed after a draw');
    const second = ga.draw().giveaway;
    assert.notEqual(second.winner.name, first.winner.name);
    assert.throws(() => ga.draw(), /already won/);
    ga.clear();
    assert.equal(stage.get('giveaway'), null);
    settings.update({ giveaway: { enabled: false } });
  });
  test('giveaway settings stay valid', () => {
    const s = settings.update({ giveaway: { command: '', style: 'wheel', accent: 'nope' } });
    assert.equal(s.giveaway.command, '!join'); assert.equal(s.giveaway.style, 'roulette'); assert.equal(s.giveaway.accent, '#f59e0b');
  });
}

console.log('Translate');
{
  const http = require('node:http');
  // a pretend Google: Sinhala letters and Spanish translate, romanised Sinhala comes back unsure
  const fake = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x'), q = u.searchParams.get('q') || u.searchParams.get('text') || '';
    res.setHeader('content-type', 'application/json');
    if (u.pathname === '/input') return res.end(JSON.stringify(['SUCCESS', [['oyata kohomada', ['ඔයාට කොහොමද']], [' machan', [' මචන්']]]]));
    const sl = u.searchParams.get('sl');
    const table = { 'ඔයාට කොහොමද, මචන්': ['how are you, man', 'si', 1], 'hola amigos': ['hello friends', 'es', 1], 'hello there': ['hello there', 'en', 1], 'oyata kohomada, machan': ['oyata kohomada, machan', 'ja', 0.21] };
    const [text, from, sure] = table[q] || [q, sl === 'auto' ? 'en' : sl, 1];
    res.end(JSON.stringify([[[text, q]], null, from, null, null, null, sure]));
  });
  await new Promise(r => fake.listen(0, '127.0.0.1', r));
  process.env.MERGIO_TRANSLATE_API = `http://127.0.0.1:${fake.address().port}/t`;
  process.env.MERGIO_INPUTTOOLS_API = `http://127.0.0.1:${fake.address().port}/input`;
  const tr = require(join(root, 'src/translate.js'));
  const atest = async (name, fn) => { try { await fn(); console.log(`  ok  ${name}`); } catch (e) { failed++; console.log(`  FAIL ${name}\n       ${e.message}`); } };
  await atest('another language gets a translation; your own language gets none', async () => {
    assert.deepEqual(await tr.translate('hola amigos', 'en', { singlish: true }), { text: 'hello friends', from: 'es', guess: false });
    assert.equal(await tr.translate('hello there', 'en', { singlish: true }), null);
    assert.equal(await tr.translate('😀 !!', 'en'), null);
  });
  await atest('Singlish becomes Sinhala letters (punctuation kept) and is marked as a guess', async () => {
    assert.equal(await tr.sinhalaLetters('oyata kohomada, machan'), 'ඔයාට කොහොමද, මචන්');
    assert.deepEqual(await tr.translate('oyata kohomada, machan', 'en', { singlish: true }), { text: 'how are you, man', from: 'si', guess: true });
    assert.equal(await tr.translate('oyata kohomada, machan', 'en', { singlish: false }), null);
  });
  await atest('a chat message keeps its text and gets flags.translation', async () => {
    const m = { type: 'chat', parts: [{ type: 'text', text: 'hola amigos' }], flags: {} };
    assert.equal(await tr.message(m, 'en'), true);
    assert.equal(m.parts[0].text, 'hola amigos');
    assert.equal(m.flags.translation.text, 'hello friends');
  });
  test('only Latin letters count as maybe-Singlish', () => {
    assert.ok(tr.latin('oyata kohomada'));
    assert.ok(!tr.latin('කොහොමද'));
  });
  fake.close();
}

console.log('Read chat aloud');
{
  const ct = require(join(root, 'src/chattts.js'));
  const { EventEmitter } = require('node:events');
  const mgr = new EventEmitter();
  ct.start(mgr);
  let n = 0;
  const chat = (name, text, extra = {}) => ({ id: `ct${n++}`, platform: 'twitch', type: 'chat', user: { id: name, name, roles: {} }, parts: [{ type: 'text', text }], flags: {}, ...extra });
  const send = m => { mgr.emit('message', m); return m.flags.speak ? ct.textFor(m.id) : ''; };
  test('off by default; with !say only the command is read, with the name', () => {
    ct.forget();
    settings.update({ chatTts: { enabled: false } });
    assert.equal(send(chat('ann', '!say hello there')), '');
    settings.update({ chatTts: { enabled: true, who: 'command', command: '!say', cooldown: 0, minLength: 3, sayName: true, skipLinks: true }, general: { blockedWords: 'spoiler' } });
    assert.equal(send(chat('ann', '!say hello there')), 'ann says: hello there');
    assert.equal(send(chat('bob', 'hello there')), '');
    assert.equal(send(chat('cy', '!say hi')), '', 'too short');
    assert.equal(send(chat('dee', '!say big spoiler ahead')), '', 'blocked word');
    assert.equal(send(chat('eve', '!say see https://x.example ok')), 'eve says: see ok');
    const f = chat('fay', '!say filtered one'); f.flags.filtered = 'caps';
    assert.equal(send(f), '');
  });
  test('the same person waits for the cooldown', () => {
    settings.update({ chatTts: { cooldown: 30 } });
    assert.equal(send(chat('gus', '!say first one')), 'gus says: first one');
    assert.equal(send(chat('gus', '!say second one')), '');
    settings.update({ chatTts: { cooldown: 0 } });
  });
  test('supporters only: people who gifted, subbed or cheered this session', () => {
    settings.update({ chatTts: { who: 'supporters' } });
    assert.equal(send(chat('hal', 'thanks for the stream')), '');
    mgr.emit('message', { id: 'cheer1', platform: 'twitch', type: 'cheer', user: { id: 'hal', name: 'hal' }, parts: [], event: { kind: 'cheer' }, flags: {} });
    assert.equal(send(chat('hal', 'thanks for the stream')), 'hal says: thanks for the stream');
    assert.equal(send(chat('hal', '!other command')), '', 'other commands are not read');
  });
  test('long messages are cut at a word', () => {
    settings.update({ chatTts: { who: 'everyone', maxLength: 20, sayName: false } });
    assert.equal(send(chat('ida', 'one two three four five six seven')), 'one two three four…');
    settings.update({ chatTts: { enabled: false, who: 'command', maxLength: 150, sayName: true, cooldown: 15 }, general: { blockedWords: '' } });
  });
}

console.log('Sounds & GIFs');
{
  const media = require(join(root, 'src/media.js'));
  const gif = Buffer.concat([Buffer.from('GIF89a'), Buffer.alloc(40)]);
  const wav = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WAVE'), Buffer.alloc(40)]);
  test('real sounds and pictures are kept and served back', () => {
    const a = media.add(gif, 'image/gif', 'party.gif');
    const b = media.add(wav, 'audio/x-wav', 'horn.wav');
    assert.equal(a.kind, 'image'); assert.equal(a.name, 'party');
    assert.equal(b.type, 'audio/wav'); assert.equal(b.kind, 'sound');
    assert.deepEqual(media.file(a.id).buf, gif);
    assert.equal(media.file(a.id).type, 'image/gif');
    assert.equal(media.list().length, 2);
  });
  test('a file that is not what it says, or an unknown type, is refused', () => {
    assert.throws(() => media.add(Buffer.from('<html><script>alert(1)</script>'), 'image/gif', 'x'), /doesn.t look like/);
    assert.throws(() => media.add(gif, 'text/html', 'x'), /Use an MP3/);
    assert.throws(() => media.add(Buffer.alloc(0), 'image/gif', 'x'), /empty/);
    assert.equal(media.file('../../etc/passwd'), null);
  });
  test('deleting removes the file', () => {
    const id = media.list()[0].id;
    assert.equal(media.remove(id), true);
    assert.equal(media.file(id), null);
    assert.equal(media.remove(id), false);
  });
  test('rules are kept well formed', () => {
    const s = settings.update({ alertMedia: { rules: [{ when: 'tier', tier: 'legendary', sound: 'abcdefabcdef', image: '../x', volume: 9 }, { when: 'nope', kind: 'hack', platform: 'myspace', gift: 'Rose\n', size: 0 }, 'junk'] } });
    const [a, b] = s.alertMedia.rules;
    assert.equal(s.alertMedia.rules.length, 2);
    assert.equal(a.sound, 'abcdefabcdef'); assert.equal(a.image, ''); assert.equal(a.volume, 1);
    assert.equal(b.when, 'tier'); assert.equal(b.kind, 'sub'); assert.equal(b.platform, 'any'); assert.equal(b.gift, 'Rose'); assert.equal(b.size, 0.3);
    settings.update({ alertMedia: { rules: [] } });
  });
}

console.log('OBS actions');
{
  const obsws = require(join(root, 'src/obsws.js'));
  const { WebSocketServer } = require('ws');
  const { createHash } = require('node:crypto');
  const atest = async (name, fn) => { try { await fn(); console.log(`  ok  ${name}`); } catch (e) { failed++; console.log(`  FAIL ${name}\n       ${e.message}`); } };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const until = async (fn, ms = 3000) => { const end = Date.now() + ms; while (!fn()) { if (Date.now() > end) throw new Error('timed out'); await wait(20); } };

  test('the password answer follows the obs-websocket recipe', () => {
    const sha = s => createHash('sha256').update(s).digest('base64');
    assert.equal(obsws.authFor('pw', 'salt', 'chal'), sha(sha('pwsalt') + 'chal'));
  });
  test('rules fit by size, alert kind, gift name and platform', () => {
    const gift = (value, extra = {}) => ({ id: 'x', type: 'gift', platform: 'tiktok', user: { name: 'A' }, event: { kind: 'gift', value, title: 'Galaxy', ...extra } });
    const r = (o) => ({ when: 'tier', tier: 'legendary', gift: '', kind: 'raid', platform: 'any', ...o });
    assert.equal(obsws.fits(r({}), gift(20000)), true);
    assert.equal(obsws.fits(r({}), gift(5000)), false);
    assert.equal(obsws.fits(r({ tier: 'epic' }), gift(20000)), true, 'this size or bigger');
    assert.equal(obsws.fits(r({ when: 'gift', gift: 'galaxy' }), gift(1)), true);
    assert.equal(obsws.fits(r({ when: 'gift', gift: '' }), gift(1)), false);
    assert.equal(obsws.fits(r({ when: 'kind', kind: 'raid' }), { platform: 'twitch', event: { kind: 'raid', value: 3 } }), true);
    assert.equal(obsws.fits(r({ platform: 'youtube' }), gift(20000)), false);
  });
  test('rules and the address are kept well formed', () => {
    const s = settings.update({ obsActions: { host: 'evil host/x', port: 99999, rules: [{ when: 'nope', do: 'rm', scene: 'Big\nwin', seconds: 999, back: 'no' }, 'junk'] } });
    const [a] = s.obsActions.rules;
    assert.equal(s.obsActions.host, '127.0.0.1');
    assert.equal(s.obsActions.port, 65535);
    assert.equal(s.obsActions.rules.length, 1);
    assert.equal(a.when, 'tier'); assert.equal(a.do, 'scene'); assert.equal(a.scene, 'Big win'); assert.equal(a.seconds, 120); assert.equal(a.back, true);
    settings.update({ advanced: { obsPassword: 'secret1' } });
    assert.equal(settings.panelView().advanced.obsPassword, settings.MASK, 'the password is masked like the other secrets');
    settings.update({ advanced: { obsPassword: '' } });
  });

  // a pretend OBS: asks for a password, keeps a program scene and which sources are showing
  const obs = { scene: 'Main', shown: {}, restarted: [], log: [] };
  const wss = new WebSocketServer({ port: 0, host: '127.0.0.1' });
  await new Promise(r => wss.on('listening', r));
  wss.on('connection', sock => {
    sock.send(JSON.stringify({ op: 0, d: { rpcVersion: 1, authentication: { salt: 's4lt', challenge: 'ch4l' } } }));
    sock.on('message', raw => {
      const { op, d } = JSON.parse(raw);
      if (op === 1) return d.authentication === obsws.authFor('hunter2', 's4lt', 'ch4l') ? sock.send(JSON.stringify({ op: 2, d: { negotiatedRpcVersion: 1 } })) : sock.close(4009);
      if (op !== 6) return;
      obs.log.push(d.requestType);
      const ok = (responseData = {}) => sock.send(JSON.stringify({ op: 7, d: { requestType: d.requestType, requestId: d.requestId, requestStatus: { result: true, code: 100 }, responseData } }));
      const q = d.requestData;
      if (d.requestType === 'GetCurrentProgramScene') return ok({ currentProgramSceneName: obs.scene });
      if (d.requestType === 'SetCurrentProgramScene') { obs.scene = q.sceneName; return ok(); }
      if (d.requestType === 'GetSceneList') return ok({ scenes: [{ sceneName: 'Party' }, { sceneName: 'Main' }] });
      if (d.requestType === 'GetSceneItemList') return ok({ sceneItems: q.sceneName === 'Main' ? [{ sourceName: 'Cam' }, { sourceName: 'Confetti' }] : [] });
      if (d.requestType === 'GetInputList') return ok({ inputs: [{ inputName: 'Horn', inputKind: 'ffmpeg_source' }, { inputName: 'Mic', inputKind: 'wasapi_input_capture' }] });
      if (d.requestType === 'GetSceneItemId') return q.sourceName === 'Confetti' ? ok({ sceneItemId: 7 }) : sock.send(JSON.stringify({ op: 7, d: { requestId: d.requestId, requestStatus: { result: false, code: 600, comment: 'No source was found by the name of `' + q.sourceName + '`.' } } }));
      if (d.requestType === 'SetSceneItemEnabled') { obs.shown[q.sceneItemId] = q.sceneItemEnabled; return ok(); }
      if (d.requestType === 'TriggerMediaInputAction') { obs.restarted.push(q.inputName); return ok(); }
    });
  });
  process.env.MERGIO_OBS_WS = `ws://127.0.0.1:${wss.address().port}`;

  await atest('a wrong password is reported and not retried', async () => {
    settings.update({ advanced: { obsPassword: 'nope' }, obsActions: { enabled: true, host: '127.0.0.1', port: 4455, rules: [] } });
    obsws.onSettings();
    await until(() => /password is wrong/.test(obsws.status().error));
    assert.equal(obsws.status().connected, false);
  });
  await atest('the right password connects, and lists scenes, their sources and media', async () => {
    settings.update({ advanced: { obsPassword: 'hunter2' } });
    obsws.onSettings();
    await until(() => obsws.status().connected);
    const l = await obsws.lists();
    assert.deepEqual(l.scenes, [{ name: 'Main', sources: ['Cam', 'Confetti'] }, { name: 'Party', sources: [] }]);
    assert.deepEqual(l.media, ['Horn']);
  });
  await atest('a legendary gift switches scene and back; the first rule that fits wins', async () => {
    const { EventEmitter } = require('node:events');
    const manager = new EventEmitter();
    manager.on('message', obsws.onMessage);
    settings.update({ obsActions: { rules: [
      { id: 'a1', when: 'tier', tier: 'legendary', do: 'scene', scene: 'Party', seconds: 1, back: true },
      { id: 'a2', when: 'tier', tier: 'common', do: 'media', source: 'Horn' },
    ] } });
    const seen = [];
    obsws.events.on('change', v => seen.push(v.recent.length));
    manager.emit('message', { id: 'g1', type: 'gift', platform: 'tiktok', user: { name: 'Nimal' }, event: { kind: 'gift', value: 30000, title: 'Universe' } });
    manager.emit('message', { id: 'g1', type: 'gift', platform: 'tiktok', user: { name: 'Nimal' }, event: { kind: 'gift', value: 31000, title: 'Universe' } }); // the combo counting up
    manager.emit('message', { id: 'c1', type: 'chat', platform: 'tiktok', user: { name: 'Nimal' }, text: 'hi' });
    await until(() => obs.scene === 'Party');
    await until(() => obs.scene === 'Main', 3000);
    manager.emit('message', { id: 'g2', type: 'gift', platform: 'tiktok', user: { name: 'Kamal' }, event: { kind: 'gift', value: 1, title: 'Rose' } });
    await until(() => obs.restarted.length === 1);
    assert.deepEqual(obs.restarted, ['Horn']);
    await until(() => obsws.status().recent.length === 2);
    const [last, first] = obsws.status().recent;
    assert.equal(first.what, 'Switch to Party for 1s'); assert.match(first.why, /Nimal/); assert.equal(first.ok, true);
    assert.equal(last.what, 'Play Horn');
  });
  await atest('showing a source turns it on, then off again', async () => {
    const p = obsws.perform({ do: 'show', scene: 'Main', source: 'Confetti', seconds: 1 });
    await until(() => obs.shown[7] === true);
    await p;
    assert.equal(obs.shown[7], false);
  });
  await atest('OBS saying no comes back as a readable error', async () => {
    await assert.rejects(obsws.perform({ do: 'show', scene: 'Main', source: 'Nope', seconds: 1 }), /No source was found/);
  });
  await atest('switching the feature off disconnects', async () => {
    settings.update({ obsActions: { enabled: false, rules: [] }, advanced: { obsPassword: '' } });
    obsws.onSettings();
    assert.equal(obsws.status().connected, false);
    await assert.rejects(obsws.request('GetSceneList'), /Not connected/);
  });
  obsws.close();
  delete process.env.MERGIO_OBS_WS;
  wss.close();
}

console.log('Break screens');
{
  const screens = require(join(root, 'src/screens.js'));
  const seen = [];
  screens.events.on('change', v => seen.push(v));
  test('picking a screen and starting a countdown', () => {
    const v = screens.set({ mode: 'starting', minutes: 5 });
    assert.equal(v.mode, 'starting');
    assert.ok(Math.abs(v.endsAt - v.startedAt - 300000) < 5);
    assert.ok(Math.abs(v.now - Date.now()) < 50, 'the overlay corrects its clock with now');
    assert.equal(seen.at(-1).mode, 'starting', 'open overlays hear about it');
  });
  test('a minute more or less, never into the past, and stop', () => {
    const before = screens.view().endsAt;
    assert.equal(screens.set({ add: 1 }).endsAt, before + 60000);
    assert.ok(screens.set({ add: -60 }).endsAt >= Date.now() - 5);
    assert.equal(screens.set({ stop: true }).endsAt, 0);
    assert.equal(screens.set({ add: 1 }).endsAt, 0, 'no countdown, nothing to add to');
  });
  test('unknown screens hide it, and hiding stops the countdown', () => {
    screens.set({ mode: 'brb', minutes: 999 });
    assert.ok(screens.view().endsAt - Date.now() <= 180 * 60000 + 5, 'three hours at most');
    assert.equal(screens.set({ mode: '<script>' }).mode, '');
    assert.equal(screens.view().endsAt, 0);
  });
  test('the words stay on one line, the look stays valid', () => {
    const s = settings.update({ screens: { startingTitle: 'Starting\nsoon', brbText: 'x'.repeat(500), background: 'video', accent: 'red', font: 'Comic"};', minutes: 0 } });
    assert.equal(s.screens.startingTitle, 'Starting soon');
    assert.equal(s.screens.brbText.length, 160);
    assert.equal(s.screens.background, 'aurora');
    assert.equal(s.screens.accent, '#7c5cff');
    assert.equal(s.screens.font, 'Inter');
    assert.equal(s.screens.minutes, 1);
    settings.update({ screens: { startingTitle: 'Starting soon', brbText: 'Keep chatting, I can still read it', minutes: 5 } });
  });
}

console.log('Local server security');
{
  const http = require('node:http');
  const { EventEmitter } = require('node:events');
  const WebSocket = require('ws');
  const { createServer } = require(join(root, 'src/server.js'));
  const noop = () => {};
  const manager = Object.assign(new EventEmitter(), { list: () => [], recent: [], add: noop, remove: noop, reconnect: noop, setEnabled: noop, inject: noop, reconnectPlatform: noop, clear: noop, hide: noop });
  const server = createServer(manager, { onQuit: noop });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  const self = `http://127.0.0.1:${port}`;
  const call = (path, { method = 'GET', headers = {}, body } = {}) => new Promise((resolve, reject) => {
    const r = http.request({ host: '127.0.0.1', port, path, method, headers: { Host: `127.0.0.1:${port}`, ...headers } }, res => {
      let data = ''; res.on('data', c => { data += c; }); res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: data }));
    });
    r.on('error', reject);
    r.end(body);
  });
  const json = { 'Content-Type': 'application/json' };
  const atest = async (name, fn) => { try { await fn(); console.log(`  ok  ${name}`); } catch (e) { failed++; console.log(`  FAIL ${name}\n       ${e.message}`); } };

  await atest('accepts the control panel (same origin, JSON)', async () => assert.equal((await call('/api/clear', { method: 'POST', headers: { ...json, Origin: self, 'Sec-Fetch-Site': 'same-origin' }, body: '{}' })).status, 200));
  await atest('pinning needs a message from the chat list; alert controls only take known actions', async () => {
    manager.recent.push({ id: 'pin-1', platform: 'twitch', type: 'chat', user: { name: 'a' }, parts: [] });
    const post = (path, b) => call(path, { method: 'POST', headers: json, body: JSON.stringify(b) });
    assert.equal((await post('/api/pin', { id: 'pin-1' })).status, 200);
    assert.equal((await post('/api/pin', { id: 'gone' })).status, 404);
    assert.equal((await post('/api/pin', { id: {} })).status, 404);
    assert.equal((await post('/api/pin', { id: null })).status, 200);
    assert.equal((await post('/api/alerts/control', { action: 'explode' })).status, 400);
    const r = await post('/api/alerts/control', { action: 'pause' });
    assert.equal(r.status, 200); assert.equal(JSON.parse(r.body).paused, true);
    assert.equal(JSON.parse((await post('/api/alerts/control', { action: 'resume' })).body).paused, false);
    manager.recent.length = 0;
  });
  await atest('hiding messages needs real message ids', async () => {
    assert.equal((await call('/api/hide', { method: 'POST', headers: json, body: JSON.stringify({ ids: [1, {}, 'a b'] }) })).status, 400);
    assert.equal((await call('/api/hide', { method: 'POST', headers: json, body: JSON.stringify({ ids: ['test-1', 'yt.Cg0KC=='] }) })).status, 200);
  });
  await atest('accepts tools that are not browsers', async () => assert.equal((await call('/api/clear', { method: 'POST', headers: json, body: '{}' })).status, 200));
  await atest('accepts a request without a body (remove a chat)', async () => assert.equal((await call('/api/sources/s-none', { method: 'DELETE', headers: { Origin: self } })).status, 200));
  await atest('blocks other websites (Origin)', async () => assert.equal((await call('/api/quit', { method: 'POST', headers: { ...json, Origin: 'https://evil.example' }, body: '{}' })).status, 403));
  await atest('blocks other websites (Sec-Fetch-Site)', async () => assert.equal((await call('/api/clear', { method: 'POST', headers: { ...json, 'Sec-Fetch-Site': 'cross-site' }, body: '{}' })).status, 403));
  await atest('blocks a page on another local port', async () => assert.equal((await call('/api/clear', { method: 'POST', headers: { ...json, Origin: 'http://127.0.0.1:1' }, body: '{}' })).status, 403));
  await atest('blocks DNS rebinding (foreign Host header)', async () => assert.equal((await call('/api/state', { headers: { Host: `evil.example:${port}` } })).status, 403));
  await atest('rejects text/plain disguised as JSON', async () => assert.equal((await call('/api/clear', { method: 'POST', headers: { 'Content-Type': 'text/plain; x=application/json' }, body: '{}' })).status, 415));
  await atest('rejects bodies over 1 MB', async () => {
    // The server answers 413 and closes while the body is still being sent, which can reset the socket before the
    // answer is read; try a few times instead of failing on that race.
    let status;
    for (let i = 0; i < 4 && status === undefined; i++) {
      try { status = (await call('/api/clear', { method: 'POST', headers: json, body: JSON.stringify({ x: 'a'.repeat(1_100_000) }) })).status; } catch { /* reset: try again */ }
    }
    assert.equal(status, 413);
  });
  await atest('rejects bad JSON with 400', async () => assert.equal((await call('/api/clear', { method: 'POST', headers: json, body: '{nope' })).status, 400));
  await atest('does not serve files outside public/', async () => {
    for (const p of ['/..%2f..%2fpackage.json', '/%2e%2e/%2e%2e/package.json', '/shared/..%5c..%5cpackage.json']) assert.equal((await call(p)).status, 404, p);
  });
  await atest('control panel has a strict CSP and cannot be framed', async () => {
    const { headers: h } = await call('/dashboard');
    assert.match(h['content-security-policy'], /script-src 'self'(;|$)/);
    assert.match(h['content-security-policy'], /frame-ancestors 'none'/);
    assert.equal(h['x-frame-options'], 'DENY');
    assert.equal(h['x-content-type-options'], 'nosniff');
  });
  await atest('the Android app screens (/phone) have the strict CSP and cannot be framed', async () => {
    const { status, headers: h } = await call('/phone');
    assert.equal(status, 200);
    assert.match(h['content-security-policy'], /script-src 'self'(;|$)/);
    assert.match(h['content-security-policy'], /frame-ancestors 'none'/);
    assert.equal(h['x-frame-options'], 'DENY');
  });
  await atest('overlay has a CSP and can still be embedded', async () => {
    const { headers: h } = await call('/overlay');
    assert.match(h['content-security-policy'], /script-src 'self'(;|$)/);
    assert.doesNotMatch(h['content-security-policy'], /frame-ancestors/);
  });
  await atest('counter overlays have a CSP and can be embedded', async () => {
    for (const p of ['/viewers', '/followers']) {
      const { status, headers: h } = await call(p);
      assert.equal(status, 200, p);
      assert.match(h['content-security-policy'], /script-src 'self'(;|$)/, p);
      assert.doesNotMatch(h['content-security-policy'], /frame-ancestors/, p);
    }
  });
  await atest('follower refresh is only for the control panel', async () => assert.equal((await call('/api/followers/refresh', { method: 'POST', headers: { ...json, Origin: 'https://evil.example' }, body: '{}' })).status, 403));
  const wsOpen = origin => new Promise(resolve => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`, origin ? { origin } : {});
    ws.on('message', d => { resolve(JSON.parse(d).op); ws.close(); });
    ws.on('error', () => resolve('refused'));
    ws.on('unexpected-response', () => resolve('refused'));
  });
  await atest('live connection works for Mergio pages', async () => assert.equal(await wsOpen(self), 'hello'));
  await atest('live connection refuses other websites', async () => assert.equal(await wsOpen('https://evil.example'), 'refused'));
  server.close();
}

console.log('Updates');
{
  const http = require('node:http');
  const { createHash } = require('node:crypto');
  const { existsSync } = require('node:fs');
  const { downloadVerified } = require(join(root, 'src/updater.js'));
  const payload = Buffer.from('pretend installer '.repeat(5000));
  const sha = createHash('sha256').update(payload).digest('hex');
  const server = http.createServer((req, res) => res.end(payload));
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${server.address().port}/Mergio-Setup.exe`;
  const local = { trusted: /^127\.0\.0\.1$/ };
  const dir = mkdtempSync(join(tmpdir(), 'mergio-upd-'));
  const atest = async (name, fn) => { try { await fn(); console.log(`  ok  ${name}`); } catch (e) { failed++; console.log(`  FAIL ${name}\n       ${e.message}`); } };
  await atest('keeps a download whose SHA-256 matches', async () => {
    const t = join(dir, 'good.exe');
    await downloadVerified(url, t, { ...local, sha256: sha, size: payload.length });
    assert.equal(existsSync(t), true);
  });
  await atest('deletes a download whose SHA-256 differs', async () => {
    const t = join(dir, 'bad.exe');
    await assert.rejects(downloadVerified(url, t, { ...local, sha256: 'f'.repeat(64) }), /checksum/);
    assert.equal(existsSync(t), false);
  });
  await atest('refuses an update without a checksum', async () => assert.rejects(downloadVerified(url, join(dir, 'x.exe'), { ...local }), /no checksum/));
  await atest('refuses downloads from other hosts', async () => assert.rejects(downloadVerified(url, join(dir, 'y.exe'), { sha256: sha }), /Unexpected download address/));
  server.close();
}

console.log(failed ? `\n${failed} check(s) failed` : '\nAll checks passed');
process.exit(failed ? 1 : 0);
