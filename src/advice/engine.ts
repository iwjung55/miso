/** Day-to-day forecasts are descriptive. Only an explicit request for a
 * timing scenario compares a hypothetical intake with the existing log.
 * See docs/evidence.md for the distinction between evidence and UI policy. */
import type { Settings } from '../data/types';
import type { CaffeineEntry } from '../metrics/caffeine';
import type { CaffeineDay } from '../metrics/caffeine/derive';
import { activeAt, projectedPeak, timeToPeakMs } from '../metrics/caffeine/model';
import { MINUTE, shiftLogicalDay } from '../lib/time';
import { checkLimits, localMinute, profileFor, type Block, type Profile } from './profile';
import { dayWindows, inHours, planFirstDrink, type FirstDrink, type FocusWindow } from './focus';

export {
  ASSUMED_WEIGHT_KG,
  CEILING_MG_PER_KG,
  DEFAULT_FOCUS_END_MIN,
  DEFAULT_FOCUS_START_MIN,
  FLOOR_MG_PER_KG,
  MAX_DAILY_MG_PER_KG,
  MAX_DOSE_MG,
  MAX_DOSE_MG_PER_KG,
  MIN_GAP_MS,
  checkLimits,
  profileFor,
  type Block,
  type Profile,
} from './profile';

export interface Option {
  label: string;
  mg: number;
  drinkId?: string;
}

export type Verdict =
  | { kind: 'have-now'; option: Option; inRangeUntil: number | null }
  | { kind: 'top-up'; option: Option; at: number }
  | { kind: 'set'; until: number | null }
  | { kind: 'skip-high' }
  | { kind: 'wait'; reason: 'rising' | 'low' | 'late' | 'schedule' }
  | { kind: 'done'; reason: 'sleep' | 'daily' }
  | { kind: 'outside'; nextStart: number; when: 'before' | 'after' };

export interface Advice {
  verdict: Verdict;
  profile: Profile;
  /** First projected fall below the range during the requested hours. */
  dipAt: number | null;
  peakAhead: { mg: number; at: number };
  bedtime: number;
  windows: FocusWindow[];
  firstDrink: FirstDrink | null;
}

/** For an optional scenario, choose the smallest available serving that
 * adds at least one 15-minute interval in the modeled range. This is a
 * display rule, not evidence that time in range improves performance. */
export function advise(
  entries: readonly CaffeineEntry[],
  settings: Settings,
  day: CaffeineDay,
  options: readonly Option[] = [],
  exploreTiming = false,
): Advice {
  const profile = profileFor(entries, settings, day);
  const { focusStart, focusEnd, floorMg, ceilingMg } = profile;
  const { now, bedtime, activeNow, doses, params } = day;
  const windowEnd = Math.min(focusEnd, bedtime);
  const scoreFrom = Math.max(now, focusStart);
  const windows = dayWindows(day, profile, settings);
  const peakAhead = projectedPeak(doses, now, params);
  const dipAt =
    windows.find((w) => {
      if (w.end <= scoreFrom || w.end > windowEnd) return false;
      // The last sample in a run may already be stale between chart ticks.
      if (w.start < scoreFrom && activeAt(doses, scoreFrom, params) < floorMg) return false;
      return activeAt(doses, w.end, params) < floorMg;
    })?.end ?? null;
  const result = (verdict: Verdict, firstDrink: FirstDrink | null = null): Advice => ({
    verdict,
    profile,
    dipAt,
    peakAhead,
    bedtime,
    windows,
    firstDrink,
  });

  if (focusStart >= windowEnd) return result({ kind: 'wait', reason: 'schedule' });
  if (now >= windowEnd) {
    const nextStart = shiftLogicalDay(focusStart, 1, localMinute(focusStart));
    return result({ kind: 'outside', nextStart, when: 'after' });
  }
  if (now < focusStart) {
    const plan = exploreTiming && !day.todayEntries.length ? planFirstDrink(entries, settings, profile, day) : null;
    return result({ kind: 'outside', nextStart: focusStart, when: 'before' }, plan);
  }

  if (day.todayTotal >= profile.maxDailyMg) return result({ kind: 'done', reason: 'daily' });
  if (day.activeAtBedtime > settings.bedtimeTargetMg || now + timeToPeakMs(params) > bedtime) {
    return result({ kind: 'done', reason: 'sleep' });
  }
  if (activeNow >= ceilingMg || peakAhead.mg > ceilingMg) return result({ kind: 'skip-high' });
  if (peakAhead.mg > activeNow + 5) return result({ kind: 'wait', reason: 'rising' });
  if (!exploreTiming) {
    return result(activeNow >= floorMg ? { kind: 'set', until: dipAt } : { kind: 'wait', reason: 'low' });
  }

  const baseline = inHours(windows, scoreFrom, windowEnd);
  const blocks = new Set<Block | null>();
  const seen = new Set<number>();
  type Candidate = { option: Option; at: number; gain: number; until: number };
  const candidates: Candidate[] = [];
  for (const option of options) {
    if (option.mg < 10 || option.mg > day.referenceDose.mg || seen.has(option.mg) || option.label.length > 60)
      continue;
    seen.add(option.mg);
    for (const offset of [0, 30, 60, 90, 120]) {
      const at = now + offset * MINUTE;
      if (at > windowEnd - 30 * MINUTE) break;
      const block = checkLimits(option.mg, at, day, profile, settings);
      if (at === now) blocks.add(block);
      if (block) continue;
      const projected = dayWindows({ ...day, doses: [...doses, { at, mg: option.mg }] }, profile, settings);
      const gain = inHours(projected, scoreFrom, windowEnd) - baseline;
      const last = projected.at(-1);
      if (last && last.end > at && gain >= 15 * MINUTE) {
        candidates.push({ option, at, gain, until: Math.min(windowEnd, last.end) });
      }
    }
  }

  const best = candidates.sort((a, b) => a.option.mg - b.option.mg || b.gain - a.gain || a.at - b.at)[0];
  if (best) {
    if (best.at === now) return result({ kind: 'have-now', option: best.option, inRangeUntil: best.until });
    return result({ kind: 'top-up', option: best.option, at: best.at });
  }

  if (activeNow >= floorMg) return result({ kind: 'set', until: dipAt });
  if (now > windowEnd - 30 * MINUTE) return result({ kind: 'wait', reason: 'late' });
  if (!blocks.has(null) && !blocks.has('gap') && !blocks.has('jitters')) {
    if (blocks.has('sleep')) return result({ kind: 'done', reason: 'sleep' });
  }
  return result({ kind: 'wait', reason: 'low' });
}

export type TagTone = 'good' | 'neutral' | 'warn';
export interface Tag {
  tone: TagTone;
  text: string;
}

/** Factual comparisons only. Tags are for a drink logged now. */
export function tagFor(mg: number, advice: Advice, day: CaffeineDay, settings: Settings): Tag {
  const p = advice.profile;
  const block = checkLimits(mg, day.now, day, p, settings);
  if (block === 'dose') return { tone: 'warn', text: `Over ${p.maxDoseMg} mg per drink` };
  if (block === 'daily') return { tone: 'warn', text: 'Over daily limit' };
  if (block === 'sleep') {
    if (day.now >= day.bedtime) return { tone: 'warn', text: 'Past bedtime' };
    if (day.now + timeToPeakMs(day.params) > day.bedtime) return { tone: 'warn', text: 'Peaks after bedtime' };
    return { tone: 'warn', text: 'Over bedtime target' };
  }
  if (block === 'jitters') return { tone: 'warn', text: 'Above modeled range' };
  if (block === 'gap') return { tone: 'neutral', text: 'Within 45 min of last drink' };
  const bed = activeAt([...day.doses, { at: day.now, mg }], day.bedtime, day.params);
  return { tone: 'neutral', text: `≈${Math.round(bed / 5) * 5} mg at bedtime` };
}

export type SleepImpact = 'low' | 'some' | 'high';

/** Coarse comparison against a personal target, not a sleep measurement. */
export function sleepImpact(day: CaffeineDay, settings: Settings): SleepImpact {
  const bed = day.activeAtBedtime;
  if (bed <= settings.bedtimeTargetMg) return 'low';
  if (bed <= settings.bedtimeTargetMg * 2) return 'some';
  return 'high';
}
