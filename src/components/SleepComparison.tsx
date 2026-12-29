import { useRef, type ReactNode } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { duration, names, type Reading, type Readings } from '../health/model';
import { matchNights, sleepGroups, type NightMatch } from '../health/comparison';
import type { Settings } from '../data/types';
import type { FreeDays } from '../freeDays';
import type { CaffeineEntry } from '../metrics/caffeine';
import type { ArchiveDay } from '../metrics/caffeine/derive';
import { formatTime, formatDate } from '../lib/time';
import { MIN_NIGHTS } from '../rest';

const reason = {
  'clock-change': 'Clock change',
  'bedtime-mismatch': 'Check day start',
  'early-wake': 'Wake before bedtime',
  'no-reading': 'No sleep reading',
  'no-log': 'No matching log',
  'late-dose': 'Late drink',
};

function amount(mg: number, target: number) {
  if (mg > target && Math.round(mg) === target) return 'over ' + target + ' mg';
  return mg > 0 && mg < 1 ? 'under 1 mg' : Math.round(mg) + ' mg';
}

function Explanation({ match, day, target }: { match: NightMatch; day: ArchiveDay; target: number }) {
  switch (match.status) {
    case 'no-reading':
      return <>There’s no sleep reading for this night. Your morning rating stays separate.</>;
    case 'no-log':
      return day.entries.length ? (
        <>The only drinks on this page were logged at or after you woke up. We left this night out.</>
      ) : (
        <>No drink logged for this day. We leave it out unless you confirm you had no caffeine.</>
      );
    case 'early-wake':
      return <>You woke up at or before your planned bedtime. We left this night out.</>;
    case 'clock-change':
      return <>A clock change shifted bedtime or the start of your tracking day. We left this night out.</>;
    case 'bedtime-mismatch':
      return (
        <>
          Another planned bedtime had arrived by the time you woke up. We left this night out. Check your
          bedtime and day start in Settings.
        </>
      );
    case 'late-dose':
      if (match.diary === 'free')
        return (
          <>
            Caffeine-free day. We left this night out because a drink was logged after your day reset but
            before you woke up.
          </>
        );
      return (
        <>
          We left this night out. A drink was logged after bedtime or its caffeine was expected to peak after
          bedtime.
        </>
      );
    case 'matched': {
      const { mg } = match.pair;
      const free = match.diary === 'free';
      const last = day.entries.reduce(
        (at, e) => (e.startAt <= day.bedtime ? Math.max(e.startAt, at) : at),
        -Infinity,
      );
      return (
        <>
          {free ? 'Caffeine-free day. ' : Number.isFinite(last) && 'Last drink at ' + formatTime(last) + '. '}
          We estimate <b>{amount(mg, target)}</b>
          {free ? ' from earlier days' : ''} at your planned {formatTime(day.bedtime)} bedtime.
        </>
      );
    }
  }
}

export function SleepComparison({
  days,
  entries,
  readings,
  settings,
  selected,
  freeDays,
  fromFile,
  onSelect,
  children,
}: {
  days: ArchiveDay[];
  entries: CaffeineEntry[];
  readings: Readings;
  settings: Settings;
  selected: string;
  freeDays?: FreeDays;
  fromFile?: (night: Reading) => boolean;
  onSelect?: (key: string) => void;
  children?: ReactNode;
}) {
  const title = useRef<HTMLHeadingElement>(null);
  const source = readings[selected]?.source ?? days.map((day) => readings[day.key]?.source).find(Boolean);
  const day = days.find((day) => day.key === selected);
  if (!source || !day) return null;
  const { nights, pairs } = matchNights(days, entries, readings, settings, freeDays);
  const target = settings.bedtimeTargetMg;
  const { withinCount, aboveCount, comparison } = sleepGroups(pairs, source, target);
  const matched = withinCount + aboveCount;
  const available = days.filter((d) => readings[d.key]?.source === source);
  const file = available.some((d) => fromFile?.(readings[d.key]!));
  const total = available.length;
  const summary =
    total === 1 && !readings[selected]
      ? 'View the recorded night'
      : total === 1
        ? matched
          ? '1 night matched'
          : 'Why this night didn’t count'
        : matched + ' of ' + total + ' nights matched';
  return (
    <section className="sleep-comparison" aria-label="Bedtime comparison">
      <header>
        <h2 ref={title} tabIndex={-1}>
          Caffeine at bedtime
        </h2>
        <time dateTime={day.key}>{formatDate(day.start)}</time>
      </header>
      <p aria-live="polite" aria-atomic="true">
        <Explanation match={nights[selected]!} day={day} target={target} />
      </p>
      {children}
      {comparison && (
        <>
          <div>
            <span>
              At or below {target} mg · {withinCount} nights
            </span>
            <b>{duration(comparison.within)}</b>
          </div>
          <div>
            <span>
              Above {target} mg · {aboveCount} nights
            </span>
            <b>{duration(comparison.above)}</b>
          </div>
          <p className="sub">
            Median time asleep over the past two weeks. This can’t tell you what caused a difference.
          </p>
        </>
      )}
      <details>
        <summary>
          {summary} <ChevronDown size={16} aria-hidden="true" />
        </summary>
        <p>
          {names[source]}
          {file && ' export'} · We match each wake date to the evening before. Bedtime estimates use your
          current settings and include caffeine left from earlier days.
        </p>
        {(total > 1 || !readings[selected]) && onSelect && (
          <ul aria-label="Sleep readings for these two weeks">
            {available.map(({ key, start }) => {
              const match = nights[key]!;
              return (
                <li key={key}>
                  <button
                    type="button"
                    aria-current={selected === key ? 'true' : undefined}
                    onClick={() => {
                      onSelect(key);
                      requestAnimationFrame(() => {
                        title.current?.focus({ preventScroll: true });
                        title.current?.scrollIntoView({ block: 'center' });
                      });
                    }}
                  >
                    <span>{formatDate(start)}</span>
                    <span>
                      {duration(readings[key]!.asleepMin)}
                      <span className="sr-only"> asleep</span>
                    </span>
                    <span>
                      {match.status === 'matched' ? amount(match.pair.mg, target) : reason[match.status]}
                    </span>
                    <ChevronRight size={15} aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {!comparison && (
          <p>
            Across these two weeks, {withinCount} at or below {target} mg and {aboveCount} above. We show
            medians with at least {MIN_NIGHTS} nights in each group. Keep your usual routine.
          </p>
        )}
        <p>
          Groups use unrounded estimates. We leave out nights with missing logs, conflicting dates or a drink
          that could peak after bedtime but was logged before waking.
        </p>
      </details>
    </section>
  );
}
