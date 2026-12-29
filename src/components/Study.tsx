import { useState } from 'react';
import { DRINKS, type Drink } from '../metrics/caffeine/drinks';
import { HALF_LIFE_BAND } from '../metrics/caffeine/constants';
import { doseActiveAfter, timeToPeakMs } from '../metrics/caffeine/model';
import type { ArchiveDay } from '../metrics/caffeine/derive';
import { bedtimeMg, peaksAfterBedtime } from '../health/comparison';
import { HOUR, MINUTE, formatTime, formatDate } from '../lib/time';
import type { Settings } from '../data/types';
import type { Rest } from '../rest';
import type { CaffeineEntry } from '../metrics/caffeine';
import type { Forecast } from './RecorderChart';
import { DrinkIcon } from './DrinkIcon';
import { labels } from './Rest';

export function Swap({
  day,
  settings,
  custom,
  usual,
  info,
}: Forecast & { custom: Drink[]; usual: Drink[]; info: (d: Drink) => void }) {
  const [first, setFirst] = useState(usual[0]?.id ?? 'espresso');
  const [second, setSecond] = useState(first === 'black-tea' ? 'decaf' : 'black-tea');
  const [hours, move] = useState(8);
  const [portion, size] = useState(1);
  const menu = [...custom, ...DRINKS].sort((a, b) => a.label.localeCompare(b.label));
  const pair = [first, second].map((id) => menu.find((d) => d.id === id) ?? DRINKS[0]!);
  const amount = (d: Drink) => Math.round(d.mg * portion);
  const remaining = (d: Drink, scale = 1) =>
    Math.round(doseActiveAfter(amount(d), hours * HOUR, { halfLifeHours: day.params.halfLifeHours * scale }));
  const difference = remaining(pair[0]!) - remaining(pair[1]!);
  const largest = Math.max(1, ...pair.map(amount));
  return (
    <section className="study">
      <details className="swap-disclosure">
        <summary>Swap a cup</summary>
        <p>Compare two drinks without logging either.</p>
        <div className="swap">
          {pair.map((d, i) => (
            <div key={i}>
              <DrinkIcon id={d.id} kind={d.kind} />
              <select
                aria-label={i ? 'Alternative drink' : 'First drink'}
                value={d.id}
                onChange={(e) => (i ? setSecond : setFirst)(e.target.value)}
              >
                {menu.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.label}
                  </option>
                ))}
              </select>
              <button className="text-btn" onClick={() => info(d)}>
                {amount(d)} mg · Details
              </button>
              <span className="dose-track" aria-hidden="true">
                <span style={{ width: (amount(d) / largest) * 100 + '%' }} />
                <i style={{ width: (remaining(d) / largest) * 100 + '%' }} />
              </span>
              <strong>
                {remaining(d)} <small>mg</small>
              </strong>
              <small>at bedtime</small>
            </div>
          ))}
        </div>
        <div className="toggle" role="group" aria-label="Serving size for both drinks">
          {[0.5, 1, 1.5].map((f) => (
            <button key={f} aria-pressed={portion === f} onClick={() => size(f)}>
              {f === 1 ? 'Full' : f === 0.5 ? 'Half' : '1½ cups'}
            </button>
          ))}
        </div>
        <label className="move-cup scrub">
          <span>
            {hours} h before bed <b>{formatTime(day.bedtime - hours * HOUR)}</b>
          </span>
          <input
            type="range"
            min="0.5"
            step="0.5"
            max="16"
            value={hours}
            aria-label="Hours before bedtime"
            aria-valuetext={hours + ' hours before bed, ' + formatTime(day.bedtime - hours * HOUR)}
            onChange={(e) => move(Number(e.target.value))}
          />
        </label>
        <p className="swap-result" aria-live="polite">
          {difference === 0
            ? 'Both round to the same amount.'
            : pair[1]!.label +
              ' would leave about ' +
              Math.abs(difference) +
              ' mg ' +
              (difference > 0 ? 'less' : 'more') +
              ' at bedtime.'}
        </p>
        <details>
          <summary>What changes the estimate?</summary>
          <p>
            These examples peak about {Math.round(timeToPeakMs(day.params) / MINUTE)} minutes after drinking.
            The model uses a {day.params.halfLifeHours} h half-life. Try moving the time closer to bed.
          </p>
          {pair.map((d, i) => (
            <p key={i}>
              <b>{d.label}</b> · {remaining(d, HALF_LIFE_BAND.low)}–{remaining(d, HALF_LIFE_BAND.high)} mg left
              if your half-life is 40% shorter or longer.
              {settings.bodyWeightKg
                ? ' The serving is ' + (amount(d) / settings.bodyWeightKg).toFixed(2) + ' mg/kg.'
                : ''}
            </p>
          ))}
          <p>
            This range tests two assumptions. It can’t predict how well you’ll sleep. The serving sizes and brew
            strengths matter too.
          </p>
          <a href="#/calibrate/evidence">Read the evidence</a>
        </details>
        <details>
          <summary>Can I feel rested after disrupted sleep?</summary>
          <p>
            Yes. In a{' '}
            <a href="https://pubmed.ncbi.nlm.nih.gov/39377163/" target="_blank" rel="noreferrer">
              trial of 23 men
            </a>
            , sleep recordings picked up changes after 400 mg eight hours before bed that participants didn’t
            consistently notice. That small group can’t represent everyone.
          </p>
          <p>
            A{' '}
            <a href="https://pubmed.ncbi.nlm.nih.gov/36870101/" target="_blank" rel="noreferrer">
              review of 24 studies
            </a>{' '}
            found 45 minutes less sleep on average after caffeine. Your own night could be very different. Your
            morning rating records how you felt. With Apple Health, Demi shows how much of your sleep goal you
            reached based on time asleep.
          </p>
          <p>
            The{' '}
            <a
              href="https://www.fda.gov/consumers/consumer-updates/spilling-beans-how-much-caffeine-too-much"
              target="_blank"
              rel="noreferrer"
            >
              FDA
            </a>{' '}
            lists jitters and sleep problems among possible effects. Sensitivity varies.
          </p>
        </details>
      </details>
    </section>
  );
}

export function Trends({
  completed,
  known,
  rest,
  entries,
  settings,
}: {
  completed: ArchiveDay[];
  known: ArchiveDay[];
  rest: Record<string, Rest>;
  entries: CaffeineEntry[];
  settings: Settings;
}) {
  const [key, pick] = useState('');
  const [mode, change] = useState('Bedtime');
  const byDrink = new Map<string, number>();
  const days = known
    .map((d) => {
      for (const e of d.entries) byDrink.set(e.data.label, (byDrink.get(e.data.label) ?? 0) + e.value);
      return { ...d, bed: bedtimeMg(d, entries, settings), rating: rest[d.key]?.rating };
    })
    .reverse();
  const chosen = days.find((d) => d.key === key) ?? days.at(-1);
  const value = (d: (typeof days)[number]) => (mode === 'Bedtime' ? Math.round(d.bed) : d.total);
  const max = Math.max(1, ...days.map(value));
  const paired = days.filter((d) => d.rating && !peaksAfterBedtime(d, settings));
  // Keep unlogged dates in their calendar positions, separate from explicit zeroes.
  const period = [...completed].reverse();
  const mean = days.length ? Math.round(days.reduce((sum, day) => sum + value(day), 0) / days.length) : null;
  return (
    <section className="study trends">
      <div className="curve-head">
        <h2>Two-week average</h2>
        <div className="toggle" role="group" aria-label="Caffeine measure">
          {['Bedtime', 'Intake'].map((label) => (
            <button key={label} aria-pressed={mode === label} onClick={() => change(label)}>
              {label}
            </button>
          ))}
        </div>
      </div>
      {mean !== null && (
        <div className="trend-mean">
          <strong>
            {mean} <small>mg</small>
          </strong>
          {mode === 'Bedtime' ? 'estimated at bedtime' : 'logged per day'}
        </div>
      )}
      <p>
        {days.length} of 14 days with a log or a caffeine-free confirmation. Missing days stay out of the
        averages.
      </p>
      <div className="bars" role="group" aria-label="Daily caffeine, oldest to newest">
        {period.map(({ key, start }) => {
          const d = days.find((day) => day.key === key);
          const date = new Date(start).getDate();
          return d ? (
            <button
              key={key}
              aria-label={formatDate(start) + ' · ' + value(d) + ' mg'}
              aria-pressed={chosen?.key === key}
              onClick={() => pick(key)}
            >
              <span>
                <i style={{ height: Math.max(2, (100 * value(d)) / max) + '%' }} />
              </span>
              {date}
            </button>
          ) : (
            <span key={key} title={formatDate(start) + ' · No log'}>
              <span>–</span>
              {date}
            </span>
          );
        })}
      </div>
      {chosen ? (
        <>
          <p aria-live="polite">
            <b>{formatDate(chosen.start)}</b> · {chosen.total} mg logged, about {Math.round(chosen.bed)} mg at{' '}
            {formatTime(chosen.bedtime)}.{' '}
            {chosen.rating ? 'Next morning · ' + labels[chosen.rating] : 'Morning unrated.'}
          </p>
          <details>
            <summary>Bedtime and rest</summary>
            {[true, false].map((low) => {
              const group = paired.filter((d) => d.bed <= settings.bedtimeTargetMg === low);
              return (
                <p key={String(low)}>
                  {low ? 'Up to' : 'Above'} {settings.bedtimeTargetMg} mg ·{' '}
                  {group.length < 3
                    ? group.length + ' of 3 paired nights needed'
                    : group.filter((d) => d.rating === 'rested').length +
                      ' of ' +
                      group.length +
                      ' mornings rated Rested'}
                </p>
              );
            })}
            <p>
              We group your morning ratings by the bedtime estimate before rounding. We skip nights when your
              last drink was after bedtime or its caffeine was still rising at bedtime. These days stay in the
              chart. The comparison can’t tell you what caused a good night.
            </p>
          </details>
          {!!byDrink.size && (
            <details>
              <summary>Where the caffeine came from</summary>
              {[...byDrink]
                .sort((a, b) => b[1] - a[1])
                .map(([name, total]) => (
                  <p className="source-total" key={name}>
                    {name}
                    <b>{total} mg</b>
                  </p>
                ))}
            </details>
          )}
        </>
      ) : (
        <p>Log a drink or confirm a caffeine-free day to start your trend.</p>
      )}
    </section>
  );
}
