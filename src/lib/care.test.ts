import { describe, expect, it } from 'vitest';
import { life, markCare, type CareLog } from './care';

const noon = (date: string) => new Date(date + 'T12:00:00').getTime();
const day = '2026-03-07';
const care: CareLog = { [day]: { feed: true, pet: true, play: true } };

describe('Miso’s hearts', () => {
  it('counts an action only once and does not require a caffeine log', () => {
    const first = markCare({}, day, 'pet');
    expect(markCare(first, day, 'pet')).toBe(first);
    expect(life({}, {}, noon(day), 240)).toMatchObject({ hearts: 1, days: 0, streak: 0, next: 'feed' });
    expect(life(first, {}, noon(day), 240)).toMatchObject({ hearts: 2, days: 1, streak: 1, next: 'feed' });
    expect(life(care, {}, noon(day), 240)).toMatchObject({ hearts: 3, next: undefined });
  });
  it('loses one per logical morning and can always recover from zero', () => {
    expect(life(care, {}, new Date('2026-03-08T03:50:00').getTime(), 240).hearts).toBe(3);
    expect(life(care, {}, noon('2026-03-08'), 240)).toMatchObject({ hearts: 2, streak: 1 });
    expect(life(care, {}, noon('2026-03-09'), 240)).toMatchObject({ hearts: 1, streak: 0 });
    expect(life(care, {}, noon('2026-03-10'), 240)).toMatchObject({ hearts: 0, streak: 0 });
    const resumed = markCare(care, '2026-03-15', 'feed');
    expect(life(resumed, {}, noon('2026-03-15'), 240)).toMatchObject({
      hearts: 1,
      days: 2,
      streak: 1,
      next: 'pet',
    });
    expect(life(resumed, {}, noon('2026-03-08'), 240)).toMatchObject({ days: 1, hearts: 2 });
  });
  it('does not penalize tired nights or write health data into garden progress', () => {
    const log = markCare({}, day, 'feed');
    for (const score of [0, 100]) {
      const state = life(log, { [day]: { score } }, noon('2026-03-08'), 240);
      expect(state).toMatchObject({ hearts: 2, days: 1, streak: 2 });
    }
    expect(log).toEqual({ [day]: { feed: true } });
    expect(life(log, {}, noon('2026-03-08'), 240).hearts).toBe(1);
  });
});
