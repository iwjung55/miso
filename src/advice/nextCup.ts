import type { Settings } from '../data/types';
import { MINUTE } from '../lib/time';
import type { CaffeineDay } from '../metrics/caffeine/derive';
import { doseActiveAfter } from '../metrics/caffeine/model';
import type { Advice } from './engine';
import { checkLimits, MIN_GAP_MS, type Block } from './profile';

type NoWindow = { readyAt: null; latestAt: null };
type CupWindow = { readyAt: number; latestAt: number; ifNowAtBedtime: number };

export type CupPlan =
  | (NoWindow & { kind: 'closed' | 'past-bedtime'; reason: null; ifNowAtBedtime: null })
  | (NoWindow & { kind: 'blocked'; reason: Block; ifNowAtBedtime: number })
  | (CupWindow & { kind: 'wait'; reason: 'rising' | 'gap' | 'jitters' })
  | (CupWindow & { kind: 'open'; reason: null });

/** A preview for exactly one serving. Changing the menu order must not
 * change the reference drink or the modeled amount at bedtime. */
export function nextCup(
  day: CaffeineDay,
  advice: Advice,
  settings: Settings,
  closed: boolean,
): CupPlan {
  const { now, bedtime, doses, params, activeAtBedtime, cutoff } = day;
  const doseMg = day.referenceDose.mg;
  const none = { readyAt: null, latestAt: null, ifNowAtBedtime: null, reason: null };
  if (closed) return { ...none, kind: 'closed' };
  if (now >= bedtime) return { ...none, kind: 'past-bedtime' };

  const ifNowAtBedtime = activeAtBedtime + doseActiveAfter(doseMg, bedtime - now, params);
  const blocked = (reason: Block): CupPlan => ({ ...none, kind: 'blocked', reason, ifNowAtBedtime });
  const limitAt = (at: number) => checkLimits(doseMg, at, day, advice.profile, settings);
  const limit = limitAt(now);
  if (limit === 'dose' || limit === 'daily' || limit === 'sleep') return blocked(limit);

  if (cutoff.kind !== 'latest') return blocked('sleep');
  const latestAt = Math.max(now, Math.floor(cutoff.at / MINUTE) * MINUTE);
  const rising = advice.peakAhead.mg > day.activeNow + 5;
  const reason = rising ? 'rising' : limit;
  if (!reason) return { kind: 'open', reason: null, readyAt: now, latestAt, ifNowAtBedtime };

  // Round the start up and the cutoff down so every displayed minute fits.
  const spaced = doses.reduce((t, d) => Math.max(t, d.at + MIN_GAP_MS), now);
  const start = Math.max(spaced, rising ? advice.peakAhead.at : now);
  let readyAt = Math.ceil(start / MINUTE) * MINUTE;
  if (readyAt > latestAt) return blocked('sleep');
  if (limitAt(readyAt)) {
    // The peak from an overlapping serving can still be too high after
    // the spacing rule clears. Search for the first qualifying minute.
    const lastLimit = limitAt(latestAt);
    if (lastLimit) return blocked(lastLimit);
    let hi = latestAt;
    while (readyAt < hi) {
      const mid = Math.floor((readyAt + hi) / (2 * MINUTE)) * MINUTE;
      if (limitAt(mid)) readyAt = mid + MINUTE;
      else hi = mid;
    }
  }
  return { kind: 'wait', reason, readyAt, latestAt, ifNowAtBedtime };
}
