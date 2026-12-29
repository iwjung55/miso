import type { CaffeineDay } from '../metrics/caffeine/derive';
import { activeAt, projectedPeak, sampleCurve, timeUnder, timeToPeakMs } from '../metrics/caffeine/model';
import { HOUR, MINUTE } from './time';

export function offerExample(day: CaffeineDay, closed: boolean) {
  // A dose on the other side of the day boundary can still be rising.
  return (
    !closed &&
    !day.todayEntries.length &&
    day.activeNow < 0.5 &&
    day.doses.every((d) => d.at + timeToPeakMs(day.params) < day.now)
  );
}

/** The forecast starts at the same instant as the gauges. Draft servings
 * exist only in the model copy, never in the user's log or suggestions. */
export function projectHorizon(day: CaffeineDay, target: number, extraMg?: number) {
  const { now, bedtime, params } = day;
  const doses = extraMg === undefined ? day.doses : [...day.doses, { at: now, mg: extraMg }];
  const hours = Math.min(24, Math.max(8, Math.ceil((bedtime - now) / (4 * HOUR)) * 4));
  const end = now + hours * HOUR;
  const series = sampleCurve(doses, now, end, 5 * MINUTE, params);
  const baseline =
    extraMg !== undefined && day.doses.length ? sampleCurve(day.doses, now, end, 5 * MINUTE, params) : [];
  const { at, mg } = projectedPeak(doses, now, params);
  const peak = { t: at, mg };
  const peakIndex = (at - now) / (5 * MINUTE);
  const top = Math.max(25, Math.ceil(peak.mg / 25) * 25);
  // Show an approximate crossing after the peak, never the early rise.
  // A zero target has no finite crossing for this model.
  const crossing = target > 0 && peak.mg > target ? timeUnder(doses, now, target, params) : null;
  const belowAt = crossing === null ? null : Math.ceil(crossing / MINUTE) * MINUTE;
  return {
    series,
    baseline,
    hours,
    peak,
    peakIndex,
    top,
    belowAt,
    bedtimeMg: activeAt(doses, bedtime, params),
  };
}
