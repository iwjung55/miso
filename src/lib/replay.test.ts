import { it, expect } from 'vitest';
import { deriveDay } from '../metrics/caffeine/derive';
import { replayLast } from './replay';
import { HOUR } from './time';
const at = (h: number) => new Date(2026, 7, 10, h).getTime();
const drink = (h: number) => ({
  id: String(h),
  startAt: at(h),
  value: 97,
  metric: 'caffeine' as const,
  createdAt: at(h),
  updatedAt: at(h),
  data: { v: 1 as const, label: 'Tea' },
  tz: 'UTC',
});
const plan = {
  v: 1 as const,
  bedtimeMin: 1380,
  dayStartMin: 240,
  dailyLimitMg: 400,
  halfLifeHours: 5,
  bedtimeTargetMg: 30,
};
it('replays just the most recent serving without changing the log or dropping a duplicate', () => {
  const day = deriveDay([drink(15), { ...drink(15), id: '2' }, drink(8)], plan, at(17));
  const original = structuredClone(day);
  const half = replayLast(day, 'half')!,
    skip = replayLast(day, 'skip')!,
    early = replayLast(day, 'earlier')!;
  expect(skip.doses).toHaveLength(2);
  expect(half.replacement?.mg).toBe(48.5);
  expect(half.bed).toBeCloseTo((day.activeAtBedtime + skip.bed) / 2);
  expect(early.replacement?.at).toBe(at(15) - 2 * HOUR);
  expect(early.bed).toBeLessThan(day.activeAtBedtime);
  expect(day).toEqual(original);
});
it('keeps the alternate on the same day and omits drinks after bedtime', () => {
  expect(replayLast(deriveDay([drink(5)], plan, at(6)), 'half')?.canMove).toBe(false);
  expect(replayLast(deriveDay([], plan, at(8)), 'skip')).toBeNull();
  expect(replayLast(deriveDay([drink(23)], plan, at(23)), 'half')).toBeNull();
});
