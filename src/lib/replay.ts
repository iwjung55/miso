import { planningEntry } from './servings';
import type { CaffeineDay } from '../metrics/caffeine/derive';
import { activeAt, type Dose } from '../metrics/caffeine/model';
import { HOUR } from './time';

export type Replay = 'earlier' | 'half' | 'skip';
/** Change exactly one dose. Identical drinks logged at the same time are separate facts. */
export function replayLast(day: CaffeineDay, mode: Replay) {
  const last = day.todayEntries.reduce<(typeof day.todayEntries)[number] | undefined>(
    (prev, e) => (!prev || e.startAt >= prev.startAt ? e : prev),
    undefined,
  );
  if (!last || !planningEntry(last) || last.startAt >= day.bedtime) return null;
  const index = day.doses.findIndex((d) => d.at === last.startAt && d.mg === last.value);
  if (index < 0) return null;
  const when = last.startAt - 2 * HOUR;
  const canMove = when >= day.dayStart;
  const replacement: Dose | null =
    mode === 'skip'
      ? null
      : mode === 'earlier' && canMove
        ? { at: when, mg: last.value }
        : { at: last.startAt, mg: last.value / 2 };
  const doses = day.doses.slice();
  doses.splice(index, 1, ...(replacement ? [replacement] : []));
  return { last, canMove, replacement, doses, bed: activeAt(doses, day.bedtime, day.params) };
}
