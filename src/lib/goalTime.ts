import { atMinute, localMinute } from '../advice/profile';
import { bedtimeFor, formatClockMin, shiftLogicalDay } from './time';
import type { Goal } from '../goals';

export interface GoalTime {
  start: number;
  end: number;
}

/** One resolution for the editor, the live chart and a calendar export.
 * Date#setHours picks the first occurrence during a repeated autumn hour.
 * A missing spring hour must never move an event forward silently. */
export function resolveGoalTime(
  date: number,
  reset: number,
  bedtimeMin: number,
  hours: NonNullable<Goal['hours']>,
): { block: GoalTime; problem?: undefined } | { problem: string; block?: undefined } {
  const start = atMinute(date, hours.start, reset);
  const end = atMinute(date, hours.end, reset);
  if (localMinute(start) !== hours.start || localMinute(end) !== hours.end)
    return { problem: 'That time skips ahead when the clocks change. Choose a different time.' };
  if (
    start < date ||
    start >= end ||
    end >= shiftLogicalDay(date, 1, reset) ||
    start >= bedtimeFor(date, bedtimeMin, reset)
  ) {
    return {
      problem:
        'Start before bedtime (' +
        formatClockMin(bedtimeMin) +
        ') and finish before your day resets at ' +
        formatClockMin(reset) +
        '.',
    };
  }
  return { block: { start, end } };
}
