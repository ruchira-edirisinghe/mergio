/* Your own alert sounds and pictures: files you upload in the control panel, kept in the data folder
 * (DATA_DIR/media) and served to the alerts overlay at /media/<id>. Only real sound and picture files
 * get in: the type must be on the list and the first bytes must match it. */
const fs = require('node:fs');
const path = require('node:path');
const { randomBytes } = require('node:crypto');
const { DATA_DIR } = require('./util');

const DIR = path.join(DATA_DIR, 'media');
const INDEX = path.join(DIR, 'index.json');
const MAX_FILE = 8 * 1024 * 1024;
const MAX_FILES = 60;
const ID = /^[a-z0-9]{12}$/;

// type -> [extension, kind, does the start of the file look right]
const TYPES = {
  'audio/mpeg': ['mp3', 'sound', b => b.slice(0, 3).toString('latin1') === 'ID3' || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0)],
  'audio/wav': ['wav', 'sound', b => b.slice(0, 4).toString('latin1') === 'RIFF' && b.slice(8, 12).toString('latin1') === 'WAVE'],
  'audio/ogg': ['ogg', 'sound', b => b.slice(0, 4).toString('latin1') === 'OggS'],
  'image/gif': ['gif', 'image', b => b.slice(0, 4).toString('latin1') === 'GIF8'],
  'image/png': ['png', 'image', b => b.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))],
  'image/webp': ['webp', 'image', b => b.slice(0, 4).toString('latin1') === 'RIFF' && b.slice(8, 12).toString('latin1') === 'WEBP'],
  'image/jpeg': ['jpg', 'image', b => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff],
  'video/webm': ['webm', 'image', b => b.slice(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]))],
};
const ALIAS = { 'audio/mp3': 'audio/mpeg', 'audio/x-wav': 'audio/wav', 'audio/wave': 'audio/wav', 'audio/vnd.wave': 'audio/wav', 'image/jpg': 'image/jpeg' };

function list() {
  try { const j = JSON.parse(fs.readFileSync(INDEX, 'utf8')); return Array.isArray(j) ? j.filter(x => ID.test(x?.id) && TYPES[x.type]) : []; } catch { return []; }
}
function save(items) {
  fs.mkdirSync(DIR, { recursive: true });
  fs.writeFileSync(INDEX, JSON.stringify(items, null, 2));
}
const fileOf = it => path.join(DIR, `${it.id}.${TYPES[it.type][0]}`);
const cleanName = s => String(s || '').replace(/[\u0000-\u001f\u007f]/g, '').replace(/\.[a-z0-9]{2,4}$/i, '').trim().slice(0, 60) || 'Untitled';

/** Keeps an uploaded file. Throws a plain-words error when it isn't a sound or picture Mergio can use. */
function add(buf, rawType, name) {
  const type = ALIAS[rawType] || rawType;
  const t = TYPES[type];
  if (!t) throw new Error('Use an MP3, WAV or OGG sound, or a GIF, PNG, WebP, JPG or WebM picture.');
  if (!buf.length) throw new Error('That file is empty.');
  if (buf.length > MAX_FILE) throw new Error('That file is too big (8 MB at most).');
  if (!t[2](buf)) throw new Error('That file doesn’t look like the type it says it is.');
  const items = list();
  if (items.length >= MAX_FILES) throw new Error(`You can keep ${MAX_FILES} files. Delete one first.`);
  const it = { id: randomBytes(9).toString('base64url').toLowerCase().replace(/[^a-z0-9]/g, '0').slice(0, 12), type, kind: t[1], name: cleanName(name), size: buf.length, at: Date.now() };
  fs.mkdirSync(DIR, { recursive: true });
  fs.writeFileSync(fileOf(it), buf);
  items.push(it);
  save(items);
  return it;
}

function remove(id) {
  const items = list();
  const it = items.find(x => x.id === id);
  if (!it) return false;
  try { fs.unlinkSync(fileOf(it)); } catch { /* already gone */ }
  save(items.filter(x => x.id !== id));
  return true;
}

/** The file for /media/<id>: { buf, type } or null. */
function file(id) {
  if (!ID.test(id)) return null;
  const it = list().find(x => x.id === id);
  if (!it) return null;
  try { return { buf: fs.readFileSync(fileOf(it)), type: it.type }; } catch { return null; }
}

module.exports = { list, add, remove, file, MAX_FILE, TYPES, ID };
