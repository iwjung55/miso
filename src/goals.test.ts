import { describe, expect, it } from 'vitest';
import { editGoal, goalError, validDay, GOAL_LIMITS } from './goals';
import { logicalDayKey } from './lib/time';

describe('private plans', () => {
  it('accepts real, canonical dates, including leap days, without a zone conversion', () => {
    expect(validDay('2024-02-29')).toBe(true);
    for (const bad of ['2025-02-29', '2025-04-31', '2026-12-00', '2026-2-02', '__proto__', '2026-01-01T01:00']) {
      expect(validDay(bad)).toBe(false);
    }
  });

  it('keeps a late-night check-in with the plan it belongs to', () => {
    const start = new Date(2026, 11, 31, 18).getTime();
    const end = new Date(2027, 0, 1, 1).getTime();
    const key = logicalDayKey(start, 240);
    const plan = editGoal(key, undefined, { title: '  Finish the draft  ', motivation: 'Time off tomorrow' }, start);
    const checked = editGoal(logicalDayKey(end, 240), plan, { outcome: 'partial', reflection: '  Halfway  ' }, end);
    expect(checked).toEqual({
      day: '2026-12-31',
      title: 'Finish the draft',
      motivation: 'Time off tomorrow',
      outcome: 'partial',
      reflection: 'Halfway',
      updatedAt: end,
    });
    expect(plan.outcome).toBeUndefined();
    const reopened = editGoal(key, checked, { outcome: undefined }, end);
    expect(reopened.updatedAt).toBeGreaterThan(checked.updatedAt);
    expect(reopened.outcome).toBeUndefined();
    expect(reopened.reflection).toBe('Halfway');
  });

  it('allows either a goal or a stand-alone check-in and enforces field lengths', () => {
    const goal = editGoal('2026-12-31', undefined, {}, 1);
    expect(goalError(goal)).not.toBeNull();
    expect(goalError({ ...goal, outcome: 'missed' })).toBeNull();
    for (const [field, max] of Object.entries(GOAL_LIMITS)) {
      expect(goalError({ ...goal, [field]: 'a'.repeat(max) })).toBeNull();
      expect(goalError({ ...goal, [field]: 'a'.repeat(max + 1) })).toContain(
        field === 'nextStep' ? 'next step' : field,
      );
    }
  });
});

it('retains one-day hours through a check-in, then clears them on request', () => {
  const plan = editGoal('2026-08-05', undefined, { title: 'Prepare', hours: { start: 1320, end: 60 } }, 1);
  expect(goalError(plan)).toBeNull();
  expect(editGoal(plan.day, plan, { outcome: 'partial' }, 2).hours).toEqual(plan.hours);
  expect(editGoal(plan.day, plan, { hours: undefined }, 2).hours).toBeUndefined();
  expect(goalError({ ...plan, hours: { start: -1, end: 1800 } })).toBeTruthy();
});
