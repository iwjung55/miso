// Only this module talks to WHOOP. Never relay provider error bodies or raw records.
const provider = 'https://api.prod.whoop.com';
const api = provider + '/developer/v2/';
const scope = 'read:sleep read:recovery offline';
// Fourteen local wake dates plus a buffer for a sleep that starts the prior night.
const recent = 15 * 86400000;
const percent = (n) => Number.isFinite(n) && n >= 0 && n <= 100;
const minutes = (values) =>
  values.every(Number.isFinite) ? Math.round(values.reduce((a, b) => a + b, 0) / 60000) : NaN;

export class WhoopError extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
  }
}

function nightOf(record, now) {
  const { id, end, nap, score_state, score } = record ?? {};
  const wakeAt = Date.parse(end);
  if (
    typeof id !== 'string' || !/^[\w-]{1,80}$/.test(id) || nap !== false ||
    score_state !== 'SCORED' || !(wakeAt <= now && wakeAt >= now - recent)
  ) return;
  const stages = score?.stage_summary;
  if (!stages) return;
  const durations = [
    stages.total_light_sleep_time_milli,
    stages.total_slow_wave_sleep_time_milli,
    stages.total_rem_sleep_time_milli,
  ];
  const asleepMin = minutes(durations);
  if (durations.some((n) => n < 0) || !(asleepMin > 0 && asleepMin <= 1440)) return;
  const night = { id, wakeAt, asleepMin };
  if (percent(score.sleep_performance_percentage)) night.performance = score.sleep_performance_percentage;
  const need = score.sleep_needed;
  if (need) {
    // WHOOP already signs the contribution from a recent nap.
    const needMin = minutes([
      need.baseline_milli, need.need_from_sleep_debt_milli,
      need.need_from_recent_strain_milli, need.need_from_recent_nap_milli,
    ]);
    if (needMin > 0 && needMin <= 1440) night.needMin = needMin;
  }
  return night;
}

export function whoopClient({ clientId, secret, redirect, fetch, now }) {
  function authorize(state) {
    const params = new URLSearchParams({
      response_type: 'code', client_id: clientId, redirect_uri: redirect, scope, state,
    });
    return provider + '/oauth/oauth2/auth?' + params;
  }

  async function request(url, options) {
    const res = await fetch(url, { ...options, redirect: 'error', signal: AbortSignal.timeout(8000) });
    if (res.status === 429) throw new WhoopError(429, 'rate_limited');
    return res;
  }

  async function exchange(grant) {
    const res = await request(provider + '/oauth/oauth2/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: clientId, client_secret: secret, ...grant }),
    });
    const body = await res.json();
    if (!res.ok && body?.error === 'invalid_grant') throw new WhoopError(401, 'reconnect');
    if (
      !res.ok || typeof body?.access_token !== 'string' || !body.access_token ||
      typeof body.refresh_token !== 'string' || !body.refresh_token ||
      !Number.isFinite(body.expires_in) || body.expires_in <= 0
    ) throw new WhoopError(502, 'unavailable');
    return { access: body.access_token, refresh: body.refresh_token, until: now() + body.expires_in * 1000 };
  }

  // One per sync or disconnect. Save both rotated credentials before fetching another page.
  function authorized(tokens, save) {
    let rotated = false;
    async function refresh() {
      tokens = await exchange({ grant_type: 'refresh_token', refresh_token: tokens.refresh, scope: 'offline' });
      rotated = true;
      save(tokens);
    }
    return async (url, method = 'GET') => {
      const send = () => request(url, { method, headers: { Authorization: 'Bearer ' + tokens.access } });
      if (!rotated && tokens.until <= now() + 30000) await refresh();
      let res = await send();
      if (res.status === 401 && !rotated) {
        await refresh();
        res = await send();
      }
      if (res.status === 401 || res.status === 403) throw new WhoopError(401, 'reconnect');
      if (!res.ok) throw new WhoopError(502, 'unavailable');
      return res;
    };
  }

  async function* pages(get, path, end) {
    const url = new URL(api + path);
    url.searchParams.set('limit', '25');
    url.searchParams.set('start', new Date(end - recent).toISOString());
    url.searchParams.set('end', new Date(end).toISOString());
    const seen = new Set();
    for (;;) {
      const page = await (await get(url.href)).json();
      if (!Array.isArray(page?.records)) throw new WhoopError(502, 'unavailable');
      yield page.records;
      const next = page.next_token;
      if (!next) return;
      if (typeof next !== 'string' || seen.has(next) || seen.size >= 9) throw new WhoopError(502, 'unavailable');
      seen.add(next);
      url.searchParams.set('nextToken', next);
    }
  }

  async function sync(tokens, save) {
    const get = authorized(tokens, save);
    const end = now();
    const nights = new Map();
    for await (const records of pages(get, 'activity/sleep', end)) {
      for (const sleep of records) {
        const night = nightOf(sleep, end);
        if (night) nights.set(night.id, night);
      }
      if (nights.size >= 14) break;
    }
    const latest = [...nights.values()].sort((a, b) => b.wakeAt - a.wakeAt).slice(0, 14);
    if (!latest.length) return { nights: [] };
    for await (const records of pages(get, 'recovery', end)) {
      for (const r of records) {
        const night = nights.get(r?.sleep_id);
        if (night && r.score_state === 'SCORED' && !r.score?.user_calibrating && percent(r.score?.recovery_score))
          night.recovery = r.score.recovery_score;
      }
      if (latest.every((n) => n.recovery !== undefined)) break;
    }
    return { nights: latest };
  }

  return {
    authorize,
    redeem: (code) => exchange({ grant_type: 'authorization_code', redirect_uri: redirect, code }),
    sync,
    async revoke(tokens) {
      try {
        await authorized(tokens, () => {})(api + 'user/access', 'DELETE');
        return true;
      } catch {
        return false;
      }
    },
  };
}
