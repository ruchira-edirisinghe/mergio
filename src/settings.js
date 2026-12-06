'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { DATA_DIR, log } = require('./util');

const FILE = path.join(DATA_DIR, 'config.json');
// Tokens, keys and private links, by section: the control panel only ever gets MASK back, never the saved value.
const SECRETS = {
  advanced: ['tiktokSignApiKey', 'facebookAccessToken', 'youtubeApiKey', 'obsPassword'],
  golive: ['discordBotToken'],
};
const MASK = '•'.repeat(12);

// The go-live post. {others} is the "Also live on" list; a line whose placeholders are all empty is left out.
const GOLIVE_MESSAGE = '{mention} 🚨\n\n🔴 {name} is now LIVE!\n\n🎬 {title}\n{link}\n\n{others}';
// The caption under a status picture (and the text the share buttons send): every stream's link, no ping.
// The recap posted to Discord after a stream. A line whose fill-ins are all empty is left out.
const RECAP_MESSAGE = '🎬 Thanks for {duration} of stream!\n💬 {messages} messages from {chatters} people · 👀 peak {peak} watching\n🏆 Top chatters: {topChatters}\n🎁 Top gifters: {topGifters}\n❤️ {followers} new followers\n💎 Biggest gift: {biggest}';
const GOLIVE_CAPTION = '🔴 {name} is LIVE now!\n\n🎬 {title}\n\n{all}';

/** Every overlay/app option with its default. The dashboard renders its form from SCHEMA (public/dashboard). */
const DEFAULTS = {
  appearance: {
    theme: 'glass',
    showPlatform: true,
    showAvatar: true,
    avatarSize: 2,              // profile picture size in em (it sits in its own column)
    showBadges: true,
    showPronouns: false,
    showUsername: true,
    showMessage: true,
    showTimestamps: false,
    timeFormat: '12',
    font: 'Inter',
    fontSize: 20,
    fontWeight: 500,
    lineSpacing: 0.35,
    textColor: '#ffffff',
    nameColorMode: 'user',      // user | platform | custom
    nameColor: '#ffd36e',
    textShadow: true,
    useChatBubbles: true,
    bubbleColor: '#12121a',
    bubbleOpacity: 0.78,
    bubbleRadius: 14,
    accentBar: true,
    background: '#000000',
    opacity: 0,
    animation: 'slide',         // slide | fade | pop | none
    align: 'left',              // left | right
    emoteScale: 1.4,
    bigEmotes: true,
    maxMessages: 30,
    eventStyle: 'compact',      // compact (a chat line with the gift icon) | card (big highlighted card)
    showEventLabels: true,      // 'NEW FOLLOWER - on TikTok' label on alerts
    followStyle: 'card',        // card (like other alerts) | pill (small note)
  },
  translate: {
    enabled: false,             // a Translate button on each message in Live chat
    target: 'en',               // the language you read
    auto: false,                // translate every message in another language by itself
    overlay: true,              // show translations on the chat overlay (and the phone app) too
    singlish: true,             // read romanised Sinhala ("oyata kohomada") as Sinhala
  },
  chatTts: {
    enabled: false,             // the chat overlay reads chat messages aloud (the voice from Alerts > Read aloud)
    who: 'command',             // command (!say …) | supporters (people who gifted, subbed or cheered) | everyone
    command: '!say',
    minLength: 3,               // letters a message needs to be read
    maxLength: 150,             // longer ones are cut
    cooldown: 15,               // seconds before the same person is read again
    sayName: true,              // "Ann says: …"
    skipLinks: true,
    volume: 0.8,
  },
  alertMedia: {
    enabled: false,             // your own sounds and pictures for chosen alerts
    rules: [],                  // [{ id, when: tier|gift|kind, tier, gift, kind, platform, sound, image, volume, size }], first match wins
  },
  obsActions: {
    enabled: false,             // gifts and other alerts can switch scenes and show sources in OBS (obs-websocket)
    host: '127.0.0.1',
    port: 4455,                 // OBS > Tools > WebSocket Server Settings (the password is kept in advanced.obsPassword)
    rules: [],                  // [{ id, when: tier|kind|gift, tier, kind, gift, platform, do: scene|show|media, scene, source, seconds, back }]
  },
  general: {
    fadeMessages: false,        // messages disappear after hideAfter seconds
    hideAfter: 30,
    excludeCommands: true,
    ignoreChatters: 'StreamElements,Streamlabs,Nightbot,Fossabot,Moobot,Sery_Bot,BotRixOficial',
    blockedWords: '',
    scrollDirection: 'normal',  // normal (newest at bottom) | reversed (newest on top)
    groupConsecutiveMessages: true,
    groupStyle: 'tuck',         // tuck (own box under the picture) | merge (same box, one message per line)
    inlineChat: true,
    highlightMentions: true,
    mentionNames: '',
    imageEmbedPermissionLevel: 'vips', // broadcaster | mods | vips | subs | everyone | nobody
    showJoins: true,            // "X joined" notes in the chat (TikTok, Twitch)
    joinLifetime: 6,
    showLikes: true,            // TikTok likes in the chat
    uwuMode: false,
  },
  filters: {
    caps: false,                // too many capital letters
    capsPercent: 70,            // this share of the letters (%)
    capsMin: 12,                // only messages with at least this many letters
    capsAction: 'hide',         // hide | lower (show it in lower case)
    links: false,               // hide links, except to the sites below
    linksAllow: 'youtube.com, youtu.be, twitch.tv, kick.com, tiktok.com, clips.twitch.tv',
    repeats: false,             // the same message again within repeatWindow seconds folds into the first one (×3)
    repeatWindow: 30,
    newAccounts: false,         // hide Twitch accounts younger than newAccountDays
    newAccountDays: 7,
    exempt: 'vips',             // who the filters leave alone: nobody | subs | vips | mods (you always)
  },
  alerts: {
    placement: 'chat',          // chat | overlay (own browser source) | both
    duration: 6,                // seconds each alert stays on the alerts overlay
    gap: 0,                     // seconds of rest after an alert before the next one shows
    position: 'center',         // top | center | bottom of the alerts browser source
    size: 1,
    style: 'levelup',           // levelup | achievement | loot | arcade | combo | quest | cyber | gacha | roulette | crt | transmission | bounty | spotlight | neon | bubble
    animation: 'pop',           // (only the old Card style used it)
    showMessage: true,
    showAvatar: true,
    showLabel: true,            // "NEW SUBSCRIBER"
    showPlatform: true,         // "on Twitch"
    showHeadline: true,         // the theme's big word: "LEVEL UP!", "Epic drop"…
    headline: '',               // your own big word ('' = the theme's)
    showTimer: true,            // the bar that shows how long the alert stays
    colorMode: 'platform',      // platform | tier (by how big the alert is) | custom
    accent: '#8b5cf6',
    textColor: '#ffffff',
    font: '',                   // '' = the theme's own font
    sound: false,               // a short sound with each alert
    soundType: 'chime',         // chime | coin | levelup | arcade | soft | fanfare | sparkle
    tierSounds: false,          // a different sound for bigger alerts (by tier)
    soundCommon: 'same', soundRare: 'same', soundEpic: 'same', soundLegendary: 'same', // 'same' = the main sound
    volume: 0.6,
    readAloud: false,           // a voice reads the alert on the alerts overlay (made on this computer, offline)
    readWhat: 'message',        // message (only what they wrote) | full (who, what, then the message)
    readMin: 'all',             // all | rare | epic | legendary: the smallest alert that gets read
    ttsVoice: '',               // '' = the computer's default voice
    ttsRate: 1,                 // speed
    ttsVolume: 0.8,
    ttsMaxLength: 200,          // longer messages are cut (letters)
  },
  qna: {
    enabled: false,             // collect questions from the chats
    command: '!q',              // "!q your question"
    questionMarks: false,       // also any message that ends with "?"
    showFor: 0,                 // seconds a question stays on the Stage overlay (0 = until you hide it)
    position: 'bottom',         // top | center | bottom of the Stage overlay
    size: 1,
    accent: '#8b5cf6',
  },
  polls: {
    enabled: false,             // count votes (1, 2, 3… or !vote 2) from every chat
    showFor: 15,                // seconds the result stays on the Stage overlay after a poll ends (0 = until you hide it)
    showCounts: true,           // vote numbers next to the percentages
    hideVotes: true,            // keep "1", "2"… off the chat overlay while a poll is open
    position: 'top',            // top | center | bottom of the Stage overlay
    size: 1,
    accent: '#22d3ee',
  },
  giveaway: {
    enabled: false,             // let viewers join giveaways from every chat
    command: '!join',
    style: 'roulette',          // roulette (a strip of names that slows down on the winner) | gacha (a capsule that bursts open)
    position: 'center',         // top | center | bottom of the Stage overlay
    size: 1,
    accent: '#f59e0b',
  },
  screens: {
    enabled: false,             // the /screen overlay: Starting soon, Be right back and Thanks for watching
    startingTitle: 'Starting soon',
    startingText: 'Grab a drink and say hi in the chat',
    brbTitle: 'Be right back',
    brbText: 'Keep chatting, I can still read it',
    endingTitle: 'Thanks for watching',
    endingText: 'See you next stream',
    minutes: 5,                 // the countdown the panel starts with
    showCountdown: true,
    showChat: true,             // the chat, live, beside the title
    showAlerts: true,           // new alerts pop up, and the latest supporters are listed
    showSocials: true,
    socials: '',                // e.g. youtube.com/@you · twitch.tv/you
    background: 'aurora',       // aurora | grid | clear (your own OBS background shows through)
    accent: '#7c5cff',
    accent2: '#ff3d8b',
    textColor: '#ffffff',
    font: 'Inter',
  },
  viewers: {
    style: 'pill',              // pill | glass | neon | broadcast | minimal
    layout: 'row',              // line | row | column (one line, side by side and wrapping, or under each other)
    align: 'left',              // left | center | right
    showTotal: true,            // one number for every platform together
    totalLabel: 'watching',
    showPlatforms: true,        // a number for each platform
    youtube: true, twitch: true, kick: true, tiktok: true, facebook: true, // which platforms get their own number
    totalAll: true,             // the total still counts platforms whose own number is hidden
    numberFormat: 'full',       // full (1,234) | short (1.2K)
    showNames: false,           // "Twitch 120" instead of just the logo
    hideOffline: true,          // only platforms that are live right now
    showLiveDot: true,
    showShare: true,            // a bar split by how many watch on each platform
    animate: true,              // numbers roll to the new value
    font: 'Inter',
    fontSize: 28,
    textColor: '#ffffff',
    accent: '#ff2d55',
    background: '#0d0d14',
    bgOpacity: 0.78,
  },
  followers: {
    enabled: true,              // look follower counts up (off = no lookups at all)
    style: 'panel',             // panel | line | cards | neon | bars
    layout: 'row',              // line | row | column
    align: 'left',              // left | center | right
    showTitle: true,
    title: 'Follower goals',
    showTotal: false,           // every platform added up, as one extra goal
    showNames: false,           // platform names next to the logos
    hideEmpty: true,            // hide platforms whose number is not known yet
    youtube: true, twitch: true, kick: true, tiktok: true, facebook: true, // platforms to show
    showGoal: true,             // "436 / 500"
    goalStep: 100,              // automatic goals: the next multiple of this
    goalYoutube: 0, goalTwitch: 0, goalKick: 0, goalTiktok: 0, goalFacebook: 0, goalTotal: 0, // 0 = automatic
    showBar: true,              // a progress bar towards the goal
    showToGo: true,             // "64 to go"
    showPlus: true,             // "+3" pops up when followers come in
    celebrate: true,            // the goal flashes when it is reached
    animate: true,
    font: 'Bungee',
    fontSize: 34,
    textColor: '#ffffff',
    goalColor: '#ffe2bf',
    ink: '#4b2358',             // number outline, badges and the card edge
    barColor: '#a6ff94',
    outline: true,              // thick outline around the numbers
  },
  twitch: { messages: true, cheers: true, announcements: true, subs: true, giftSubs: true, raids: true, redemptions: true, watchStreaks: true, follows: true, joins: false, sharedChat: 'show', thirdPartyEmotes: true },
  youtube: { messages: true, superChats: true, superStickers: true, memberships: true, giftedMemberships: true, milestones: true, subscribers: true },
  kick: { messages: true, subs: true, giftSubs: true, hosts: true, rewards: true, kicksGifts: true, follows: true, thirdPartyEmotes: true },
  tiktok: { messages: true, joins: true, gifts: true, likes: true, follows: true, shares: false, subs: true, minGiftDiamonds: 0 },
  facebook: { messages: true },
  golive: {
    enabled: false,             // post a "going live" message when the stream starts
    trigger: 'youtube',         // youtube | twitch | kick | tiktok | facebook | any: which going live starts the post
    delay: 30,                  // seconds to wait first, so the other platforms (and Facebook's link) are up too
    name: '',                   // the name in the post ('' = the channel's name)
    message: GOLIVE_MESSAGE,
    linkYoutube: true, linkTwitch: true, linkKick: true, linkTiktok: true, linkFacebook: true, // listed under "Also live on"
    discordBotToken: '',        // your own Discord bot (it posts; Discord doesn't let apps post as you)
    discordTargets: [],         // where it posts: [{ server, channel, ping }] by name or ID, ping = '@everyone, @Role'
    caption: GOLIVE_CAPTION,    // the text the share buttons and the status picture use
    statusTheme: 'thumb',       // the status picture's background: thumb (the stream's thumbnail) | neon | sunset | ocean | mono
    statusHeadline: 'LIVE NOW',
    statusTitle: true,          // the stream title on the status picture
    statusHandles: true,        // each platform's channel name next to its logo
  },
  history: {
    enabled: true,              // keep who chatted, gifted and followed on this computer (recap, credits, badges, viewer card)
    firstBadge: true,           // "FIRST TIME" on someone's first message ever
    regularBadge: true,         // "10th stream" on a regular's first message of a stream
    regularFrom: 3,             // from which stream someone counts as a regular
    recapDiscord: false,        // post the recap to your go-live Discord channels when a stream ends
    recapMessage: RECAP_MESSAGE,
    creditsTitle: 'Thanks for watching!',
    creditsSpeed: 1,            // the credits roll's speed
    creditsChatters: true, creditsGifters: true, creditsFollowers: true, creditsSubs: true,
    creditsLoop: false,         // start again at the end (off = stays on the last screen)
  },
  advanced: { configVersion: 3, port: 8787, openDashboardOnStart: true, tiktokSignApiKey: '', facebookAccessToken: '', youtubeApiKey: '', obsPassword: '', welcomeSeen: false, overlaySeen: false, styleSeen: false },
  sources: [],
  templates: { chat: [null, null, null], alerts: [null, null, null], viewers: [null, null, null], followers: [null, null, null] },
};

/* ---------- saved looks: three slots for each overlay type ---------- */
// Which settings a saved look keeps. Lists that are about you rather than the look (bots, blocked words,
// your nicknames) and where alerts show stay as they are when a look is used.
const TEMPLATE_TYPES = { chat: ['appearance', 'general'], alerts: ['alerts'], viewers: ['viewers'], followers: ['followers'] };
const TEMPLATE_SKIP = { general: ['ignoreChatters', 'blockedWords', 'mentionNames'], alerts: ['placement'], followers: ['enabled'] };
const SLOTS = 3;

/** The parts of the current settings a look of this type keeps. */
function snapshot(type, s) {
  const values = {};
  for (const sec of TEMPLATE_TYPES[type]) {
    values[sec] = { ...s[sec] };
    for (const k of TEMPLATE_SKIP[sec] || []) delete values[sec][k];
  }
  return values;
}

/** Keeps saved looks well formed, whatever config.json holds: known keys, valid values, short names. */
function cleanTemplates(raw) {
  const out = structuredClone(DEFAULTS.templates);
  for (const type of Object.keys(TEMPLATE_TYPES)) {
    const list = Array.isArray(raw?.[type]) ? raw[type] : [];
    for (let i = 0; i < SLOTS; i++) {
      const t = list[i];
      if (!t || typeof t !== 'object' || !t.values || typeof t.values !== 'object') continue;
      const full = validate(merge(DEFAULTS, t.values));
      out[type][i] = { name: String(t.name || `Look ${i + 1}`).replace(/[\u0000-\u001f]/g, '').trim().slice(0, 40) || `Look ${i + 1}`, at: Number(t.at) || 0, values: snapshot(type, full) };
    }
  }
  return out;
}

const MAX_TEXT = 20000; // longest text setting (blocked words, ignored chatters, tokens)

/* What each setting may be, whatever sends it (the control panel, an imported style file, a hand-edited
   config.json or a script): numbers stay in the range the control panel offers, choices must be one of
   the real ones and colours must be #rrggbb. Anything else keeps the value from before. */
const RANGES = {
  appearance: { avatarSize: [1.2, 3.5], fontSize: [12, 48], fontWeight: [100, 900, true], lineSpacing: [0, 1.5], bubbleOpacity: [0, 1], bubbleRadius: [0, 28, true],
    opacity: [0, 1], emoteScale: [0.8, 3], maxMessages: [5, 80, true] },
  general: { hideAfter: [5, 300, true], joinLifetime: [2, 20, true] },
  alerts: { duration: [2, 20], gap: [0, 30], size: [0.6, 2], volume: [0, 1], ttsRate: [0.6, 1.8], ttsVolume: [0, 1], ttsMaxLength: [20, 300] },
  viewers: { fontSize: [14, 80], bgOpacity: [0, 1] },
  screens: { minutes: [1, 180, true] },
  followers: { fontSize: [16, 90], goalStep: [1, 1e6, true], goalYoutube: [0, 1e9, true], goalTwitch: [0, 1e9, true], goalKick: [0, 1e9, true],
    goalTiktok: [0, 1e9, true], goalFacebook: [0, 1e9, true], goalTotal: [0, 1e9, true] },
  tiktok: { minGiftDiamonds: [0, 100000, true] },
  qna: { showFor: [0, 300, true], size: [0.6, 2] },
  polls: { showFor: [0, 300, true], size: [0.6, 2] },
  giveaway: { size: [0.6, 2] },
  golive: { delay: [0, 600, true] },
  history: { regularFrom: [2, 100, true], creditsSpeed: [0.3, 4] },
  filters: { capsPercent: [40, 100, true], capsMin: [4, 100, true], repeatWindow: [5, 600, true], newAccountDays: [1, 365, true] },
  chatTts: { minLength: [0, 50, true], maxLength: [20, 300, true], cooldown: [0, 300, true], volume: [0, 1] },
  obsActions: { port: [1, 65535, true] },
};
const SOUND_TYPES = ['chime', 'coin', 'levelup', 'arcade', 'soft', 'fanfare', 'sparkle'];
const CHOICES = {
  appearance: { theme: ['glass', 'neon', 'minimal', 'soft', 'retro'], timeFormat: ['12', '24'], nameColorMode: ['user', 'platform', 'custom'],
    animation: ['slide', 'fade', 'pop', 'none'], align: ['left', 'right'], eventStyle: ['compact', 'card'], followStyle: ['card', 'pill'] },
  general: { scrollDirection: ['normal', 'reversed'], groupStyle: ['tuck', 'merge'], imageEmbedPermissionLevel: ['broadcaster', 'mods', 'vips', 'subs', 'everyone', 'nobody'] },
  alerts: { placement: ['chat', 'overlay', 'both'], position: ['top', 'center', 'bottom'], style: ['levelup', 'achievement', 'loot', 'arcade', 'combo', 'quest', 'cyber', 'gacha', 'roulette', 'crt', 'transmission', 'bounty', 'spotlight', 'neon', 'bubble'],
    animation: ['pop', 'slide', 'fade'], colorMode: ['platform', 'tier', 'custom'], soundType: SOUND_TYPES,
    soundCommon: ['same', ...SOUND_TYPES], soundRare: ['same', ...SOUND_TYPES], soundEpic: ['same', ...SOUND_TYPES], soundLegendary: ['same', ...SOUND_TYPES],
    readWhat: ['message', 'full'], readMin: ['all', 'rare', 'epic', 'legendary'] },
  translate: { target: ['en', 'si', 'ta', 'hi', 'ar', 'es', 'pt', 'fr', 'de', 'ru', 'tr', 'ja', 'ko', 'zh-CN', 'th', 'id', 'ms', 'tl'] },
  screens: { background: ['aurora', 'grid', 'clear'] },
  viewers: { style: ['pill', 'glass', 'neon', 'broadcast', 'minimal'], layout: ['line', 'row', 'column'], align: ['left', 'center', 'right'], numberFormat: ['full', 'short'] },
  followers: { style: ['panel', 'line', 'cards', 'neon', 'bars'], layout: ['line', 'row', 'column'], align: ['left', 'center', 'right'] },
  qna: { position: ['top', 'center', 'bottom'] },
  polls: { position: ['top', 'center', 'bottom'] },
  giveaway: { style: ['roulette', 'gacha'], position: ['top', 'center', 'bottom'] },
  twitch: { sharedChat: ['show', 'highlight', 'hide'] },
  filters: { capsAction: ['hide', 'lower'], exempt: ['nobody', 'subs', 'vips', 'mods'] },
  chatTts: { who: ['command', 'supporters', 'everyone'] },
  golive: { trigger: ['youtube', 'twitch', 'kick', 'tiktok', 'facebook', 'any'], statusTheme: ['thumb', 'neon', 'sunset', 'ocean', 'mono'] },
};
const COLOR = /^#[\da-f]{6}$/i;
const MEDIA_KINDS = ['follow', 'sub', 'giftsub', 'gift', 'cheer', 'superchat', 'supersticker', 'member', 'raid', 'redemption', 'powerup', 'share', 'milestone'];
const OBS_KINDS = ['follow', 'sub', 'giftsub', 'gift', 'cheer', 'superchat', 'supersticker', 'member', 'raid', 'redemption', 'powerup', 'milestone'];
// A Discord bot token is three dot-separated parts. One that doesn't look right keeps the one saved before.
const BOT_TOKEN = /^[\w-]{20,40}\.[\w-]{4,12}\.[\w-]{20,80}$/;
const GOLIVE_MAX = 1800; // Discord takes 2000 letters per message; leave room for the links
const MAX_TARGETS = 10;
/** A name typed by the user: no control characters, trimmed, not too long. */
const CHANNEL_LINK = /^(?:https?:\/\/)?(?:(?:www|ptb|canary)\.)?discord(?:app)?\.com\/channels\/(\d{15,25})\/\d{15,25}/i; // "Copy Link" on a channel
const plain = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const FONT = /^[\p{L}\p{N} _.-]{0,80}$/u; // a font name: letters, numbers, spaces (it ends up in CSS and a Google Fonts link)

/** Keeps every setting of s valid; prev holds the values to fall back to (the ones saved before). */
function validate(s, prev = DEFAULTS) {
  for (const [sec, keys] of Object.entries(RANGES)) {
    for (const [k, [min, max, whole]] of Object.entries(keys)) {
      let n = Math.min(max, Math.max(min, Number(s[sec][k])));
      if (whole) n = Math.round(n);
      s[sec][k] = Number.isFinite(n) ? n : prev[sec][k];
    }
  }
  for (const [sec, keys] of Object.entries(CHOICES)) {
    for (const [k, list] of Object.entries(keys)) if (!list.includes(s[sec][k])) s[sec][k] = list.includes(prev[sec][k]) ? prev[sec][k] : DEFAULTS[sec][k];
  }
  for (const sec of ['appearance', 'alerts', 'viewers', 'followers', 'screens']) {
    for (const [k, def] of Object.entries(DEFAULTS[sec])) {
      if (typeof def === 'string' && COLOR.test(def) && !COLOR.test(s[sec][k])) s[sec][k] = COLOR.test(prev[sec][k]) ? prev[sec][k] : def;
    }
    if (!FONT.test(s[sec].font)) s[sec].font = FONT.test(prev[sec].font) ? prev[sec].font : DEFAULTS[sec].font;
  }
  // break screens: one line each (they are shown big)
  for (const k of ['startingTitle', 'brbTitle', 'endingTitle']) s.screens[k] = plain(s.screens[k], 60);
  for (const k of ['startingText', 'brbText', 'endingText', 'socials']) s.screens[k] = plain(s.screens[k], 160);
  const g = s.golive;
  g.discordBotToken = String(g.discordBotToken).trim();
  if (g.discordBotToken && !BOT_TOKEN.test(g.discordBotToken)) g.discordBotToken = BOT_TOKEN.test(prev.golive.discordBotToken) ? prev.golive.discordBotToken : '';
  // Discord channels by name or ID; a pasted channel link fills in its server; rows without a server or channel are dropped
  g.discordTargets = (Array.isArray(g.discordTargets) ? g.discordTargets : [])
    .filter(t => t && typeof t === 'object')
    .map(t => ({ server: plain(t.server, 100), channel: plain(t.channel, 100).replace(/^#+\s*/, ''), ping: plain(t.ping, 200) }))
    .map(t => ({ ...t, server: t.server || (CHANNEL_LINK.exec(t.channel) || [])[1] || '' }))
    .filter(t => t.server && t.channel)
    .slice(0, MAX_TARGETS);
  g.name = plain(g.name, 80);
  g.statusHeadline = plain(g.statusHeadline, 30) || 'LIVE NOW';
  g.message = g.message.replace(/\r\n?/g, '\n').slice(0, GOLIVE_MAX);
  if (!g.message.trim()) g.message = GOLIVE_MESSAGE;
  s.history.recapMessage = s.history.recapMessage.replace(/\r\n?/g, '\n').slice(0, GOLIVE_MAX);
  if (!s.history.recapMessage.trim()) s.history.recapMessage = RECAP_MESSAGE;
  s.history.creditsTitle = plain(s.history.creditsTitle, 80);
  g.caption = g.caption.replace(/\r\n?/g, '\n').slice(0, GOLIVE_MAX);
  if (!g.caption.trim()) g.caption = GOLIVE_CAPTION;
  // Q&A: a one-word command like !q, and a #rrggbb colour
  const q = s.qna;
  q.command = plain(q.command, 20).split(' ')[0];
  if (!COLOR.test(q.accent)) q.accent = COLOR.test(prev.qna?.accent) ? prev.qna.accent : DEFAULTS.qna.accent;
  s.giveaway.command = plain(s.giveaway.command, 20).split(' ')[0] || '!join';
  if (!COLOR.test(s.giveaway.accent)) s.giveaway.accent = COLOR.test(prev.giveaway?.accent) ? prev.giveaway.accent : DEFAULTS.giveaway.accent;
  if (!COLOR.test(s.polls.accent)) s.polls.accent = COLOR.test(prev.polls?.accent) ? prev.polls.accent : DEFAULTS.polls.accent;
  s.chatTts.command = plain(s.chatTts.command, 20).split(' ')[0] || '!say';
  // your own alert sounds and pictures: well-formed rules that point at uploaded files (or nothing)
  const MEDIA_ID = /^[a-z0-9]{12}$/, num = (v, lo, hi, d) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
  s.alertMedia.rules = (Array.isArray(s.alertMedia.rules) ? s.alertMedia.rules : []).filter(r => r && typeof r === 'object').slice(0, 30).map((r, i) => ({
    id: /^[a-z0-9]{1,16}$/.test(r.id) ? r.id : `r${i}${Date.now().toString(36)}`,
    when: ['tier', 'gift', 'kind'].includes(r.when) ? r.when : 'tier',
    tier: ['common', 'rare', 'epic', 'legendary'].includes(r.tier) ? r.tier : 'legendary',
    gift: plain(r.gift, 60),
    kind: MEDIA_KINDS.includes(r.kind) ? r.kind : 'sub',
    platform: ['any', 'youtube', 'twitch', 'kick', 'tiktok', 'facebook'].includes(r.platform) ? r.platform : 'any',
    sound: MEDIA_ID.test(r.sound) ? r.sound : '',
    image: MEDIA_ID.test(r.image) ? r.image : '',
    video: r.video === true,                 // the picture is a WebM video
    volume: num(r.volume, 0, 1, 0.8),
    size: num(r.size, 0.3, 3, 1),
  }));
  // OBS actions: this computer or one on your network, and well-formed rules
  const oa = s.obsActions;
  oa.host = /^[a-z0-9.-]{1,100}$/i.test(String(oa.host).trim()) ? String(oa.host).trim() : '127.0.0.1';
  oa.rules = (Array.isArray(oa.rules) ? oa.rules : []).filter(r => r && typeof r === 'object').slice(0, 30).map((r, i) => ({
    id: /^[a-z0-9]{1,16}$/.test(r.id) ? r.id : `o${i}${Date.now().toString(36)}`,
    when: ['tier', 'gift', 'kind'].includes(r.when) ? r.when : 'tier',
    tier: ['common', 'rare', 'epic', 'legendary'].includes(r.tier) ? r.tier : 'legendary',
    gift: plain(r.gift, 60),
    kind: OBS_KINDS.includes(r.kind) ? r.kind : 'raid',
    platform: ['any', 'youtube', 'twitch', 'kick', 'tiktok', 'facebook'].includes(r.platform) ? r.platform : 'any',
    do: ['scene', 'show', 'media'].includes(r.do) ? r.do : 'scene',
    scene: plain(r.scene, 200),
    source: plain(r.source, 200),
    seconds: Math.min(120, Math.max(1, Math.round(Number(r.seconds) || 8))),
    back: r.back !== false,
  }));
  return s;
}

function merge(base, over) {
  if (Array.isArray(base)) return Array.isArray(over) ? over : base;
  if (base && typeof base === 'object') {
    const out = {};
    for (const k of Object.keys(base)) out[k] = over && k in over ? merge(base[k], over[k]) : base[k];
    return out;
  }
  if (over === undefined || over === null) return base;
  if (typeof base === 'number') { const n = Number(over); return Number.isFinite(n) ? n : base; }
  if (typeof base === 'boolean') return over === true || over === 'true';
  return typeof base === 'string' ? String(over).slice(0, MAX_TEXT) : over;
}

/** Values that must stay in range whatever was saved or sent. */
function clamp(s, prev = DEFAULTS) {
  const port = Math.trunc(s.advanced.port);
  if (!(port >= 1024 && port <= 65535)) s.advanced.port = DEFAULTS.advanced.port;
  else s.advanced.port = port;
  return validate(s, prev);
}

/** Brings configs from older versions up to date. */
function migrate(raw) {
  if (!raw || typeof raw !== 'object') return raw;
  const version = Number(raw.advanced?.configVersion) || 1;
  // 1.2 made alerts in chat calmer: older configs move from the big cards to the compact line once.
  if (version < 2 && raw.appearance) raw.appearance.eventStyle = 'compact';
  const g = raw.general;
  // Before 1.2, "hide after 0 seconds" meant "never hide"; now there is a separate switch.
  if (g && !('fadeMessages' in g)) {
    g.fadeMessages = Number(g.hideAfter) > 0;
    if (!g.fadeMessages) delete g.hideAfter;
  }
  // 1.6 retired the Banner, Card and Minimal alert styles: they become Level up, the new default.
  if (version < 3 && raw.alerts && ['banner', 'card', 'toast'].includes(raw.alerts.style)) raw.alerts.style = 'levelup';
  if (version < 3) { (raw.advanced ||= {}).configVersion = 3; migrated = true; }
  return raw;
}

let migrated = false;
let saveTimer = null;
let current = load();
if (migrated) save();

function load() {
  try {
    const s = clamp(merge(DEFAULTS, migrate(JSON.parse(fs.readFileSync(FILE, 'utf8')))));
    s.templates = cleanTemplates(s.templates);
    return s;
  }
  catch (e) { if (e.code !== 'ENOENT') log('settings', 'could not read config, using defaults:', e.message); return structuredClone(DEFAULTS); }
}

function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(writeNow, 250);
}

/** Writes a temporary file and swaps it in, so a crash or power cut never leaves half a config. Owner-only. */
function writeNow() {
  const data = JSON.stringify(current, null, 2);
  const tmp = `${FILE}.tmp`;
  try {
    fs.writeFileSync(tmp, data, { mode: 0o600 });
    fs.renameSync(tmp, FILE);
  } catch (e) {
    // Some antivirus tools briefly lock the file: fall back to writing it in place.
    try { fs.writeFileSync(FILE, data, { mode: 0o600 }); } catch (e2) { log('settings', 'save failed:', e2.message); }
    try { fs.rmSync(tmp, { force: true }); } catch { /* ignore */ }
  }
}

const get = () => current;

/** Deep-merges a partial update (unknown keys are dropped, types are coerced to the default's type). */
function update(patch) {
  // The panel sends the mask back when a token field wasn't really changed: keep the saved token then.
  // A key typed or pasted after the mask ("••••NEWKEY") is the new key. Real tokens and keys are plain ASCII,
  // so anything else is ignored.
  for (const [sec, keys] of Object.entries(SECRETS)) {
    const part = patch?.[sec];
    if (!part || typeof part !== 'object') continue;
    for (const k of keys) {
      if (typeof part[k] !== 'string') continue;
      const typed = part[k].replaceAll(MASK[0], '').trim();
      if (!typed && part[k].includes(MASK[0])) delete part[k];
      else if (/[^\x20-\x7e]/.test(typed)) delete part[k];
      else part[k] = typed;
    }
  }
  const templates = current.templates; // saved looks only change through template()
  if (patch && typeof patch === 'object') delete patch.templates;
  current = clamp(merge(DEFAULTS, merge(current, patch || {})), current);
  current.templates = templates;
  save();
  return current;
}

/**
 * Saved looks. action: save (the current look into the slot) | load (use it) | rename | delete.
 * Returns the settings, or throws with a message for the control panel.
 */
function template(action, type, slot, name) {
  if (!Object.hasOwn(TEMPLATE_TYPES, type)) throw new Error('Unknown overlay type.');
  const i = Math.trunc(Number(slot));
  if (!(i >= 0 && i < SLOTS)) throw new Error('Unknown slot.');
  const list = current.templates[type];
  const clean = n => String(n || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 40);
  if (action === 'save') {
    list[i] = { name: clean(name) || list[i]?.name || `Look ${i + 1}`, at: Date.now(), values: snapshot(type, current) };
  } else if (action === 'load') {
    if (!list[i]) throw new Error('This slot is empty.');
    return update(structuredClone(list[i].values));
  } else if (action === 'rename') {
    if (!list[i]) throw new Error('This slot is empty.');
    list[i].name = clean(name) || list[i].name;
  } else if (action === 'delete') {
    list[i] = null;
  } else throw new Error('Unknown action.');
  save();
  return current;
}

function reset(section) {
  if (section && Object.hasOwn(DEFAULTS, section) && section !== 'sources' && section !== 'templates') current[section] = structuredClone(DEFAULTS[section]);
  // a full reset is about the look: chats, keys, saved looks and the go-live post (with its links) stay
  else current = { ...structuredClone(DEFAULTS), sources: current.sources, advanced: current.advanced, templates: current.templates, golive: current.golive };
  save();
  return current;
}

/** Overlay-facing view: never leaks tokens to browser sources. */
function publicView(s = current) {
  const { advanced, sources, golive, ...rest } = s;
  return rest;
}

/** Control-panel view: everything, but a saved token shows as MASK (so the panel knows one is set). */
function panelView(s = current) {
  const out = { ...s };
  for (const [sec, keys] of Object.entries(SECRETS)) {
    out[sec] = { ...s[sec] };
    for (const k of keys) if (out[sec][k]) out[sec][k] = MASK;
  }
  return out;
}

module.exports = { DEFAULTS, FILE, MASK, GOLIVE_MESSAGE, GOLIVE_CAPTION, RECAP_MESSAGE, get, update, reset, save, template, publicView, panelView };
