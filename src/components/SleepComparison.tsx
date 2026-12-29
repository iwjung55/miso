import { duration, names, type Readings } from '../health/model';
import { compareSleep, pairNights } from '../health/comparison';
import type { Settings } from '../data/types';
import type { CaffeineEntry } from '../metrics/caffeine';
import type { ArchiveDay } from '../metrics/caffeine/derive';
import { formatClockMin } from '../lib/time';

export function SleepComparison({
  days,
  entries,
  readings,
  settings,
  selected,
}: {
  days: ArchiveDay[];
  entries: CaffeineEntry[];
  readings: Readings;
  settings: Settings;
  selected: string;
}) {
  const pairs = pairNights(days, entries, readings, settings);
  const current = pairs.find((n) => n.key === selected);
  const source = readings[selected]?.source ?? pairs[0]?.source;
  if (!source || !pairs.length) return null;
  const target = settings.bedtimeTargetMg;
  const comparison = compareSleep(pairs, source, target);
  if (!comparison && !current) return null;
  return (
    <section className="sleep-comparison" aria-label="Bedtime comparison">
      <h2>Caffeine at bedtime</h2>
      {current && (
        <p>
          About <b>{Math.round(current.mg)} mg</b> at your planned {formatClockMin(settings.bedtimeMin)}{' '}
          bedtime. {names[source]} recorded <b>{duration(current.asleepMin)}</b> asleep.
        </p>
      )}
      {comparison ? (
        <>
          <div>
            <span>
              At or below {target} mg · {comparison.withinCount} nights
            </span>
            <b>{duration(comparison.within)}</b>
          </div>
          <div>
            <span>
              Above {target} mg · {comparison.aboveCount} nights
            </span>
            <b>{duration(comparison.above)}</b>
          </div>
          <p className="sub">
            Median time asleep from {names[source]} across logged nights in these two weeks. Bedtime amounts
            use your current settings. Many factors affect sleep, so this comparison can’t tell you what
            caused a difference.
          </p>
        </>
      ) : (
        <p className="sub">
          Compare your typical sleep once you have three logged nights on each side of your {target} mg target
          from {names[source]}.
        </p>
      )}
      <details>
        <summary>Which nights count?</summary>
        <p>
          We match each night to the next morning and use one device at a time. We skip missing logs and
          drinks after your scheduled bedtime. There’s no need to exceed your target to get a comparison.
        </p>
      </details>
    </section>
  );
}
