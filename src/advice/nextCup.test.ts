import { describe, expect, it } from 'vitest';
import type { Settings } from '../data/types';
import { MINUTE } from '../lib/time';
import type { CaffeineEntry } from '../metrics/caffeine';
import { deriveDay } from '../metrics/caffeine/derive';
import { activeAt } from '../metrics/caffeine/model';
import { advise, checkLimits } from './engine';
import { nextCup } from './nextCup';

const at = (h: number, m = 0) => new Date(2026, 9, 5, h, m).getTime();
const drink = (startAt: number, value: number): CaffeineEntry => ({
  id: String(startAt),
  metric: 'caffeine',
  startAt,
  tz: 'UTC',
  value,
  data: { v: 1, label: 'Home brew' },
  createdAt: startAt,
  updatedAt: startAt,
});
function setup(now: number, entries: CaffeineEntry[] = [], overrides: Partial<Settings> = {}) {
  const settings: Settings = {
    v: 1,
    halfLifeHours: 5,
    bedtimeMin: 23 * 60,
    dayStartMin: 4 * 60,
    dailyLimitMg: 400,
    bedtimeTargetMg: 30,
    ...overrides,
  };
  const day = deriveDay(entries, settings, now);
  const advice = advise(entries, settings, day);
  return {
    day,
    plan: (closed = false) => nextCup(day, advice, settings, closed),
    limit: (at: number) => checkLimits(day.referenceDose.mg, at, day, advice.profile, settings),
  };
}

describe('next cup timing', () => {
  it('starts with a standard coffee and stops at the last minute that fits', () => {
    const { day, plan, limit } = setup(at(9));
    expect(day.referenceDose).toEqual({ label: 'coffee', mg: 95 });
    const result = plan();
    expect(result).toMatchObject({ kind: 'open', readyAt: at(9) });
    expect(limit(result.latestAt!)).toBeNull();
    expect(limit(result.latestAt! + MINUTE)).toBe('sleep');
  });

  it('includes yesterday’s carryover and uses the exact logged serving', () => {
    const { day, plan } = setup(at(9), [drink(at(-1), 73), drink(at(7), 73)]);
    expect(day.referenceDose.mg).toBe(73);
    expect(day.todayTotal).toBe(73);
    expect(day.doses).toHaveLength(2);
    const reference = plan();
    expect(reference.kind).toBe('open');
    const doses = [...day.doses, { at: day.now, mg: 73 }];
    expect(reference.ifNowAtBedtime).toBeCloseTo(activeAt(doses, day.bedtime, day.params));
    expect(reference.latestAt!).toBeLessThan(setup(at(9), [drink(at(7), 73)]).plan().latestAt!);
    expect(day.doses).toHaveLength(2);
  });

  it('waits for absorption and rounds spacing up even with sub-minute timestamps', () => {
    const recent = drink(at(8) + 10_000, 64);
    const { plan, limit } = setup(at(8, 1), [recent]);
    const result = plan();
    expect(result).toMatchObject({ kind: 'wait', reason: 'rising' });
    expect(result.readyAt!).toBeGreaterThanOrEqual(at(8, 46));
    expect(limit(result.readyAt!)).toBeNull();
    expect(setup(at(8, 43), [recent]).plan()).toMatchObject({
      kind: 'wait', reason: 'gap', readyAt: at(8, 46),
    });
  });

  it('waits past the spacing minimum if the combined peak would still exceed the profile ceiling', () => {
    const { plan, limit } = setup(at(8), [drink(at(7), 150)], { bedtimeTargetMg: 90 });
    const result = plan();
    expect(result).toMatchObject({ kind: 'wait', reason: 'jitters' });
    expect(limit(result.readyAt!)).toBeNull();
    expect(limit(result.readyAt! - MINUTE)).toBe('jitters');
  });

  it('does not advertise a window that closes before the spacing minimum clears', () => {
    const { plan } = setup(at(21, 50), [drink(at(21, 49), 10)]);
    expect(plan()).toMatchObject({ kind: 'blocked', reason: 'sleep', latestAt: null, readyAt: null });
  });

  it('honors the chosen daily, serving and bedtime limits, including a zero budget', () => {
    expect(setup(at(8), [], { dailyLimitMg: 0 }).plan()).toMatchObject({ kind: 'blocked', reason: 'daily' });
    expect(setup(at(9), [drink(at(7), 95)], { dailyLimitMg: 180 }).plan().reason).toBe('daily');
    expect(setup(at(8), [drink(at(-16), 160)], { bodyWeightKg: 50 }).plan().reason).toBe('dose');
    expect(setup(at(8), [], { bedtimeTargetMg: 0 }).plan().reason).toBe('sleep');
    expect(setup(at(8), [], { halfLifeHours: 10 }).plan().reason).toBe('sleep');
    expect(setup(at(22, 59), [drink(at(7), 2)]).plan().reason).toBe('sleep');
  });

  it('keeps an overnight bedtime on the same tracking day and suppresses closed forecasts', () => {
    const overnight = { bedtimeMin: 90 };
    expect(setup(at(24), [drink(at(-16), 28)], overnight).plan()).toMatchObject({ kind: 'open' });
    expect(setup(at(25, 30), [], overnight).plan()).toMatchObject({
      kind: 'past-bedtime', latestAt: null, ifNowAtBedtime: null,
    });
    expect(setup(at(8)).plan(true)).toMatchObject({ kind: 'closed', latestAt: null, ifNowAtBedtime: null });
  });
});
