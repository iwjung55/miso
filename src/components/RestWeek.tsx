import { names, duration, type Reading, type Readings } from '../health/model';
import { ArrowUpRight, ChevronDown, Plus } from 'lucide-react';
import { MIN_NIGHTS, restPoints, restWeek, type Rating, type Rest } from '../rest';
import { formatDate, formatWeekday } from '../lib/time';
import { labels } from './Rest';
import { useId } from 'react';
import { WavePattern } from './RecorderChart';
import './RestWeek.css';

const dateRange = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });

function NightDial({ rating, value, device }: { rating?: Rating; value?: number; device: boolean }) {
  const points = value ?? (rating ? restPoints[rating] : null);
  return (
    <span className="night-dial" data-rating={rating} aria-hidden="true">
      <svg viewBox="0 0 48 48" fill="none" strokeWidth="2">
        <circle cx="24" cy="24" r="21" strokeDasharray={points === null ? '2 3' : undefined} />
        {points !== null && (
          <circle
            cx="24"
            cy="24"
            r="21"
            pathLength="100"
            strokeDasharray={points + ' 100'}
            transform="rotate(-90 24 24)"
            stroke="currentColor"
            strokeWidth="3"
          />
        )}
      </svg>
      {points ?? (device ? '–' : <Plus />)}
    </span>
  );
}

export function RestWeek({
  readings,
  fromFile,
  rest,
  until,
  reset,
  selected,
  onSelect,
  current,
}: {
  readings?: Readings;
  fromFile?: (reading: Reading) => boolean;
  rest: Record<string, Rest>;
  until: number;
  reset: number;
  selected: string;
  onSelect: (day: string) => void;
  current: boolean;
}) {
  const waves = useId();
  const weekly = (end: number) => {
    const week = restWeek(rest, end, reset);
    if (!readings) return { ...week, apple: false, whoop: false };
    const nights = week.days.flatMap(({ key }) => readings[key] ?? []);
    return {
      ...week,
      apple: nights.some((n) => n.source === 'apple'),
      whoop: nights.some((n) => n.source === 'whoop'),
      count: nights.length,
      score: nights.length ? Math.round(nights.reduce((sum, n) => sum + n.score, 0) / nights.length) : null,
    };
  };
  // The 14-day diary can select a date outside the latest seven circles.
  const latest = weekly(until);
  const earlier = weekly(latest.days[0]!.at);
  const showEarlier = earlier.days.some(({ key }) => key === selected);
  const { score, days, count, apple, whoop } = showEarlier ? earlier : latest;
  const fromExport = readings && days.some(({ key }) => readings[key] && fromFile?.(readings[key]));
  let heading = readings ? 'Device readings' : 'Your morning ratings';
  if (apple && !whoop) heading = 'Sleep goal progress';
  if (whoop && !apple) heading = 'Average rest score';
  const night = readings?.[selected];
  const first = days[0]!.at;
  const prior = showEarlier ? weekly(first) : earlier;
  // A difference in points only makes sense when both weeks use the same measure.
  const sameMeasure = apple === prior.apple && whoop === prior.whoop && !(apple && whoop);
  const change =
    sameMeasure && count >= MIN_NIGHTS && prior.count >= MIN_NIGHTS && score !== null && prior.score !== null
      ? score - prior.score
      : null;
  let note = count === days.length ? 'Choose a night to edit.' : 'Pick a night to rate the next morning.';
  if (readings) note = 'Choose a night to see what matched.';
  if (change !== null) {
    const points = Math.abs(change);
    note =
      change === 0
        ? 'Same as the previous week'
        : `${points} ${points === 1 ? 'point' : 'points'} ${change > 0 ? 'above' : 'below'} the previous week`;
  }
  return (
    <section className="week rest-week" aria-label="Weekly rest">
      <div className="rest-week-heading">
        <h2>{heading}</h2>
        <span>{dateRange.formatRange(first, days.at(-1)!.at)}</span>
      </div>
      <div className="week-top" aria-live="polite" aria-atomic="true">
        {score === null ? (
          <svg className="night-print" viewBox="0 0 96 96" aria-hidden="true">
            <defs>
              <WavePattern id={waves} />
            </defs>
            <circle cx="48" cy="47" r="32" fill="var(--sun)" />
            <path d="M3 41C24 34 44 60 91 46Q92 59 84 71A44 44 0 0 1 3 41" fill="var(--paper)" />
            <path d="M4 44C21 38 48 64 92 49A44 44 0 0 1 4 44" fill={'url(#' + waves + ')'} />
            <path
              d="M28 16Q34 14 39 19Q42 14 47 14M8 27Q13 24 18 29Q22 24 28 25"
              fill="none"
              stroke="var(--ink)"
              strokeWidth="1.6"
            />
          </svg>
        ) : (
          <strong>
            {score}
            <small> / 100</small>
          </strong>
        )}
        <div>
          <span>
            {count} of 7 {readings ? (fromExport ? 'nights imported' : 'nights synced') : 'mornings rated'}
          </span>
          <p>{note}</p>
        </div>
      </div>
      <div
        className="week-days"
        role="group"
        aria-label={readings ? 'Choose a night' : 'Choose a night to rate the next morning'}
      >
        {days.map(({ key, at, rating }) => {
          const synced = readings?.[key];
          const value = readings
            ? synced
              ? names[synced.source] +
                ' · ' +
                synced.score +
                (synced.source === 'apple' ? '% of sleep goal' : ' points')
              : 'No reading'
            : rating
              ? `${labels[rating]} · ${restPoints[rating]} points`
              : 'Unrated';
          const description = `Night of ${formatDate(at)} · ${value}`;
          return (
            <button
              type="button"
              key={key}
              title={description}
              aria-label={
                synced
                  ? synced.score + ' ' + formatWeekday(at) + ', ' + description
                  : !readings && rating
                    ? `${restPoints[rating]} ${formatWeekday(at)}, ${description}`
                    : description
              }
              aria-current={key === selected ? 'true' : undefined}
              aria-controls={readings ? 'night-origin' : 'night-of'}
              onClick={() => onSelect(key)}
            >
              <NightDial device={!!readings} rating={readings ? undefined : rating} value={synced?.score} />{' '}
              {formatWeekday(at)}
            </button>
          );
        })}
      </div>
      {readings && (
        <p className="night-origin" id="night-origin" aria-live="polite">
          {night
            ? names[night.source] +
              (fromFile?.(night) ? ' export' : '') +
              ' · ' +
              duration(night.asleepMin) +
              ' asleep' +
              (night.source === 'apple' ? ' · ' + duration(night.target) + ' goal' : '') +
              (night.recovery === undefined ? '' : ' · Recovery ' + night.recovery + '%')
            : 'No sleep reading for this night.'}{' '}
          <a href="#/health">Sleep settings</a>
        </p>
      )}
      <div className="rest-week-links">
        <details>
          <summary>
            How it works <ChevronDown size={15} aria-hidden="true" />
          </summary>
          {readings ? (
            <p>
              Today shows one night. This week averages the available nights and keeps your morning ratings
              separate.
              {apple &&
                ' Apple Health tracks time asleep. Demi shows the percentage of your sleep goal reached each night, up to 100%. This measures duration only.'}
              {whoop && ' WHOOP nights use sleep and, when available, recovery.'}
            </p>
          ) : (
            <>
              <p>
                Your score averages your morning ratings for these seven nights. Rested counts as{' '}
                {restPoints.rested}, So-so as {restPoints['so-so']} and Tired as {restPoints.tired}. Unrated
                mornings don’t count. The score reflects how you felt. It doesn’t measure sleep quality.
              </p>
              <p>
                {change !== null
                  ? `The previous week averaged ${prior.score}/100 from ${prior.count} ratings.`
                  : `Rate at least ${MIN_NIGHTS} mornings in each week to compare them.`}
              </p>
              <p>Miso naps below 40 and plays at 75 or more. Every rating helps his garden grow.</p>
            </>
          )}
        </details>
        {current && (
          <a href="#/friends">
            Visit a friend <ArrowUpRight size={15} aria-hidden="true" />
          </a>
        )}
      </div>
    </section>
  );
}
