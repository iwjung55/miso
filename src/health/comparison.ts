import { localMinute } from '../advice/profile';
import type { Settings } from '../data/types';
import { matchesDay, type FreeDays } from '../freeDays';
import type { CaffeineEntry } from '../metrics/caffeine';
import { toDoses, type ArchiveDay } from '../metrics/caffeine/derive';
import { activeAt, timeToPeakMs } from '../metrics/caffeine/model';
import { DAY, shiftLogicalDay } from '../lib/time';
import { MIN_NIGHTS } from '../rest';
import type { Readings, Source } from './model';

export type BedtimePair = { source: Source; asleepMin: number; mg: number; key: string };
type MatchSettings = Pick<Settings, 'halfLifeHours'> & Partial<Pick<Settings, 'dayStartMin' | 'bedtimeMin'>>;
export type NightMatch = { diary: 'drinks' | 'free' | 'unknown' } & (
  | { status: 'matched'; pair: BedtimePair }
  | {
      status: 'no-reading' | 'no-log' | 'early-wake' | 'bedtime-mismatch' | 'clock-change' | 'late-dose';
      pair?: never;
    }
);

// A drink taken near or after bed can look small at bedtime and peak during sleep.
export function peaksAfterBedtime(
  day: ArchiveDay,
  settings: Pick<Settings, 'halfLifeHours'>,
  overnight?: { entries: readonly CaffeineEntry[]; wakeAt: number },
) {
  const peakDelay = timeToPeakMs(settings);
  // Only device readings have a wake time. A drink can precede that wake
  // even after the diary resets, or follow it while still on the same page.
  const wakeAt = overnight?.wakeAt ?? Infinity;
  const late = (e: CaffeineEntry) => e.startAt < wakeAt && e.startAt + peakDelay > day.bedtime;
  return day.entries.some(late) || (overnight !== undefined && overnight.entries.some(late));
}

export function bedtimeMg(
  day: ArchiveDay,
  entries: readonly CaffeineEntry[],
  settings: Pick<Settings, 'halfLifeHours'>,
) {
  const doses = toDoses(entries.filter((e) => e.startAt >= day.start - 3 * DAY && e.startAt <= day.bedtime));
  return activeAt(doses, day.bedtime, settings);
}

// A spring gap can move bedtime into the next diary day, or move the
// reset past bedtime. Never attribute a new day's drink to the old one.
function displacedBedtime(day: ArchiveDay, { bedtimeMin, dayStartMin }: MatchSettings) {
  if (bedtimeMin !== undefined && localMinute(day.bedtime) !== bedtimeMin) return true;
  return (
    dayStartMin !== undefined &&
    (day.bedtime < day.start || day.bedtime >= shiftLogicalDay(day.start, 1, dayStartMin))
  );
}

// Readings are keyed by the evening before the local wake date. Use completed
// diary days only. A confirmed day without drinks can still have carryover.
export function matchNights(
  days: readonly ArchiveDay[],
  entries: readonly CaffeineEntry[],
  readings: Readings,
  settings: MatchSettings,
  freeDays?: FreeDays,
) {
  const nights: Record<string, NightMatch> = {};
  const pairs: BedtimePair[] = [];
  for (const day of days) {
    const key = day.key;
    const night = readings[key];
    const logged = day.entries.some((entry) => !night || entry.startAt < night.wakeAt);
    const free =
      !day.entries.length &&
      settings.dayStartMin !== undefined &&
      matchesDay(freeDays?.[key], key, settings.dayStartMin);
    const diary = logged ? 'drinks' : free ? 'free' : 'unknown';
    // A midnight reset can put 00:30 at the start of the preceding date.
    // Never pair that bedtime with a wake at or beyond the next local one.
    const nextBedtime = shiftLogicalDay(day.bedtime, 1, settings.bedtimeMin ?? localMinute(day.bedtime));
    if (!night) nights[key] = { status: 'no-reading', diary };
    else if (displacedBedtime(day, settings)) nights[key] = { status: 'clock-change', diary };
    else if (night.wakeAt <= day.bedtime) nights[key] = { status: 'early-wake', diary };
    else if (night.wakeAt >= nextBedtime) nights[key] = { status: 'bedtime-mismatch', diary };
    else if (diary === 'unknown') nights[key] = { status: 'no-log', diary };
    else if (peaksAfterBedtime(day, settings, { entries, wakeAt: night.wakeAt })) {
      nights[key] = { status: 'late-dose', diary };
    } else {
      const mg = bedtimeMg(day, entries, settings);
      const pair = { key, source: night.source, asleepMin: night.asleepMin, mg };
      nights[key] = { status: 'matched', diary, pair };
      pairs.push(pair);
    }
  }
  return { nights, pairs };
}

export function pairNights(
  days: readonly ArchiveDay[],
  entries: readonly CaffeineEntry[],
  readings: Readings,
  settings: MatchSettings,
  freeDays?: FreeDays,
) {
  return matchNights(days, entries, readings, settings, freeDays).pairs;
}

function typical(group: number[]) {
  const sorted = [...group].sort((a, b) => a - b);
  const i = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[i]! : Math.round((sorted[i - 1]! + sorted[i]!) / 2);
}

export function sleepGroups(pairs: readonly BedtimePair[], source: Source, target: number) {
  const same = pairs.filter((n) => n.source === source);
  const within = same.filter((n) => n.mg <= target).map((n) => n.asleepMin);
  const above = same.filter((n) => n.mg > target).map((n) => n.asleepMin);
  const counts = { withinCount: within.length, aboveCount: above.length };
  const comparison = Math.min(within.length, above.length) < MIN_NIGHTS
    ? null
    : { ...counts, within: typical(within), above: typical(above) };
  return { ...counts, comparison };
}

export function compareSleep(pairs: readonly BedtimePair[], source: Source, target: number) {
  return sleepGroups(pairs, source, target).comparison;
}
