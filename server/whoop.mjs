import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { whoopClient, WhoopError } from './whoop-client.mjs';

const hash = (v) => createHash('sha256').update(v).digest('hex');
const nonce = () => randomBytes(32).toString('base64url');
const sessionSeconds = 90 * 86400;
const stateSeconds = 600;
const sessionCookie = '__Host-daymark-whoop';
const stateCookie = '__Host-daymark-whoop-flow';

function config(env, base) {
  const origin = env.WHOOP_ORIGIN || env.PUBLIC_ORIGIN;
  const clientId = env.WHOOP_CLIENT_ID;
  const secret = env.WHOOP_CLIENT_SECRET;
  const key = Buffer.from(env.WHOOP_ENCRYPTION_KEY || '', 'base64');
  const file = env.WHOOP_DB || '.daymark/whoop.db';
  if (
    !clientId?.trim() || !secret?.trim() || !origin?.startsWith('https://') ||
    !URL.canParse(origin) || new URL(origin).origin !== origin ||
    !/^\/(?:[\w.~-]+\/)*$/.test(base) || new URL(base, origin).pathname !== base ||
    key.length !== 32 || key.toString('base64') !== env.WHOOP_ENCRYPTION_KEY ||
    resolve(file) === resolve(env.CIRCLE_DB || '.daymark/circle.db')
  ) return;
  return { origin, clientId, secret, key, file, redirect: origin + base + 'api/whoop/callback' };
}

// Session keys are hashes of random browser cookies. Bind ciphertext to that
// session so swapping encrypted rows cannot exchange two browsers' grants.
function vault({ file, key }) {
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(file);
  try {
    if (file !== ':memory:') chmodSync(file, 0o600);
    db.exec(`PRAGMA secure_delete=ON; PRAGMA busy_timeout=3000;
      CREATE TABLE IF NOT EXISTS grants(id TEXT PRIMARY KEY, sealed BLOB NOT NULL, expires INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS expires_at ON grants(expires);`);
  } catch (err) {
    db.close();
    throw err;
  }
  return {
    get(id, now) {
      const row = db.prepare('SELECT sealed FROM grants WHERE id=? AND expires>?').get(id, now);
      if (!row) return;
      const data = row.sealed;
      const cipher = createDecipheriv('aes-256-gcm', key, data.subarray(0, 12));
      cipher.setAAD(Buffer.from(id));
      cipher.setAuthTag(data.subarray(12, 28));
      return JSON.parse(Buffer.concat([cipher.update(data.subarray(28)), cipher.final()]).toString());
    },
    save(id, tokens, expires) {
      const iv = randomBytes(12);
      const cipher = createCipheriv('aes-256-gcm', key, iv);
      cipher.setAAD(Buffer.from(id));
      const encrypted = Buffer.concat([cipher.update(JSON.stringify(tokens)), cipher.final()]);
      const data = Buffer.concat([iv, cipher.getAuthTag(), encrypted]);
      if (expires) db.prepare('INSERT INTO grants VALUES(?,?,?)').run(id, data, expires);
      else db.prepare('UPDATE grants SET sealed=? WHERE id=?').run(data, id);
    },
    remove: (id) => db.prepare('DELETE FROM grants WHERE id=?').run(id),
    clean: (now) => db.prepare('DELETE FROM grants WHERE expires<=?').run(now),
    close: () => db.close(),
  };
}

function cookie(req, name) {
  const value = req.headers.cookie?.split(/; */).find((v) => v.startsWith(name + '='))?.slice(name.length + 1);
  return value && /^[\w-]{43}$/.test(value) ? hash(value) : undefined;
}
function setCookie(res, name, value = '') {
  const flow = name === stateCookie;
  const age = value ? (flow ? stateSeconds : sessionSeconds) : 0;
  res.appendHeader('Set-Cookie',
    `${name}=${value}; Path=/; Secure; HttpOnly; SameSite=${flow ? 'Lax' : 'Strict'}; Max-Age=${age}`);
}

async function actionOf(req, origin) {
  const { host, origin: from, 'sec-fetch-site': site } = req.headers;
  const local = !origin && /^(localhost|127\.0\.0\.1|\[::1\])(:[0-9]+)?$/.test(host) && from === 'http://' + host;
  if (
    (origin && origin !== from) || (!local && from !== 'https://' + host) ||
    (site && site !== 'same-origin')
  ) throw new WhoopError(403, 'forbidden');
  if (req.method !== 'POST' || !/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers['content-type']))
    throw new WhoopError(405, 'bad_request');
  let text = '';
  req.setEncoding('utf8');
  for await (const part of req) {
    text += part;
    if (Buffer.byteLength(text) > 1024) throw new WhoopError(413, 'bad_request');
  }
  try {
    const body = JSON.parse(text);
    if (body && Object.keys(body).length === 1 && ['status', 'connect', 'sync', 'disconnect'].includes(body.action))
      return body.action;
  } catch {}
  throw new WhoopError(400, 'bad_request');
}

export function whoop(base = '/', { env = process.env, fetch = globalThis.fetch, now = Date.now } = {}) {
  const route = base + 'api/whoop';
  const settings = config(env, base);
  const client = settings && whoopClient({ ...settings, fetch, now });
  const pending = new Map();
  const syncing = new Map();
  let store;
  let lastSweep = -Infinity;
  const open = () => store ??= vault(settings);

  function clean() {
    const time = now();
    for (const [key, flow] of pending) if (flow.expires <= time) pending.delete(key);
    if (!settings || time - lastSweep < 3600000) return;
    lastSweep = time;
    try {
      if (store || existsSync(settings.file)) open().clean(time);
    } catch {
      // An inaccessible optional vault must not stop the rest of Daymark.
      console.warn('WHOOP session cleanup failed. Check private storage permissions.');
    }
  }

  async function callback(req, res, flowId) {
    const finish = (outcome) => res.writeHead(303, { Location: base + '#/health?whoop=' + outcome }).end();
    const flow = pending.get(flowId);
    if (!flow || flow.used || req.method !== 'GET' || 'https://' + req.headers.host !== settings.origin)
      return finish('error');
    flow.used = true;
    setCookie(res, stateCookie);
    try {
      const params = new URL(req.url, settings.origin).searchParams;
      if (
        flow.expires <= now() || params.has('error') || params.get('state') !== flow.state ||
        params.getAll('state').length !== 1 || params.getAll('code').length !== 1 || !params.get('code')
      ) return finish('error');
      const tokens = await client.redeem(params.get('code'));
      const value = nonce();
      try {
        if (!pending.has(flowId) || flow.expires <= now() || res.destroyed) throw Error();
        open().save(hash(value), tokens, now() + sessionSeconds * 1000);
      } catch {
        await client.revoke(tokens);
        return finish('error');
      }
      setCookie(res, sessionCookie, value);
      return finish('connected');
    } catch {
      return finish('error');
    } finally {
      pending.delete(flowId);
    }
  }

  async function act(action, res, flowId, id) {
    if (!settings) {
      if (action === 'status') return { configured: false, connected: false };
      throw new WhoopError(503, 'not_configured');
    }
    if (action === 'disconnect') {
      pending.delete(flowId);
      // Wait for any rotated credentials, then delete before calling WHOOP.
      if (syncing.has(id)) await syncing.get(id).catch(() => {});
      let tokens;
      if (id) {
        const db = open();
        try {
          tokens = db.get(id, now());
        } catch {
          // Even an unreadable grant can be erased. Report revocation as unconfirmed.
        }
        db.remove(id);
      }
      setCookie(res, stateCookie);
      setCookie(res, sessionCookie);
      return { connected: false, revoked: tokens ? await client.revoke(tokens) : false };
    }
    const tokens = id && open().get(id, now());
    if (action === 'status') return { configured: true, connected: !!tokens };
    if (action === 'connect') {
      if (tokens) throw new WhoopError(409, 'already_connected');
      pending.delete(flowId);
      if (pending.size >= 1024) throw new WhoopError(429, 'rate_limited');
      open(); // Fail before asking for consent if the private store is unavailable.
      const value = nonce();
      const state = randomBytes(6).toString('base64url'); // WHOOP requires eight characters.
      pending.set(hash(value), { state, expires: now() + stateSeconds * 1000 });
      setCookie(res, stateCookie, value);
      return { url: client.authorize(state) };
    }
    if (!tokens) throw new WhoopError(401, 'not_connected');
    // Concurrent tabs must not spend the same rotating refresh token twice.
    if (syncing.has(id)) return syncing.get(id);
    const result = client.sync(tokens, (rotated) => open().save(id, rotated))
      .catch((err) => {
        if (err instanceof WhoopError && err.status === 401) open().remove(id);
        throw err;
      })
      .finally(() => syncing.delete(id));
    syncing.set(id, result);
    return result;
  }

  async function handle(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    const flowId = cookie(req, stateCookie);
    if (req.url.split('?')[0] === route + '/callback') return callback(req, res, flowId);
    res.setHeader('Content-Type', 'application/json');
    const send = (status, data) => res.writeHead(status).end(JSON.stringify(data));
    try {
      if (req.url !== route) return send(404, { error: 'bad_request' });
      const action = await actionOf(req, settings?.origin);
      const result = await act(action, res, flowId, cookie(req, sessionCookie));
      return send(200, result);
    } catch (err) {
      if (err instanceof WhoopError) return send(err.status, { error: err.message });
      return send(503, { error: 'unavailable' });
    }
  }

  return { handle, clean, close: () => { pending.clear(); store?.close(); } };
}
