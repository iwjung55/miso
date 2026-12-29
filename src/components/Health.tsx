import { nativeApp } from '../lib/platform';
import { useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  ChevronRight,
  HeartPulse,
  LockKeyhole,
  Watch,
  RefreshCw,
} from 'lucide-react';
import { updateHealth } from '../data/store';
import { formatDate, formatTime } from '../lib/time';
import { duration, names, type HealthPreferences, type Reading, type Source } from '../health/model';
import { HealthFiles } from './HealthFiles';
import { whoopBuild, type Health } from '../health/useHealth';
import { lastNight } from '../rest';

function Help({ source }: { source: Source }) {
  return (
    <details className="health-help">
      <summary>{source === 'apple' ? 'How to use Apple Health' : 'How to enable WHOOP'}</summary>
      {source === 'apple' ? (
        <p>
          Choose Connect and allow Demi to read Sleep. You’ll need a watch or another source recording sleep.
          {!nativeApp && ' A website or Home Screen shortcut can’t read HealthKit.'}
        </p>
      ) : (
        <p>
          This server needs a registered WHOOP app, secure callback and server credentials. After setup,
          return here to sign in with WHOOP and approve sleep, recovery and ongoing access.
        </p>
      )}
    </details>
  );
}

const healthIssues = {
  status: 'Couldn’t check the Apple Health connection. Tap Retry.',
  connect: 'Couldn’t connect to Apple Health. Try connecting again.',
  save: 'Couldn’t save your sleep preference on this iPhone. Try connecting again.',
  sync: 'Couldn’t read sleep from Apple Health. Tap Retry when your iPhone is unlocked.',
  stop: 'Couldn’t save your choice. Sync may still be on. Try Disconnect again.',
  disconnect: 'Sync has stopped. Tap Retry to finish disconnecting.',
};

function SourceRow({ source, health }: { source: Source; health: Health }) {
  const [confirm, ask] = useState(false);
  const state = health[source];
  const { enabled, busy, available, error, failure, pending, synced, nights, connected } = state;
  const native = source === 'apple';
  const label = names[source];
  const missing = available === false;
  const interrupted = error === 'not_connected' || error === 'reconnect';
  const reconnect = interrupted || (enabled && (failure === 'connect' || failure === 'save'));
  const canConnect = !pending && available === true && (!enabled || reconnect);
  const canRefresh = !missing && !canConnect && failure !== 'stop' && (enabled || pending || error);
  const needSetup = pending || enabled || connected;
  const unavailable = native
    ? nativeApp
      ? 'Health is unavailable on this device'
      : 'Requires the Demi iPhone app'
    : 'Server setup required';
  if (missing && native && !needSetup)
    return (
      <details className="health-help">
        <summary>Automatic sync · {unavailable}</summary>
        <p>
          {nativeApp
            ? 'You can still rate your morning in Today. Check that Apple Health is available on this iPhone.'
            : 'Safari and Home Screen shortcuts can only use a file you choose. To update your score, import a new export. Automatic sleep updates need the signed iPhone app and your permission to read Sleep.'}
        </p>
      </details>
    );
  const status = pending
    ? busy
      ? 'Removing access…'
      : failure === 'disconnect'
        ? healthIssues.disconnect
        : 'Sync stopped. Waiting to remove access.'
    : missing
      ? unavailable
      : busy
        ? 'Checking connection…'
        : interrupted
          ? native
            ? enabled
              ? 'Reconnect Apple Health to resume sleep sync.'
              : 'Connection canceled. Try connecting again.'
            : 'Sign in again to resume sync.'
          : error === 'rate_limited'
            ? 'WHOOP needs a pause. We’ll try later.'
            : error
              ? native && failure
                ? healthIssues[failure]
                : 'Couldn’t reach ' + label + '. Try again when online.'
              : enabled && synced
                ? nights.length
                  ? 'Synced at ' +
                    formatTime(synced) +
                    ' · ' +
                    nights.length +
                    (nights.length === 1 ? ' night' : ' nights')
                  : native
                    ? 'No sleep to show. Check for recent recordings and allow Demi to read Sleep in Health.'
                    : 'No scored main sleep yet. Check again after WHOOP syncs.'
                : connected
                  ? native
                    ? 'Sleep sync is on'
                    : 'Access available on this device'
                  : native
                    ? 'Sleep duration from your iPhone'
                    : 'Recovery and sleep performance';
  return (
    <section className="source-row" aria-label={label}>
      <div className="source-line">
        {native ? <HeartPulse /> : <Watch />}
        <div>
          <h2>{label}</h2>
          <p role="status">{status}</p>
        </div>
        {canConnect && (
          <button
            className="btn btn--key"
            aria-label={(reconnect ? 'Reconnect ' : 'Connect ') + label}
            disabled={busy}
            onClick={state.connect}
          >
            {reconnect ? 'Reconnect' : 'Connect'}
          </button>
        )}
        {canRefresh && (
          <button
            className="btn"
            disabled={busy}
            aria-label={(error || pending ? 'Retry ' : 'Sync ') + label}
            onClick={state.refresh}
          >
            <RefreshCw size={15} />
            {error || pending ? 'Retry' : 'Sync'}
          </button>
        )}
      </div>
      {missing && <Help source={source} />}
      {state.note && <p role="status">{state.note}</p>}
      {needSetup &&
        !pending &&
        (confirm ? (
          <div className="remove-source">
            <p>
              Stop syncing and remove {label} readings from Demi? Your original records stay with {label}.
            </p>
            <button className="btn" onClick={() => ask(false)}>
              Cancel
            </button>
            <button
              className="btn btn--key"
              onClick={() => {
                ask(false);
                state.disconnect();
              }}
            >
              Disconnect {label}
            </button>
          </div>
        ) : (
          <button className="text-btn" aria-label={'Disconnect ' + label} onClick={() => ask(true)}>
            Disconnect
          </button>
        ))}
    </section>
  );
}

function Breakdown({ night, file }: { night: Reading; file: boolean }) {
  return (
    <section aria-label="Last night" className="night-breakdown">
      <span className="smallcap">
        Last night · {names[night.source]}
        {file && ' export'}
      </span>
      <h2>
        {night.score}
        <small> / 100</small>
      </h2>
      <p>
        {duration(night.asleepMin)} asleep · Woke at {formatTime(night.wakeAt)}
      </p>
      {night.source === 'apple' ? (
        <div className="night-goal">
          <div aria-hidden="true">
            <i style={{ width: Math.min(100, (100 * night.asleepMin) / night.target) + '%' }} />
          </div>
          <p>
            {night.asleepMin >= night.target
              ? 'You reached your ' + duration(night.target) + ' sleep goal.'
              : duration(night.target - night.asleepMin) +
                ' short of your ' +
                duration(night.target) +
                ' goal.'}
          </p>
          <small>The score compares time asleep with your goal. It can’t tell how rested you feel.</small>
        </div>
      ) : (
        <dl className="night-inputs">
          {night.recovery !== undefined && (
            <div>
              <dt>
                Recovery <small>60% of score</small>
              </dt>
              <dd>{night.recovery}%</dd>
            </div>
          )}
          <div>
            <dt>
              {night.performance !== undefined
                ? 'Sleep performance'
                : 'Sleep vs. ' + duration(night.target) + (night.needMin ? ' need' : ' goal')}
              <small>{night.recovery !== undefined ? '40% of score' : 'Sleep only'}</small>
            </dt>
            <dd>{night.sleep}%</dd>
          </div>
        </dl>
      )}
    </section>
  );
}

export function HealthPage({ health, now, failed }: { health: Health; now: number; failed: boolean }) {
  const [issue, warn] = useState('');
  const { prefs, readings } = health;
  const today = readings[lastNight(now, 0)];
  const save = (patch: HealthPreferences) => {
    warn('');
    void updateHealth((old) => ({ ...old, ...patch })).catch(() => warn('Couldn’t save your preference.'));
  };
  const recent = Object.values(readings).sort((a, b) => b.wakeAt - a.wakeAt);
  return (
    <div className="health-page">
      <a className="back-today" href="#/">
        <ArrowLeft size={17} /> Today
      </a>
      <h1>Sleep & recovery</h1>
      <p>
        {nativeApp
          ? 'With your permission, Demi reads sleep duration and wake times when you open the app. Your sleep stays on this iPhone.'
          : health.apple.available === false
            ? 'Use a sleep export to see how much of your goal you reached. Imports last until you reload.'
            : 'Demi checks for new sleep when you open the app and refreshes while you’re here.'}
      </p>
      {whoopBuild && failed && <p role="alert">WHOOP didn’t finish connecting. You can try again below.</p>}
      {today ? (
        <Breakdown night={today} file={health.fromFile(today)} />
      ) : (
        recent.length > 0 &&
        !health.providers.some((source) => health[source].busy || health[source].error) && (
          <p className="await-rest">No sleep to show for this morning yet.</p>
        )
      )}
      {!nativeApp && <HealthFiles {...health.files} />}
      {health.providers.map((source) => (
        <SourceRow source={source} health={health} key={source} />
      ))}
      <div className="health-options">
        {whoopBuild && prefs.apple && prefs.whoop && (
          <label>
            When both recorded a night
            <select
              value={prefs.prefer ?? 'whoop'}
              onChange={(e) => save({ prefer: e.target.value as Source })}
            >
              <option value="whoop">Prefer WHOOP</option>
              <option value="apple">Prefer Apple Health</option>
            </select>
          </label>
        )}
        <label>
          Sleep goal
          <select value={prefs.target ?? 480} onChange={(e) => save({ target: +e.target.value })}>
            {Array.from({ length: 25 }, (_, i) => 360 + i * 15).map((min) => (
              <option key={min} value={min}>
                {duration(min)}
              </option>
            ))}
          </select>
        </label>
        {issue && <p role="alert">{issue}</p>}
      </div>
      <details className="health-help">
        <summary>How your rest score works</summary>
        {whoopBuild && (
          <p>
            For WHOOP, Demi weights Recovery at 60% and Sleep Performance at 40%. Without Recovery we show
            sleep alone. When Performance isn’t available we divide time asleep by WHOOP sleep need or your
            goal, up to 100.
          </p>
        )}
        <p>
          Demi divides time asleep by your sleep goal, up to 100. Six hours against an eight-hour goal gives
          75. This describes duration only. It can’t measure recovery or sleep quality.
        </p>
        <p>
          We merge overlapping sleep stages and count the longest session of at least three hours per wake
          date. Gaps up to 90 minutes link stages without adding sleep time. Short nights can be missed and a
          long nap may count.
        </p>
        <p>
          Miso naps below 55 points or 70% sleep, and plays from 80 points. Caffeine can make him restless.
          These cutoffs and weights are Demi’s design choices. This is a personal summary, not a medical
          assessment.
        </p>
        <p>
          Without a connected source, Today shows the seven-night average of your own ratings. Your manual
          ratings remain separate.{!nativeApp && ' These are the only scores you can choose to share.'}
        </p>
      </details>
      <div className="privacy-note">
        <LockKeyhole size={17} />
        <p>
          Up to 14 days of summaries stay in memory while Demi is open. Apple sleep stays on this device.{' '}
          {whoopBuild && 'The server fetches WHOOP summaries and keeps encrypted access tokens. '}Friends and
          backups never receive device readings. <a href="#/health-privacy">Health data privacy</a>
        </p>
      </div>
      {recent.length > 0 && (
        <section className="recent-rest">
          <h2>Recent mornings</h2>
          {recent.map((n) => (
            <div key={n.wakeAt}>
              <span>{formatDate(n.wakeAt)}</span>
              <span>
                {names[n.source]}
                {health.fromFile(n) && ' export'}
              </span>
              <span>{duration(n.asleepMin)}</span>
              <b>{n.score}/100</b>
            </div>
          ))}
        </section>
      )}
      <a className="back-today" href="#/patterns">
        Morning ratings & patterns <ArrowUpRight size={16} />
      </a>
    </div>
  );
}

export function HealthLink({ health, night }: { health: Health; night?: Reading }) {
  const error = health.providers.some(
    (s) => health[s].enabled && (health[s].error || health[s].available === false),
  );
  const removing = health.providers.some((s) => health[s].pending);
  const useFile = !nativeApp && health.apple.available === false && !whoopBuild;
  if (!night && !health.enabled && !removing && !error) {
    return (
      <a className="health-link add-sleep" href="#/health">
        {useFile ? (
          <>
            Import<span className="sr-only"> Apple Health</span>
          </>
        ) : (
          <>
            Connect<span className="sr-only"> sleep data</span>
          </>
        )}
        <ChevronRight size={15} aria-hidden="true" />
      </a>
    );
  }
  const detail = removing
    ? 'Finishing disconnect'
    : error
      ? 'Check sleep connection'
      : health.files.imported.apple?.length
        ? 'No sleep for this morning'
        : 'Waiting for sleep data';
  return (
    <a href="#/health" className="health-link night-report">
      <span>
        <b>{night ? duration(night.asleepMin) + ' asleep' : 'Sleep'}</b>
        <small>
          {night ? (night.source === 'apple' ? 'Sleep goal progress' : 'Rest score') : detail}
          {night && (
            <span className="sr-only">
              {' '}
              · {names[night.source]}
              {health.fromFile(night) ? ' file' : ''}
            </span>
          )}
        </small>
      </span>
      {night && (
        <span className="rest-badge">
          <strong>
            {night.score}
            <small>/100</small>
          </strong>
        </span>
      )}
      <ChevronRight size={15} aria-hidden="true" />
    </a>
  );
}
