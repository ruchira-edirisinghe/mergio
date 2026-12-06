'use strict';
/**
 * The end-of-stream recap: the numbers from the stream history in words, posted by your go-live Discord bot
 * when a stream ends (if you turn it on), or by hand from the Recap page.
 */
const settings = require('./settings');
const discord = require('./discord');
const history = require('./history');
const { log } = require('./util');

const NAMES = { youtube: 'YouTube', twitch: 'Twitch', kick: 'Kick', tiktok: 'TikTok', facebook: 'Facebook' };

/** 8040000 -> "2h 14m" */
function duration(ms) {
  const m = Math.max(1, Math.round(ms / 60000));
  const h = Math.floor(m / 60);
  return h ? `${h}h ${m % 60}m` : `${m}m`;
}

/** Fill-ins for the recap message. */
function vars(s) {
  const list = (arr, fmt) => arr.slice(0, 3).map(fmt).join(', ');
  return {
    duration: duration(s.duration),
    messages: s.messages.toLocaleString('en-US'),
    chatters: s.chatterCount.toLocaleString('en-US'),
    peak: s.peakTotal ? s.peakTotal.toLocaleString('en-US') : '',
    peaks: Object.entries(s.peaks).filter(([, n]) => n).map(([p, n]) => `${NAMES[p] || p} ${n.toLocaleString('en-US')}`).join(' · '),
    topChatters: list(s.topChatters, x => `${x.name} (${x.count})`),
    topGifters: list(s.topGifters, x => x.name),
    followers: s.followers.length ? String(s.followers.length) : '',
    subs: s.subs.length ? String(s.subs.length) : '',
    biggest: s.biggest ? `${s.biggest.name}${s.biggest.what ? ` (${s.biggest.what})` : ''}` : '',
    firstTimers: s.firstTimers.length ? String(s.firstTimers.length) : '',
  };
}

/** Like the go-live post: a line whose fill-ins are all empty is left out. */
function render(template, v) {
  const out = [];
  for (const line of String(template).split('\n')) {
    const keys = [...line.matchAll(/\{(\w+)\}/g)].map(m => m[1]).filter(k => Object.hasOwn(v, k));
    if (keys.length && keys.every(k => !v[k])) continue;
    out.push(line.replace(/\{(\w+)\}/g, (m, k) => (Object.hasOwn(v, k) ? v[k] : m)));
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, 2000);
}

const textFor = s => render(settings.get().history.recapMessage, vars(s));

/** Posts a recap to the go-live Discord channels (no pings). */
async function post(s) {
  const g = settings.get().golive;
  if (!g.discordBotToken || !g.discordTargets.length) throw new Error('Set up your Discord bot and channels on the Go-live post page first.');
  const found = await discord.resolve(g.discordBotToken, g.discordTargets);
  const text = textFor(s);
  return Promise.all(found.map(r => (r.ok ? discord.send(g.discordBotToken, r, text, { test: true }) : { label: r.label, ok: false, error: r.error })));
}

function start() {
  history.events.on('end', s => {
    if (!settings.get().history.recapDiscord) return;
    post(s).then(r => log('recap', `posted the recap: ${r.map(x => `${x.label} ${x.ok ? 'ok' : x.error}`).join(', ')}`)).catch(e => log('recap', `could not post the recap: ${e.message}`));
  });
}

module.exports = { start, post, textFor, vars, render, duration };
