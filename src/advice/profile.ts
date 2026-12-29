import { planningEntry } from '../lib/servings';
import type { Settings } from '../data/types';
import type { CaffeineEntry } from '../metrics/caffeine';
import type { CaffeineDay } from '../metrics/caffeine/derive';
import { DEFAULT_DAILY_LIMIT_MG } from '../metrics/caffeine/constants';
import { activeAt, type Dose, timeToPeakMs } from '../metrics/caffeine/model';
import { logicalDayStart, MINUTE, shiftLogicalDay } from '../lib/time';

// Planning assumptions only. An active-caffeine range does not measure alertness.
// Intake references for healthy adults: https://www.efsa.europa.eu/en/topics/topic/caffeine
export const ASSUMED_WEIGHT_KG = 70;
export const FLOOR_MG_PER_KG = 1;
export const CEILING_MG_PER_KG = 3;
export const MAX_DOSE_MG_PER_KG = 3;
export const MAX_DOSE_MG = 200;
export const MAX_DAILY_MG_PER_KG = DEFAULT_DAILY_LIMIT_MG / ASSUMED_WEIGHT_KG;
export const MIN_GAP_MS = 45 * MINUTE;
export const DEFAULT_FOCUS_START_MIN = 9 * 60;
export const DEFAULT_FOCUS_END_MIN = 18 * 60;

export interface Profile {
  weightKg: number;
  weightKnown: boolean;
  /** Today's focus hours, epoch ms. */
  focusStart: number;
  focusEnd: number;
  startLearned: boolean;
  floorMg: number;
  ceilingMg: number;
  maxDoseMg: number;
  maxDailyMg: number;
  /** Legacy API name. Seven-day mean logged amount (mg/day) only.
   * It cannot estimate tolerance and never changes the model or limits. */
  tolerance: number;
}

export function localMinute(t: number) {
  const d = new Date(t);
  return d.getHours() * 60 + d.getMinutes();
}

export function atMinute(dayStart: number, min: number, dayStartMin: number) {
  const d = new Date(dayStart);
  if (min < dayStartMin) d.setDate(d.getDate() + 1);
  d.setHours(Math.floor(min / 60), min % 60, 0, 0);
  return d.getTime();
}

/** Median local clock time ordered relative to the logical day, even across midnight. */
export function medianClock(times: readonly number[], dayStartMin: number, grid = 1, endOfRun = false): number {
  const mins = times
    .map((t) => {
      const offset = (localMinute(t) - dayStartMin + 1440) % 1440;
      return endOfRun && offset === 0 ? 1440 : offset;
    })
    .sort((a, b) => a - b);
  const mid = Math.floor(mins.length / 2);
  const median = mins.length % 2 ? mins[mid]! : (mins[mid - 1]! + mins[mid]!) / 2;
  return (Math.min(endOfRun ? 1440 : 1440 - grid, Math.round(median / grid) * grid) + dayStartMin) % 1440;
}

export function firstDrinks(entries: readonly CaffeineEntry[], dayStart: number, dayStartMin: number) {
  const since = shiftLogicalDay(dayStart, -14, dayStartMin);
  const firsts = new Map<number, CaffeineEntry>();
  for (const e of entries) {
    if (e.startAt < since || e.startAt >= dayStart || !planningEntry(e)) continue;
    const key = logicalDayStart(e.startAt, dayStartMin);
    const previous = firsts.get(key);
    if (!previous || previous.startAt > e.startAt) firsts.set(key, e);
  }
  return [...firsts.values()];
}

export function profileFor(
  entries: readonly CaffeineEntry[],
  settings: Settings,
  day: Pick<CaffeineDay, 'dayStart'>,
): Profile {
  const { dayStartMin } = settings;
  const weightKg = settings.bodyWeightKg ?? ASSUMED_WEIGHT_KG;
  const clock = (min: number) => atMinute(day.dayStart, min, dayStartMin);
  const focusEnd = clock(settings.focusEndMin ?? DEFAULT_FOCUS_END_MIN);
  let focusStart = clock(settings.focusStartMin ?? DEFAULT_FOCUS_START_MIN);
  let startLearned = false;
  if (settings.focusStartMin === undefined) {
    const firsts = firstDrinks(entries, day.dayStart, dayStartMin);
    if (firsts.length >= 3) {
      const learned = clock(
        medianClock(
          firsts.map((e) => e.startAt),
          dayStartMin,
          15,
        ),
      );
      if (learned < focusEnd) {
        focusStart = learned;
        startLearned = true;
      }
    }
  }

  const weekAgo = shiftLogicalDay(day.dayStart, -7, dayStartMin);
  const tolerance =
    entries.reduce((s, e) => (e.startAt >= weekAgo && e.startAt < day.dayStart ? s + e.value : s), 0) / 7;
  return {
    weightKg,
    weightKnown: settings.bodyWeightKg !== undefined,
    focusStart,
    focusEnd,
    startLearned,
    floorMg: Math.round(FLOOR_MG_PER_KG * weightKg),
    ceilingMg: Math.round(CEILING_MG_PER_KG * weightKg),
    maxDoseMg: Math.min(MAX_DOSE_MG, Math.floor(MAX_DOSE_MG_PER_KG * weightKg)),
    maxDailyMg: Math.min(settings.dailyLimitMg, DEFAULT_DAILY_LIMIT_MG, Math.floor(MAX_DAILY_MG_PER_KG * weightKg)),
    tolerance,
  };
}

export type Block = 'sleep' | 'daily' | 'dose' | 'gap' | 'jitters';

/** With no further doses the sum has one peak (same two exponentials).
 * Search between intake and the latest possible peak. A 15-minute grid
 * can miss an overshoot between samples when several drinks overlap. */
function exceedsCeiling(doses: Dose[], at: number, day: CaffeineDay, ceiling: number) {
  const level = (t: number) => activeAt(doses, t, day.params);
  let lo = at;
  let hi = at + timeToPeakMs(day.params);
  if (level(lo) > ceiling || level(hi) > ceiling) return true;
  while (hi - lo > 1000) {
    const third = (hi - lo) / 3;
    const a = level(lo + third);
    const b = level(hi - third);
    if (Math.max(a, b) > ceiling) return true;
    if (a < b) lo += third;
    else hi -= third;
  }
  return false;
}

/** Limits constrain proposed next drinks only. Logging a fact is always allowed. */
export function checkLimits(
  mg: number,
  at: number,
  day: CaffeineDay,
  p: Profile,
  settings: Settings,
): Block | null {
  if (!Number.isFinite(mg) || mg <= 0 || mg > p.maxDoseMg) return 'dose';
  if (day.todayTotal + mg > p.maxDailyMg) return 'daily';
  if (at + timeToPeakMs(day.params) > day.bedtime) return 'sleep';
  const doses = [...day.doses, { at, mg }];
  if (activeAt(doses, day.bedtime, day.params) > settings.bedtimeTargetMg) return 'sleep';
  if (day.doses.some((d) => at < d.at + MIN_GAP_MS)) return 'gap';
  if (exceedsCeiling(doses, at, day, p.ceilingMg)) return 'jitters';
  return null;
}
