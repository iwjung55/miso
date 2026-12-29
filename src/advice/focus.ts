/** Modeled time in a caffeine range. No measures of concentration are collected. */
import type { Settings } from '../data/types';
import { DAY, HOUR, MINUTE, shiftLogicalDay } from '../lib/time';
import type { CaffeineEntry } from '../metrics/caffeine';
import { archive, type ArchiveDay, type CaffeineDay, mostFrequentDose, toDoses } from '../metrics/caffeine/derive';
import { activeAt, type Dose, type ModelParams } from '../metrics/caffeine/model';
import { atMinute, checkLimits, firstDrinks, medianClock, type Profile, profileFor } from './profile';

const STEP = 5 * MINUTE;

export interface FocusWindow {
  start: number;
  /** Exclusive: first out-of-range sample or the end of the plot. */
  end: number;
  peakAt: number;
  peakMg: number;
}

/** Each sample represents the interval up to the next sample. */
export function focusWindows(
  doses: readonly Dose[],
  params: ModelParams,
  floorMg: number,
  ceilingMg: number,
  from: number,
  to: number,
  stepMs = STEP,
): FocusWindow[] {
  if (!Number.isFinite(stepMs) || stepMs < 1) throw new RangeError('Expected a positive step in milliseconds');
  const windows: FocusWindow[] = [];
  let run: FocusWindow | null = null;
  for (let t = from; t < to; t += stepMs) {
    const mg = activeAt(doses, t, params);
    if (mg >= floorMg && mg <= ceilingMg) {
      if (!run) run = { start: t, end: t, peakAt: t, peakMg: mg };
      run.end = Math.min(t + stepMs, to);
      if (mg > run.peakMg) {
        run.peakMg = mg;
        run.peakAt = t;
      }
    } else if (run) {
      if (run.end - run.start >= 15 * MINUTE) windows.push(run);
      run = null;
    }
  }
  if (run && run.end - run.start >= 15 * MINUTE) windows.push(run);
  return windows;
}

/** Milliseconds in the intersection of a schedule with disjoint windows. */
export function inHours(windows: readonly FocusWindow[], from: number, to: number): number {
  return windows.reduce((sum, w) => sum + Math.max(0, Math.min(to, w.end) - Math.max(from, w.start)), 0);
}

export function dayWindows(
  day: Pick<CaffeineDay, 'dayStart' | 'doses' | 'params'>,
  profile: Profile,
  settings: Settings,
): FocusWindow[] {
  const end = shiftLogicalDay(day.dayStart, 1, settings.dayStartMin);
  return focusWindows(day.doses, day.params, profile.floorMg, profile.ceilingMg, day.dayStart, end);
}

export interface FocusDay extends ArchiveDay {
  windows: FocusWindow[];
}

/** Same assumptions and carry-over as Today. Earlier profiles only learn from
 * the drinks that preceded each day. No future day contributes to a strip. */
export function focusHistory(
  entries: readonly CaffeineEntry[],
  settings: Settings,
  now: number,
  days = 14,
): FocusDay[] {
  const params = { halfLifeHours: settings.halfLifeHours };
  return archive(entries, settings, now, days).map((day) => {
    const dayStart = day.start;
    const end = shiftLogicalDay(dayStart, 1, settings.dayStartMin);
    const doses = toDoses(
      entries.filter((e) => e.startAt >= dayStart - 3 * DAY && e.startAt < end && e.startAt <= now + MINUTE),
    );
    const profile = profileFor(entries, settings, { dayStart });
    return { ...day, windows: dayWindows({ dayStart, doses, params }, profile, settings) };
  });
}

export function typicalWindow(history: readonly Pick<FocusDay, 'windows'>[], settings: Settings) {
  const longest: FocusWindow[] = [];
  for (const day of history) {
    if (day.windows.length) {
      longest.push(day.windows.reduce((a, b) => (a.end - a.start >= b.end - b.start ? a : b)));
    }
  }
  const count = longest.length;
  if (count < 3) return { count, startMin: null, endMin: null };
  return {
    count,
    startMin: medianClock(
      longest.map((w) => w.start),
      settings.dayStartMin,
    ),
    endMin: medianClock(
      longest.map((w) => w.end),
      settings.dayStartMin,
      1,
      true,
    ),
  };
}

/** Search backwards so ties favor the latest time. Never relax a limit to
 * reach the range. If a drink cannot reach it by the start, maximize time in
 * range during the first three focus hours instead. */
export function bestFirstDrinkTime(
  usualMg: number,
  settings: Settings,
  profile: Profile,
  day: CaffeineDay,
): number | null {
  const { focusStart, focusEnd, floorMg, ceilingMg } = profile;
  const from = Math.max(day.now, day.dayStart, focusStart - 3 * HOUR);
  const to = Math.min(focusStart + 3 * HOUR, day.bedtime, focusEnd);
  if (day.todayEntries.length || from > focusStart || focusStart >= to) return null;
  if (activeAt(day.doses, focusStart, day.params) >= floorMg) return null;
  let best: number | null = null;
  let mostTime = -1;
  for (let at = focusStart; at >= from; at -= STEP) {
    if (checkLimits(usualMg, at, day, profile, settings)) continue;
    const doses = [...day.doses, { at, mg: usualMg }];
    const startMg = activeAt(doses, focusStart, day.params);
    if (startMg >= floorMg && startMg <= ceilingMg) return at;
    const windows = focusWindows(doses, day.params, floorMg, ceilingMg, focusStart, to);
    const duration = windows.reduce((sum, w) => sum + w.end - w.start, 0);
    if (duration > mostTime) {
      best = at;
      mostTime = duration;
    }
  }
  return best;
}

export interface FirstDrink {
  label: string;
  mg: number;
  at: number;
  reachesByStart: boolean;
  /** Median first intake on prior logged days, mapped onto today. */
  usualAt: number | null;
  /** Modeled window start for the proposed drink, or null if none. */
  inRangeAt: number | null;
}

export function planFirstDrink(
  entries: readonly CaffeineEntry[],
  settings: Settings,
  profile: Profile,
  day: CaffeineDay,
): FirstDrink | null {
  const firsts = firstDrinks(entries, day.dayStart, settings.dayStartMin);
  const { label, mg } = mostFrequentDose(firsts);
  const at = bestFirstDrinkTime(mg, settings, profile, day);
  if (at === null) return null;
  const doses = [...day.doses, { at, mg }];
  const stop = Math.min(profile.focusEnd, day.bedtime);
  const windows = focusWindows(doses, day.params, profile.floorMg, profile.ceilingMg, at, stop);
  const start = windows.find((w) => w.end > profile.focusStart)?.start ?? null;
  const usualAt =
    firsts.length < 3
      ? null
      : atMinute(
          day.dayStart,
          medianClock(
            firsts.map((e) => e.startAt),
            settings.dayStartMin,
          ),
          settings.dayStartMin,
        );
  return {
    label,
    mg,
    at,
    usualAt,
    reachesByStart: start !== null && start <= profile.focusStart,
    inRangeAt: start,
  };
}
