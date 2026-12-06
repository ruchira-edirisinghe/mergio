'use strict';
/**
 * HTTP for the stream-info APIs: JSON or form bodies, any method, the answer's status kept. Kick sits behind
 * Cloudflare, which sometimes turns Node's own fetch away: then the same request goes through the system curl.
 */
const { execFile } = require('node:child_process');
const { UA, redact } = require('../util');

/** An error with the platform's own words in it (never a token). */
function apiError(status, body, fallback) {
  let msg = '';
  try {
    const j = typeof body === 'string' ? JSON.parse(body) : body;
    msg = j?.error?.message || j?.message || j?.error_description || (typeof j?.error === 'string' ? j.error : '') || '';
    if (Array.isArray(j?.error?.errors) && j.error.errors[0]?.reason && !msg) msg = j.error.errors[0].reason;
  } catch { /* not JSON */ }
  const e = new Error(redact(msg || fallback || `HTTP ${status}`).slice(0, 300));
  e.status = status;
  try { e.body = typeof body === 'string' ? JSON.parse(body) : body; } catch { e.body = null; }
  return e;
}

const blocked = (status, text) => status === 403 && /<html|cf-ray|just a moment|cloudflare/i.test(text || '');

/** body: an object (sent as JSON), { form: {...} } (sent as a form) or a Buffer with a type. */
function encode(body, type) {
  if (body === undefined) return { data: undefined, type: undefined };
  if (Buffer.isBuffer(body)) return { data: body, type: type || 'application/octet-stream' };
  if (body && body.form) return { data: new URLSearchParams(Object.entries(body.form).filter(([, v]) => v != null).map(([k, v]) => [k, String(v)])).toString(), type: 'application/x-www-form-urlencoded' };
  return { data: JSON.stringify(body), type: 'application/json' };
}

async function viaFetch(url, { method, headers, data, type, timeout }) {
  const res = await fetch(url, {
    method, body: data,
    headers: { 'User-Agent': UA, Accept: 'application/json', ...(type ? { 'Content-Type': type } : {}), ...headers },
    signal: AbortSignal.timeout(timeout),
  });
  return { status: res.status, text: await res.text() };
}

function viaCurl(url, { method, headers, data, type, timeout }) {
  return new Promise((resolve, reject) => {
    const args = ['-s', '-m', String(Math.ceil(timeout / 1000)), '-A', UA, '-X', method, '-H', 'Accept: application/json', '-w', '\n%{http_code}'];
    for (const [k, v] of Object.entries(headers)) args.push('-H', `${k}: ${v}`);
    if (type) args.push('-H', `Content-Type: ${type}`);
    // the body goes in through stdin, so tokens never show up in the list of running programs
    if (data !== undefined) args.push('--data-binary', '@-');
    args.push(url);
    const child = execFile(process.platform === 'win32' ? 'curl.exe' : 'curl', args, { maxBuffer: 8 * 1024 * 1024, windowsHide: true, encoding: 'utf8' }, (err, stdout) => {
      if (err) return reject(new Error(`Could not reach ${new URL(url).host}`));
      const i = stdout.lastIndexOf('\n');
      resolve({ status: Number(stdout.slice(i + 1)) || 0, text: stdout.slice(0, i) });
    });
    child.stdin.end(data === undefined ? '' : data);
  });
}

/**
 * request(url, { method, token, headers, body }) -> parsed JSON (or null for an empty answer).
 * Throws apiError with the platform's message for anything that isn't 2xx.
 */
async function request(url, { method = 'GET', token, headers = {}, body, type, timeout = 20000, curlFallback = false } = {}) {
  const enc = encode(body, type);
  const opts = { method, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers }, data: enc.data, type: enc.type, timeout };
  let r;
  try { r = await viaFetch(url, opts); } catch (e) { if (!curlFallback) throw new Error(`Could not reach ${new URL(url).host}: ${e.message}`); }
  if (curlFallback && (!r || blocked(r.status, r.text))) r = await viaCurl(url, opts);
  if (r.status < 200 || r.status >= 300) throw apiError(r.status, r.text);
  if (!r.text) return null;
  try { return JSON.parse(r.text); } catch { return null; }
}

module.exports = { request, apiError };
