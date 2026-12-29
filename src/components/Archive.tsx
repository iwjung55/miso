import { SleepComparison } from './SleepComparison';
import type { Health } from '../health/useHealth';
import { Trends } from './Study';
import { RestWeek } from './RestWeek';
import { useAppState } from '../data/store';
import { matchesDay } from '../freeDays';
import { CaffeineFree, RestPatterns, labels } from './Rest';
import { useMemo, useState, type ComponentProps } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, Flag } from 'lucide-react';
import { focusHistory, typicalWindow } from '../advice/focus';
import { profileFor } from '../advice/engine';
import type { Settings } from '../data/types';
import type { Goal } from '../goals';
import type { CaffeineEntry } from '../metrics/caffeine';
import { formatClockMin, formatDate, formatTime, logicalDayStart, shiftLogicalDay } from '../lib/time';
import { TodayLog } from './TodayLog';
import { type OpenGoal, outcomes } from './Goals';

const rangeFormat = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' });

interface Props {
  health: Health;
  entries: CaffeineEntry[];
  settings: Settings;
  now: number;
  goals: Record<string, Goal>;
  open: OpenGoal;
  log: Omit<ComponentProps<typeof TodayLog>, 'entries'>;
}
export function Archive({ health, entries, settings, now, goals, open, log }: Props) {
  const { freeDays, rest } = useAppState();
  const [view, setView] = useState('Sleep');
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState('');
  const reset = settings.dayStartMin;
  const start = logicalDayStart(now, reset);
  const sameDate = start >= logicalDayStart(now, 0);
  // Compare the same 14 completed days everywhere. Today is shown in
  // the current log only and never contributes to a partial-day average.
  const until = shiftLogicalDay(start, -14 * page, reset);
  const asOf = page ? until - 1 : now;
  const days = useMemo(
    () => focusHistory(entries, settings, asOf, page ? 14 : 15),
    [entries, settings, asOf, page],
  );
  const first = days.at(-1)!;
  const completed = days.filter((d) => d.start < until);
  const latestReading = completed.find((day) => health.readings[day.key]);
  const night = completed.find((day) => day.key === selected) ?? latestReading ?? completed[0]!;
  const selectedNight = night.key;
  const showReading = !!health.readings[selectedNight];
  const earlier =
    entries.some((e) => e.startAt < first.start) ||
    [goals, rest, freeDays].some((records) => Object.keys(records).some((key) => key < first.key));
  const zero = (key: string) => matchesDay(freeDays[key], key, reset);
  const logged = completed.filter((d) => d.entries.length);
  const known = completed.filter((d) => d.entries.length || zero(d.key));
  const zeros = known.length - logged.length;
  const under = known.filter(
    (d) => d.total <= profileFor(entries, settings, { dayStart: d.start }).maxDailyMg,
  );
  const planned = completed.filter((d) => goals[d.key]);
  const checked = planned.map((d) => goals[d.key]?.outcome).filter(Boolean);
  const pending = planned.find((d) => !goals[d.key]?.outcome);
  const progress = checked.filter((o) => o === 'partial').length;
  const skipped = checked.filter((o) => o === 'missed').length;
  const unrated = planned.length - checked.length;
  const summary = [
    planned.length + (planned.length === 1 ? ' goal set' : ' goals set'),
    progress && progress + ' with partial progress',
    skipped && skipped + ' set aside',
    unrated && unrated + ' without a result',
  ]
    .filter(Boolean)
    .join(' · ');
  const typical = typicalWindow(logged, settings);
  const active = days.filter((d) => d.entries.length || goals[d.key] || freeDays[d.key] || rest[d.key]);
  const editMorning = (day: string) => {
    setView('Sleep');
    setSelected(day);
    requestAnimationFrame(() => {
      const field = document.getElementById('night-of');
      field?.focus({ preventScroll: true });
      field?.scrollIntoView({ block: 'center' });
    });
  };
  return (
    <div className="archive">
      <div className="page-head">
        <h1>Patterns</h1>
        <div className="inline">
          <button
            className="icon-button"
            aria-label="Earlier two weeks"
            disabled={!earlier}
            onClick={() => setPage(page + 1)}
          >
            <ChevronLeft />
          </button>
          <span aria-live="polite">{rangeFormat.formatRange(first.start, completed[0]!.start)}</span>
          <button
            className="icon-button"
            aria-label="Later two weeks"
            disabled={!page}
            onClick={() => setPage(page - 1)}
          >
            <ChevronRight />
          </button>
        </div>
      </div>
      <div className="toggle periods" role="group" aria-label="Pattern view">
        {['Sleep', 'Trends', 'Recap', 'History'].map((item) => (
          <button key={item} aria-pressed={item === view} onClick={() => setView(item)}>
            {item}
          </button>
        ))}
      </div>
      {view === 'Trends' && (
        <Trends
          key={page}
          completed={completed}
          known={known}
          rest={rest}
          entries={entries}
          settings={settings}
        />
      )}
      <div className="sleep-report" hidden={view !== 'Sleep'}>
        <RestWeek
          readings={latestReading ? health.readings : undefined}
          fromFile={health.fromFile}
          rest={rest}
          until={until}
          reset={reset}
          selected={selectedNight}
          onSelect={latestReading ? setSelected : editMorning}
          current={!page}
        />
        {latestReading && (
          <SleepComparison
            days={completed}
            settings={settings}
            entries={entries}
            readings={health.readings}
            selected={selectedNight}
            freeDays={freeDays}
            fromFile={health.fromFile}
            onSelect={setSelected}
          >
            {showReading && (
              <CaffeineFree
                key={selectedNight}
                day={selectedNight}
                reset={reset}
                logged={!!night.entries.length}
              />
            )}
          </SleepComparison>
        )}
        <RestPatterns
          entries={entries}
          settings={settings}
          now={until}
          latest={!page && sameDate}
          selected={selectedNight}
          onSelect={setSelected}
          showingSleep={!!latestReading}
          showingReading={showReading}
        />
      </div>
      <div hidden={view !== 'Recap'}>
        <div className="recap">
          <div>
            <h2 id="goals-completed" tabIndex={-1}>
              Goals completed
            </h2>
            <strong>{checked.length ? checked.filter((o) => o === 'complete').length : '—'}</strong>
            <p>{planned.length ? summary : 'No goals set for this period.'}</p>
            {pending && (
              <button
                key={pending.key}
                data-dialog-return="goals-completed"
                type="button"
                className="text-btn"
                onClick={() => open(pending.start, 'reflect')}
              >
                Check in for {formatDate(pending.start)}
              </button>
            )}
          </div>
          <div>
            <h2>Within daily limit</h2>
            <strong>{known.length ? under.length + ' of ' + known.length : '—'}</strong>
            <p>
              {known.length
                ? 'Daily average of ' +
                  Math.round(known.reduce((s, d) => s + d.total, 0) / known.length) +
                  ' mg' +
                  (zeros
                    ? ' including ' + zeros + ' caffeine-free ' + (zeros === 1 ? 'day.' : 'days.')
                    : ' on logged days.')
                : 'Log a drink or confirm a caffeine-free day.'}
            </p>
          </div>
          <div>
            <h2>Typical time in range</h2>
            <strong>
              {typical.startMin !== null && typical.endMin !== null
                ? formatClockMin(typical.startMin) + ' – ' + formatClockMin(typical.endMin)
                : '—'}
            </strong>
            <p>
              {typical.count >= 3
                ? 'Median of the longest daily windows on ' + typical.count + ' days.'
                : 'Needs ' +
                  (3 - typical.count) +
                  ' more ' +
                  (typical.count === 2 ? 'day' : 'days') +
                  ' with an estimated window.'}
            </p>
          </div>
        </div>
        <p className="sub">
          The recap uses finished days and your current settings. Only confirmed caffeine-free days count as
          zero.
        </p>
      </div>
      <div hidden={view !== 'History'}>
        <section className="panel history">
          <h2>Daily history</h2>
          {!active.length ? (
            <p className="sub">
              No entries for these dates. Choose a night in Sleep to rate your morning or record a
              caffeine-free day.
            </p>
          ) : (
            <>
              <p className="sub">
                Bars show time in the modeled range. Vertical marks show drinks. A dash means intake is
                unknown.
              </p>
              {active.map((d) => {
                const end = shiftLogicalDay(d.start, 1, settings.dayStartMin);
                const pct = (t: number) => ((t - d.start) / (end - d.start)) * 100;
                const g = goals[d.key];
                return (
                  <details key={d.key}>
                    <summary>
                      <span>
                        {d.start === start && sameDate ? 'Today' : formatDate(d.start)}
                        {g && (
                          <span className="small-goal">
                            <Flag size={12} />
                            {g.outcome ? outcomes[g.outcome] : 'Goal set'}
                          </span>
                        )}
                      </span>
                      <span className="strip" aria-hidden="true">
                        {d.windows.map((i) => (
                          <i
                            key={i.start}
                            style={{ left: pct(i.start) + '%', width: pct(i.end) - pct(i.start) + '%' }}
                          />
                        ))}
                        {d.entries.map((e) => (
                          <b
                            key={e.id}
                            style={{ left: pct(e.startAt) + '%', height: Math.min(24, 8 + e.value / 16) }}
                          />
                        ))}
                      </span>
                      <span>{d.entries.length || zero(d.key) ? d.total + ' mg' : '—'}</span>
                      <ChevronDown size={17} />
                    </summary>
                    <div className="past">
                      {d.start < until && (
                        <div className="morning-history">
                          <span>
                            {d.entries.length === 0 && zero(d.key) && 'Caffeine-free · '}Next morning ·{' '}
                            {rest[d.key] ? labels[rest[d.key]!.rating] : 'Unrated'}
                          </span>
                          <button className="btn btn--sm btn--quiet" onClick={() => editMorning(d.key)}>
                            {rest[d.key] || freeDays[d.key] ? 'Edit morning' : 'Rate morning'}
                          </button>
                        </div>
                      )}
                      {g && (
                        <>
                          <h3>{g.title}</h3>
                          <p>{g.motivation}</p>
                          {g.hours && (
                            <p className="sub">
                              Planned hours {formatClockMin(g.hours.start)} – {formatClockMin(g.hours.end)}
                            </p>
                          )}
                          <p>{g.reflection}</p>
                          {g.nextStep && <p>Next step · {g.nextStep}</p>}
                          <div className="inline">
                            <button className="btn btn--sm" onClick={() => open(d.start, 'reflect')}>
                              {g.outcome ? 'Edit check-in' : 'Check in'}
                            </button>
                            <button className="btn btn--sm" onClick={() => open(d.start, 'plan')}>
                              Edit goal
                            </button>
                            <button className="btn btn--sm" onClick={() => open(d.start, 'share')}>
                              Share…
                            </button>
                          </div>
                        </>
                      )}
                      {d.windows.length > 0 && (
                        <p className="sub">
                          Estimated in range{' '}
                          {d.windows.map((i) => formatTime(i.start) + ' – ' + formatTime(i.end)).join(', ')}
                        </p>
                      )}
                      {d.entries.length > 0 && (
                        <TodayLog {...log} entries={d.entries} history title="Drinks" />
                      )}
                    </div>
                  </details>
                );
              })}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
