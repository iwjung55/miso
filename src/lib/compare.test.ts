import { describe, expect, it } from 'vitest';
import { advise } from '../advice/engine';
import type { Settings } from '../data/types';
import { deriveDay } from '../metrics/caffeine/derive';
import { compare } from './compare';
import { MINUTE } from './time';

const settings: Settings = {
  v: 1,
  halfLifeHours: 5,
  bedtimeMin: 1380,
  dayStartMin: 240,
  dailyLimitMg: 400,
  bedtimeTargetMg: 30,
  focusStartMin: 540,
  focusEndMin: 660,
};
const at = (h: number) => new Date(2026, 9, 13, h).getTime();
describe('drink comparison', () => {
  it('compares only remaining planned hours and leaves the log and forecast alone', () => {
    const day = deriveDay(
      [
        {
          metric: 'caffeine',
          startAt: at(9),
          id: '1',
          tz: 'UTC',
          value: 130,
          data: { v: 1, label: 'Coffee' },
          createdAt: at(9),
          updatedAt: at(9),
        },
      ],
      settings,
      at(10),
    );
    const advice = advise([], settings, day, []);
    const original = structuredClone({ day, advice });
    const result = compare(day, advice, settings, { at: at(10), mg: 50 });
    expect(result.before).toBe(60 * MINUTE);
    expect(result.after).toBe(result.before);
    expect(result.gain).toBe(0);
    expect(result.bed).toBeGreaterThan(day.activeAtBedtime);
    expect({ day, advice }).toEqual(original);
  });
  it('shows a blocked scenario without credit for time after the plan', () => {
    const day = deriveDay([], settings, at(11));
    const result = compare(day, advise([], settings, day, []), settings, { at: at(11), mg: 300 });
    expect(result).toMatchObject({ before: 0, after: 0, gain: 0, block: 'dose' });
  });
});
