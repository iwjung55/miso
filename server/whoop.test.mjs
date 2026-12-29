import { expect, it, onTestFinished } from 'vitest';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer, request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { whoop } from './whoop.mjs';

const origin = 'https://my.example';
const path = '/daymark/api/whoop';
const minute = 60_000;
const day = 1440 * minute;
const wake = Date.parse('2026-12-19T08:00:00Z');
const sleep = (n, end = wake - n * day) => ({
  id: 'a1163c40-dcb9-4e14-ac3d-' + String(n).padStart(12, '0'),
  user_id: 12345, nap: false, score_state: 'SCORED',
  start: new Date(end - 480 * minute).toISOString(),
  end: new Date(end).toISOString(),
  score: {
    sleep_performance_percentage: 89,
    stage_summary: {
      total_in_bed_time_milli: 480 * minute,
      total_awake_time_milli: 30 * minute,
      total_light_sleep_time_milli: 260 * minute,
      total_slow_wave_sleep_time_milli: 80 * minute,
      total_rem_sleep_time_milli: 110 * minute,
    },
    sleep_needed: {
      baseline_milli: 480 * minute, need_from_sleep_debt_milli: 30 * minute,
      need_from_recent_strain_milli: 10 * minute, need_from_recent_nap_milli: -15 * minute,
    },
  },
});

async function fixture(overrides = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'daymark-whoop-'));
  const env = {
    WHOOP_ORIGIN: origin, WHOOP_CLIENT_ID: 'client', WHOOP_CLIENT_SECRET: 'test-client-secret',
    WHOOP_ENCRYPTION_KEY: randomBytes(32).toString('base64'), WHOOP_DB: join(dir, 'test.db'),
    ...overrides,
  };
  const calls = [], failures = [];
  let now = wake + 60 * minute;
  async function fakeFetch(input, init) {
    const req = new Request(input, init);
    const { pathname, searchParams } = new URL(req.url);
    const page = searchParams.get('nextToken');
    const form = Object.fromEntries(new URLSearchParams(await req.text()));
    calls.push({ pathname, page, form, method: req.method, auth: req.headers.get('authorization') });
    if (failures.length) return failures.shift();
    if (pathname === '/oauth/oauth2/token') {
      const version = form.grant_type === 'refresh_token' ? 2 : 1;
      return Response.json({
        access_token: 'private-access-' + version, refresh_token: 'private-refresh-' + version,
        expires_in: 3600, token_type: 'bearer',
      });
    }
    if (pathname === '/developer/v2/user/access') return new Response(null, { status: 204 });
    if (pathname === '/developer/v2/activity/sleep') {
      if (page === 'older') return Response.json({ records: Array.from({ length: 14 }, (_, n) => sleep(n + 1)) });
      return Response.json({
        records: [
          sleep(22, now + minute),
          { ...sleep(21, now), end: null },
          { ...sleep(20, wake + minute), nap: true },
          sleep(0),
        ],
        next_token: 'older',
      });
    }
    if (pathname === '/developer/v2/recovery') {
      const score = (n, value) => ({ sleep_id: sleep(n).id, score_state: 'SCORED', score: { recovery_score: value } });
      if (page === 'more') return Response.json({ records: [score(0, 81)] });
      const calibrating = score(2, 75);
      calibrating.score.user_calibrating = true;
      return Response.json({ records: [calibrating, score(1, 42)], next_token: 'more' });
    }
    throw new Error('Unexpected WHOOP request ' + pathname);
  }
  const open = () => whoop('/daymark/', { env, fetch: fakeFetch, now: () => now });
  let api = open();
  const server = createServer((req, res) => api.handle(req, res));
  onTestFinished(async () => {
    await new Promise((resolve) => server.close(resolve));
    api.close();
    rmSync(dir, { recursive: true, force: true });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));

  // Use a loopback socket with the public Host header. Never follow the OAuth redirect.
  function send(suffix, headers, body) {
    const options = {
      hostname: '127.0.0.1', port: server.address().port, path: path + suffix,
      method: body ? 'POST' : 'GET', headers: { host: 'my.example', ...headers },
    };
    return new Promise((resolve, reject) => {
      request(options, (res) => {
        let text = '';
        res.setEncoding('utf8').on('data', (part) => (text += part)).on('error', reject);
        res.on('end', () => resolve({
          status: res.statusCode, headers: res.headers, cookies: res.headers['set-cookie'] || [], text,
        }));
      }).on('error', reject).end(body);
    });
  }
  const post = (action, cookie = '', headers = {}) =>
    send('', { origin, cookie, 'content-type': 'application/json', ...headers }, JSON.stringify({ action }));
  const callback = (state, cookie) =>
    send('/callback?' + new URLSearchParams({ state, code: 'test-code' }), { cookie });
  async function start() {
    const response = await post('connect');
    expect(response.status).toBe(200);
    const url = new URL(JSON.parse(response.text).url);
    const state = url.searchParams.get('state');
    expect(state).toHaveLength(8);
    return { url, state, cookie: response.cookies[0].split(';')[0], header: response.cookies[0] };
  }
  async function connect() {
    const { state, cookie, url, header } = await start();
    const result = await callback(state, cookie);
    expect(result.headers.location).toBe('/daymark/#/health?whoop=connected');
    const cleared = result.cookies.find((c) => c.startsWith(cookie.split('=')[0] + '='));
    expect(cleared).toMatch(/Max-Age=0/i);
    const session = result.cookies.find((c) => c !== cleared);
    return { result, url, header, cookie, session, auth: session.split(';')[0] };
  }
  return {
    start, callback, post, connect, calls, env, failures,
    restart() { api.close(); api = open(); },
    advance(ms) { now += ms; },
  };
}

it('reports missing credentials without starting an OAuth flow', async () => {
  const { post, calls } = await fixture({ WHOOP_CLIENT_SECRET: '' });
  expect(JSON.parse((await post('status')).text)).toMatchObject({ configured: false, connected: false });
  expect((await post('connect')).status).toBe(503);
  expect(calls).toHaveLength(0);
});

it('rejects foreign origins, mismatched hosts and cross-browser OAuth callbacks before token exchange', async () => {
  const { post, start, callback, calls } = await fixture();
  expect((await post('connect', '', { origin: 'https://other.example' })).status).toBe(403);
  expect((await post('connect', '', { host: 'other.example' })).status).toBe(403);
  const a = await start(), b = await start();
  expect(a.state).not.toBe(b.state);
  for (const cookie of ['', b.cookie]) {
    const result = await callback(a.state, cookie);
    expect(result.headers.location).toBe('/daymark/#/health?whoop=error');
  }
  expect(calls).toHaveLength(0);
});

it('expires unused consent links and rejects replay after successful authorization', async () => {
  const { start, callback, connect, advance, calls } = await fixture();
  const a = await start();
  advance(11 * minute);
  expect((await callback(a.state, a.cookie)).headers.location).toBe('/daymark/#/health?whoop=error');
  expect(calls).toHaveLength(0);
  const { url, cookie } = await connect();
  const replay = await callback(url.searchParams.get('state'), cookie);
  expect(replay.headers.location).toBe('/daymark/#/health?whoop=error');
  expect(calls).toHaveLength(1);
});

it('exchanges the code on the server and persists only an isolated, encrypted connection', async () => {
  const { connect, calls, env, post, restart } = await fixture();
  const { url, cookie, header, session, result, auth } = await connect();
  expect(url.origin + url.pathname).toBe('https://api.prod.whoop.com/oauth/oauth2/auth');
  expect(url.searchParams.get('redirect_uri')).toBe(origin + path + '/callback');
  expect(url.searchParams.get('client_id')).toBe('client');
  expect(url.searchParams.get('scope').split(' ')).toEqual(expect.arrayContaining(['read:sleep', 'read:recovery', 'offline']));
  expect(result.headers['cache-control']).toBe('no-store');
  expect(result.headers['referrer-policy']).toBe('no-referrer');
  expect(header).toMatch(/SameSite=Lax/i);
  expect(session).toMatch(/SameSite=Strict/i);
  for (const value of [header, session]) {
    expect(value).toMatch(/;\s*Secure\b/i);
    expect(value).toMatch(/;\s*HttpOnly\b/i);
    expect(value).not.toMatch(/;\s*Domain=/i);
  }
  expect(calls[0]).toMatchObject({
    method: 'POST', pathname: '/oauth/oauth2/token',
    form: { grant_type: 'authorization_code', code: 'test-code', redirect_uri: origin + path + '/callback' },
  });
  restart();
  const status = await post('status', auth);
  expect(JSON.parse(status.text)).toMatchObject({ configured: true, connected: true });
  expect(JSON.parse((await post('status')).text).connected).toBe(false);
  expect((await post('sync', cookie)).status).toBe(401);
  for (const value of [url.href, JSON.stringify(result), status.text, readFileSync(env.WHOOP_DB, 'latin1')])
    expect(value).not.toMatch(/test-client-secret|private-access|private-refresh/);
});

it('pages sleep and recovery independently and returns only 14 completed main sleeps joined by sleep ID', async () => {
  const { connect, post } = await fixture();
  const { auth } = await connect();
  const result = await post('sync', auth);
  expect(result.status).toBe(200);
  const { nights } = JSON.parse(result.text);
  expect(nights.map((n) => n.id)).toEqual(Array.from({ length: 14 }, (_, n) => sleep(n).id));
  expect(nights[0]).toEqual({
    id: sleep(0).id, wakeAt: wake, asleepMin: 450, performance: 89, needMin: 505, recovery: 81,
  });
  expect(nights[1].recovery).toBe(42);
  expect(nights[2].recovery).toBeUndefined();
});

it('rotates expired credentials and revokes the refreshed connection on disconnect', async () => {
  const { connect, post, calls, advance, restart } = await fixture();
  const { auth } = await connect();
  advance(61 * minute);
  expect((await post('sync', auth)).status).toBe(200);
  expect(calls[1].form).toMatchObject({ grant_type: 'refresh_token', refresh_token: 'private-refresh-1' });
  expect(calls.slice(2).every((call) => call.auth === 'Bearer private-access-2')).toBe(true);
  restart();
  expect(JSON.parse((await post('disconnect', auth)).text)).toMatchObject({ connected: false, revoked: true });
  expect(calls.at(-1)).toMatchObject({
    method: 'DELETE', pathname: '/developer/v2/user/access', auth: 'Bearer private-access-2',
  });
  expect(JSON.parse((await post('status', auth)).text).connected).toBe(false);
  expect((await post('sync', auth)).status).toBe(401);
});

it('keeps the connection on throttling but removes it locally even when WHOOP cannot revoke it', async () => {
  const { connect, post, failures, restart } = await fixture();
  const { auth } = await connect();
  failures.push(new Response('provider details', { status: 429 }), new Response(null, { status: 503 }));
  const sync = await post('sync', auth);
  expect(sync.status).toBe(429);
  expect(sync.text).not.toContain('provider details');
  expect(JSON.parse((await post('status', auth)).text).connected).toBe(true);
  expect(JSON.parse((await post('disconnect', auth)).text)).toMatchObject({ connected: false, revoked: false });
  restart();
  expect((await post('sync', auth)).status).toBe(401);
});

it('requires a new connection if WHOOP rejects the refresh token', async () => {
  const { connect, post, failures, calls } = await fixture();
  const { auth } = await connect();
  failures.push(new Response(null, { status: 401 }), Response.json({ error: 'invalid_grant' }, { status: 400 }));
  expect((await post('sync', auth)).status).toBe(401);
  expect(calls.at(-1).form.grant_type).toBe('refresh_token');
  expect(JSON.parse((await post('status', auth)).text).connected).toBe(false);
});

it('refreshes once after an unexpected 401 and retries the interrupted page with the new token', async () => {
  const { connect, post, failures, calls } = await fixture();
  const { auth } = await connect();
  failures.push(new Response(null, { status: 401 }));
  const result = await post('sync', auth);
  expect(JSON.parse(result.text).nights).toHaveLength(14);
  expect(calls[1]).toMatchObject({ pathname: '/developer/v2/activity/sleep', auth: 'Bearer private-access-1' });
  expect(calls[2].form.grant_type).toBe('refresh_token');
  expect(calls[3]).toMatchObject({ pathname: calls[1].pathname, page: calls[1].page, auth: 'Bearer private-access-2' });
  expect(calls.filter((c) => c.form.grant_type === 'refresh_token')).toHaveLength(1);
});
