/**
 * One private plan and check-in per logical day, independent of caffeine.
 * The key is the date the person chose. Later changes to time zone or day
 * start never move their writing to a different date.
 */
export type Outcome = 'complete' | 'partial' | 'missed';

export interface Goal {
  day: string;
  title: string;
  motivation: string;
  /** Optional one-day override of the usual hours, in local clock minutes. */
  hours?: { start: number; end: number };
  outcome?: Outcome;
  reflection: string;
  nextStep?: string;
  updatedAt: number;
}

export type GoalPatch = Partial<Omit<Goal, 'day' | 'updatedAt'>>;
export const GOAL_LIMITS = { title: 80, motivation: 120, reflection: 200, nextStep: 80 } as const;

export function validDay(day: string): boolean {
  if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const date = new Date(day + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === day;
}

/** Used both for local edits and for individual rows in a restored backup. */
export function goalError(goal: Goal): string | null {
  if (!goal || !validDay(goal.day)) return 'Choose a valid day.';
  if (!Number.isSafeInteger(goal.updatedAt) || goal.updatedAt < 0 || goal.updatedAt > 8.64e15) {
    return 'Invalid check-in timestamp.';
  }
  if (
    goal.hours !== undefined &&
    (!goal.hours ||
      ![goal.hours.start, goal.hours.end].every((v) => Number.isInteger(v) && v >= 0 && v < 1440) ||
      goal.hours.start === goal.hours.end)
  )
    return 'Choose two different times.';
  if (goal.outcome !== undefined && !['complete', 'partial', 'missed'].includes(goal.outcome)) {
    return 'Choose a check-in result.';
  }
  for (const field of ['title', 'motivation', 'reflection'] as const) {
    if (typeof goal[field] !== 'string' || goal[field].length > GOAL_LIMITS[field]) {
      return `Keep your ${field} to ${GOAL_LIMITS[field]} characters or fewer.`;
    }
  }
  if (
    goal.nextStep !== undefined &&
    (typeof goal.nextStep !== 'string' || goal.nextStep.length > GOAL_LIMITS.nextStep)
  )
    return 'Keep your next step to 80 characters or fewer.';
  if (
    !goal.nextStep?.trim() &&
    !goal.title.trim() &&
    !goal.motivation.trim() &&
    !goal.reflection.trim() &&
    !goal.outcome
  ) {
    return 'Write a goal or check in before saving.';
  }
  return null;
}

/** Keep only declared fields, so an imported object can't carry arbitrary payloads. */
export function editGoal(day: string, current: Goal | undefined, patch: GoalPatch, now: number): Goal {
  const merged = { ...current, ...patch };
  return {
    day,
    title: merged.title?.trim() ?? '',
    motivation: merged.motivation?.trim() ?? '',
    hours: merged.hours && { start: merged.hours.start, end: merged.hours.end },
    outcome: merged.outcome,
    nextStep: merged.nextStep?.trim() || undefined,
    reflection: merged.reflection?.trim() ?? '',
    updatedAt: Math.max(now, (current?.updatedAt ?? -1) + 1),
  };
}

/** Compare snapshots, including an absent day. A restored file or another
 * writer can have the same millisecond timestamp but different text. */
export function sameGoal(a: Goal | undefined, b: Goal | undefined): boolean {
  if (a === b) return true;
  return (
    !!a &&
    !!b &&
    a.day === b.day &&
    a.updatedAt === b.updatedAt &&
    a.title === b.title &&
    a.motivation === b.motivation &&
    a.hours?.start === b.hours?.start &&
    a.hours?.end === b.hours?.end &&
    a.outcome === b.outcome &&
    a.reflection === b.reflection &&
    a.nextStep === b.nextStep
  );
}
