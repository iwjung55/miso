import { validDay } from './goals';
import { dayStartForKey, HOUR, shiftLogicalDay } from './lib/time';

/** A confirmation covers one completed tracking day, independent of a goal
 * or morning rating. Preserve both bounds across travel and reset changes. */
export interface FreeDay {
  day: string;
  start: number;
  end: number;
  updatedAt: number;
}

export type FreeDays = Record<string, FreeDay>;

export function dayBounds(day: string, reset: number) {
  const start = dayStartForKey(day, reset);
  return { start, end: shiftLogicalDay(start, 1, reset) };
}

export function matchesDay(row: FreeDay | undefined, day: string, reset: number) {
  if (!row || row.day !== day) return false;
  const { start, end } = dayBounds(day, reset);
  return start === row.start && end === row.end;
}

export function validFreeDay(row: FreeDay): boolean {
  if (!row || !validDay(row.day)) return false;
  const { day, start, end, updatedAt } = row;
  const midnight = Date.parse(day + 'T00:00:00Z');
  return (
    [start, end, updatedAt].every(Number.isSafeInteger) &&
    start >= 0 &&
    start >= midnight - 14 * HOUR &&
    start < midnight + 36 * HOUR &&
    end - start >= 21 * HOUR &&
    end - start <= 27 * HOUR &&
    end <= Date.now() &&
    end <= updatedAt &&
    updatedAt <= Date.now() + 60000
  );
}

/** If a drink is backfilled, its day becomes unknown again after deletion.
 * Never infer a confirmed zero from the absence of a saved drink. */
export function withoutConflicts(days: FreeDays, at: number) {
  let next = days;
  for (const row of Object.values(days)) {
    if (at >= row.start && at < row.end) {
      if (next === days) next = { ...days };
      delete next[row.day];
    }
  }
  return next;
}
