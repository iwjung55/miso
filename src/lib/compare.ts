import { dayWindows, inHours } from '../advice/focus';
import { checkLimits, type Advice } from '../advice/engine';
import type { Settings } from '../data/types';
import type { CaffeineDay } from '../metrics/caffeine/derive';
import { activeAt, type Dose } from '../metrics/caffeine/model';
import { MINUTE } from './time';

export function duration(ms: number) {
  const m = Math.round(Math.abs(ms) / MINUTE);
  return m < 60 ? m + ' min' : Math.floor(m / 60) + 'h' + (m % 60 ? ' ' + (m % 60) + 'm' : '');
}
/** A read-only counterfactual. Compare the same modeled hours, not the
 * duration of the whole caffeine curve outside those hours. */
export function compare(day: CaffeineDay, advice: Advice, settings: Settings, extra: Dose) {
  const { profile: p, windows } = advice;
  const doses = [...day.doses, extra];
  const afterWindows = dayWindows({ ...day, doses }, p, settings);
  const end = Math.min(day.bedtime, p.focusEnd);
  const start = Math.max(day.now, p.focusStart);
  const before = inHours(windows, start, end);
  const after = inHours(afterWindows, start, end);
  return {
    before,
    after,
    gain: after - before,
    bed: activeAt(doses, day.bedtime, day.params),
    block: checkLimits(extra.mg, extra.at, day, p, settings),
  };
}
