import { matchesDay } from '../freeDays';
import { useState } from 'react';
import { ChevronDown, X } from 'lucide-react';
import { dismissMorning, markCaffeineFree, saveRest, useAppState } from '../data/store';
import type { Settings } from '../data/types';
import { formatClockMin, formatTime, logicalDayKey } from '../lib/time';
import type { CaffeineEntry } from '../metrics/caffeine';
import { lastDrink, MIN_NIGHTS, morningPrompt, ratings, restPatterns, type Rating } from '../rest';
import '../styles/rest.css';

interface Props {
  entries: CaffeineEntry[];
  settings: Settings;
  now: number;
}
export const labels = { rested: 'Rested', 'so-so': 'So-so', tired: 'Tired' };
const dayLabel = new Intl.DateTimeFormat(undefined, {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});

function Answers({ day, morning = false }: { day: string; morning?: boolean }) {
  const saved = useAppState().rest[day];
  const rating = saved?.rating;
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function change(answer: Rating | 'dismiss' | null) {
    if (pending) return;
    setPending(true);
    setProblem(null);
    try {
      if (answer === 'dismiss') await dismissMorning(day);
      else setProblem(await saveRest(day, answer === rating ? null : answer, saved ?? null));
    } catch {
      setProblem('Couldn’t save this change. Try again.');
    } finally {
      setPending(false);
    }
  }

  return (
    <div
      className="rest-answers"
      role="group"
      aria-label={morning ? 'How was last night?' : 'How did you feel the next morning?'}
    >
      {ratings.map((value) => (
        <button
          key={value}
          type="button"
          className="btn btn--quiet btn--sm"
          aria-disabled={pending}
          aria-pressed={rating === value}
          onClick={() => void change(value)}
        >
          {labels[value]}
        </button>
      ))}
      {morning ? (
        <button
          type="button"
          className="rest-skip"
          aria-label="Dismiss for today"
          title="Dismiss for today"
          aria-disabled={pending}
          onClick={() => void change('dismiss')}
        >
          <X size={16} />
        </button>
      ) : (
        rating && (
          <button
            type="button"
            className="rest-clear"
            aria-disabled={pending}
            onClick={() => void change(null)}
          >
            Clear
          </button>
        )
      )}
      {problem && <p role="alert">{problem}</p>}
    </div>
  );
}

function drinkTime(at: number, day: string) {
  return formatTime(at) + (logicalDayKey(at, 0) !== day ? ' the next day' : '');
}

export function Morning({ entries, settings, now }: Props) {
  const { rest, dismissedMorning, status, freeDays } = useAppState();
  const day = morningPrompt(now, settings.dayStartMin, dismissedMorning);
  if (!day || status !== 'ready')
    return (
      <a className="sleep-past" href="#/patterns">
        <span>Sleep</span>
        <small>See past nights</small>
      </a>
    );
  const rating = rest[day]?.rating;
  const last = rating && lastDrink(entries, day, settings.dayStartMin);
  return (
    <details key={day} className="rest-morning">
      <summary>
        <span>
          Sleep <ChevronDown size={15} aria-hidden="true" />
        </span>
        <small>{rating ? 'This morning · ' + labels[rating] : 'How was last night?'}</small>
      </summary>
      {rating && (
        <p aria-live="polite">
          {last !== undefined
            ? 'Yesterday’s last drink · ' + drinkTime(last, day)
            : rating && matchesDay(freeDays[day], day, settings.dayStartMin)
              ? 'Yesterday · No caffeine'
              : rating
                ? 'This morning'
                : 'How was last night?'}
        </p>
      )}
      <Answers key={day} day={day} morning />
    </details>
  );
}

export function CaffeineFree({ day, reset, logged }: { day: string; reset: number; logged: boolean }) {
  const { freeDays } = useAppState();
  const saved = freeDays[day];
  // Reflect the tap immediately and revert if the local transaction fails.
  const [pending, setPending] = useState<boolean | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const matched = matchesDay(saved, day, reset);
  if (logged && !saved) return null;
  async function change() {
    if (pending !== null) return;
    setPending(!matched);
    try {
      setProblem(await markCaffeineFree(day, reset, saved));
    } catch {
      setProblem('Couldn’t update the log. Check available storage.');
    } finally {
      setPending(null);
    }
  }
  return (
    <div className="free-day">
      {saved && !matched ? (
        <>
          <p className="rest-note">
            This confirmation used different day boundaries. It’s excluded from your recap.
          </p>
          <button
            type="button"
            className="rest-clear"
            onClick={() => void change()}
            disabled={pending !== null}
          >
            Remove old confirmation
          </button>
        </>
      ) : (
        <label>
          <input
            type="checkbox"
            checked={pending ?? matched}
            aria-disabled={pending !== null}
            onChange={() => void change()}
          />
          No caffeine that day
        </label>
      )}
      {problem && <p role="alert">{problem}</p>}
    </div>
  );
}

interface PatternsProps extends Props {
  latest: boolean;
  selected: string;
  onSelect: (day: string) => void;
  showingSleep?: boolean;
  showingReading?: boolean;
}

export function RestPatterns({
  entries,
  settings,
  now,
  latest,
  selected,
  onSelect,
  showingSleep,
  showingReading,
}: PatternsProps) {
  const { rest, freeDays } = useAppState();
  const { nights, groups, count, paired } = restPatterns(entries, rest, now, settings.dayStartMin);
  const day = nights.includes(selected) ? selected : nights[0]!;
  const last = lastDrink(entries, day, settings.dayStartMin);
  const confirmed = matchesDay(freeDays[day], day, settings.dayStartMin);
  const zeroNights = nights.filter(
    (key) => rest[key] && matchesDay(freeDays[key], key, settings.dayStartMin),
  );
  const timed = groups.filter((g) => g.median !== null);
  const hasTiming = timed.length > 0;
  const first = timed[0];
  const lastGroup = timed.at(-1);
  const comparison =
    first && lastGroup && first !== lastGroup && first.median !== null && lastGroup.median !== null
      ? first.median === lastGroup.median
        ? `Your typical last drink was at ${formatClockMin(first.median)} whether you felt ${first.rating} or ${lastGroup.rating} the next morning.`
        : `Your last logged drink was typically at ${formatClockMin(first.median)} when you woke up ${first.rating} the next morning, and at ${formatClockMin(lastGroup.median)} when you woke up ${lastGroup.rating}.`
      : null;
  return (
    <section className="rest-patterns" aria-label="Sleep and caffeine">
      <h2>{showingSleep ? 'How you felt' : 'Sleep and your last drink'}</h2>
      {comparison && <p className="rest-finding">{comparison}</p>}
      <p className="rest-context">
        {count
          ? `${count} of 14 nights rated · ${paired} with drink logs` +
            (zeroNights.length ? ' · ' + zeroNights.length + ' caffeine-free' : '')
          : showingSleep
            ? 'Your morning rating is optional. It stays separate from time asleep.'
            : 'Compare when you last had caffeine with how you felt the next morning.'}
      </p>
      <div className="rest-grid">
        <div className="rest-editor">
          <div>
            <label className="rest-date">
              <span className="sr-only">Night of</span>
              <select id="night-of" value={day} onChange={(e) => onSelect(e.target.value)}>
                {nights.map((key) => (
                  <option key={key} value={key}>
                    {latest && key === nights[0]
                      ? 'Last night'
                      : dayLabel.format(new Date(key + 'T12:00:00'))}
                    {rest[key] ? ' · ' + labels[rest[key].rating] : ''}
                    {matchesDay(freeDays[key], key, settings.dayStartMin) ? ' · 0 mg' : ''}
                  </option>
                ))}
              </select>
            </label>
            <p className="rest-note" role="status">
              {last !== undefined
                ? 'Last drink at ' + drinkTime(last, day)
                : confirmed
                  ? '0 mg confirmed'
                  : 'No drink logged'}
            </p>
            {!showingReading && (
              <CaffeineFree key={day} day={day} reset={settings.dayStartMin} logged={last !== undefined} />
            )}
          </div>
          <p className="rest-question">How did you feel the next morning?</p>
          <Answers key={day} day={day} />
        </div>
        {count > 0 && (
          <div className="rest-breakdown">
            <table aria-label="Sleep ratings for these 14 nights">
              <thead>
                <tr>
                  <th scope="col">Morning</th>
                  <th scope="col">With drinks</th>
                  {zeroNights.length > 0 && <th scope="col">No caffeine</th>}
                  {hasTiming && <th scope="col">Last drink</th>}
                </tr>
              </thead>
              <tbody>
                {groups
                  .filter((g) => g.count)
                  .map((g) => (
                    <tr key={g.rating}>
                      <th scope="row">{labels[g.rating]}</th>
                      <td>
                        {g.paired} of {g.count}
                      </td>
                      {zeroNights.length > 0 && (
                        <td>
                          {zeroNights.filter((key) => rest[key]?.rating === g.rating).length} of {g.count}
                        </td>
                      )}
                      {hasTiming && (
                        <td>
                          {g.median === null ? (
                            <>
                              <span aria-hidden="true">—</span>
                              <span className="sr-only">Too few nights</span>
                            </>
                          ) : (
                            formatClockMin(g.median)
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
              </tbody>
            </table>
            <p className="rest-note">
              {hasTiming
                ? 'Times are medians for each rating, based on at least ' +
                  MIN_NIGHTS +
                  ' nights with drink logs. Many things affect sleep.'
                : 'Once a rating has ' +
                  MIN_NIGHTS +
                  ' nights with drink logs, you’ll see the typical time of your last drink.'}
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
