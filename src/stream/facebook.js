'use strict';
/**
 * Facebook: changes the title and description of your Page's live video with the Page token you already gave
 * Mergio for reading comments (Settings → Accounts). Changing a live video also needs the publish_video
 * permission on that token; without it Facebook says so and the panel explains how to add it.
 */
const settings = require('../settings');
const { request } = require('./http');

const GRAPH = process.env.MERGIO_FACEBOOK_API || 'https://graph.facebook.com/v21.0';
const LIMITS = { title: 255, description: 5000 };

const token = () => settings.get().advanced.facebookAccessToken;
const graph = (pathq, opts = {}) => {
  const t = token();
  if (!t) throw Object.assign(new Error('Add your Facebook Page token in Settings → Accounts first.'), { signedOut: true });
  return request(`${GRAPH}${pathq}`, { ...opts, token: t });
};

/** The Page the token belongs to. */
async function page() {
  const p = await graph('/me?fields=id,name,picture');
  return { id: p.id, name: p.name || '', login: '', picture: p.picture?.data?.url || '' };
}

/** The Page's live video: the one that's live, else one that is set up but not live yet. */
async function findVideo() {
  const p = await page();
  const status = encodeURIComponent(JSON.stringify(['LIVE', 'UNPUBLISHED', 'SCHEDULED_UNPUBLISHED', 'SCHEDULED_LIVE']));
  const list = (await graph(`/${encodeURIComponent(p.id)}/live_videos?fields=id,title,description,status&broadcast_status=${status}&limit=10`)).data || [];
  return list.find(v => v.status === 'LIVE') || list[0] || null;
}

async function current() {
  const v = await findVideo();
  return v ? { video: { id: v.id, status: v.status }, title: v.title || '', description: v.description || '' } : { video: null };
}

async function apply(info) {
  const v = await findVideo();
  if (!v) throw new Error('No Facebook live video to change: go live (or set one up) on your Page first.');
  const form = {};
  if (info.title !== undefined && String(info.title).trim()) form.title = String(info.title).slice(0, LIMITS.title);
  if (info.description !== undefined) form.description = String(info.description).slice(0, LIMITS.description);
  if (!Object.keys(form).length) return { ok: true, warnings: [] };
  try { await graph(`/${encodeURIComponent(v.id)}`, { method: 'POST', body: { form } }); }
  catch (e) {
    if (e.status === 403 || /permission|publish_video|\(#200\)|\(#10\)/i.test(e.message)) throw new Error('Your Page token can read comments but can’t change the live video. Add the publish_video permission to it (Settings → Help → Facebook token guide), then paste the new token.');
    throw e;
  }
  return { ok: true, warnings: [] };
}

const connected = () => !!token();

module.exports = { id: 'facebook', LIMITS, page, current, apply, connected };
