import type { Settings } from '../data/types';
import type { CaffeineEntry } from '../metrics/caffeine';
import type { ArchiveDay } from '../metrics/caffeine/derive';
import { activeAt } from '../metrics/caffeine/model';
import { DAY } from '../lib/time';
import { MIN_NIGHTS } from '../rest';
import type { Readings, Source } from './model';

export type BedtimePair = { source: Source; asleepMin: number; mg: number; key: string };

// Compare duration, not the different providers' scores. Match the Today model,
// excluding unfinished logs, drinks after planned bedtime and missing diary days.
export function pairNights(
  days: readonly ArchiveDay[],
  entries: readonly CaffeineEntry[],
  readings: Readings,
  settings: Pick<Settings, 'halfLifeHours'>,
) {
  const pairs: BedtimePair[] = [];
  for (const day of days) {
    const night = readings[day.key];
    if (
      !night ||
      !day.entries.length ||
      night.wakeAt <= day.bedtime ||
      day.entries.some((e) => e.startAt > day.bedtime)
    )
      continue;
    const doses = entries
      .filter((e) => e.startAt >= day.start - 3 * DAY && e.startAt <= day.bedtime)
      .map((e) => ({ at: e.startAt, mg: e.value }));
    const mg = activeAt(doses, day.bedtime, { halfLifeHours: settings.halfLifeHours });
    pairs.push({ key: day.key, source: night.source, asleepMin: night.asleepMin, mg });
  }
  return pairs;
}

function typical(group: number[]) {
  const sorted = [...group].sort((a, b) => a - b);
  const i = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[i]! : Math.round((sorted[i - 1]! + sorted[i]!) / 2);
}

export function compareSleep(pairs: BedtimePair[], source: Source, target: number) {
  const same = pairs.filter((n) => n.source === source);
  const within = same.filter((n) => n.mg <= target).map((n) => n.asleepMin);
  const above = same.filter((n) => n.mg > target).map((n) => n.asleepMin);
  if (Math.min(within.length, above.length) < MIN_NIGHTS) return null;
  return {
    within: typical(within),
    above: typical(above),
    withinCount: within.length,
    aboveCount: above.length,
  };
}
