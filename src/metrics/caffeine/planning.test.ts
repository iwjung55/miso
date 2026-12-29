import { describe, expect, it } from 'vitest';
import type { CaffeineEntry } from '.';
import { deriveDay } from './derive';
import { findDrink } from './drinks';
import { planningDrink } from '../../lib/servings';
import { firstDrinks } from '../../advice/profile';
import { replayLast } from '../../lib/replay';
import { readSettings } from '../../data/backup';

const settings = {
  v: 1,
  halfLifeHours: 5,
  bedtimeMin: 1380,
  dayStartMin: 240,
  dailyLimitMg: 400,
  bedtimeTargetMg: 30,
} as const;
const now = new Date(2026, 10, 7, 10, 30).getTime();
const entry = (label: string, drinkId?: string): CaffeineEntry => ({
  id: 'past',
  metric: 'caffeine',
  startAt: now,
  createdAt: now,
  updatedAt: now,
  tz: 'UTC',
  value: 200,
  data: { v: 1, label, drinkId },
});

describe('beverage planning', () => {
  it.each([
    ['Caffeine tablet', 'caffeine-pill'],
    ['Caffeine tablet', undefined],
    ['Other energy shot', 'energy-shot'],
    ['Pre-workout (other)', 'pre-workout'],
    ['Tablet', 'espresso'],
    ['Custom capsule', 'custom-1'],
  ])('keeps %s in the totals without using it as a timing example', (name, id) => {
    const record = entry(name, id);
    const day = deriveDay([record], settings, now + 60000);
    expect(day.todayTotal).toBe(200);
    expect(day.activeAtBedtime).toBeGreaterThan(0);
    expect(day.referenceDose.label).toBe('coffee');
    expect(firstDrinks([record], now + 86400000, 240)).toEqual([]);
    expect(replayLast(day, 'half')).toBeNull();
  });
  it('preserves adjusted beverage amounts and excludes supplements and custom items from suggestions', () => {
    expect(deriveDay([entry('Espresso', 'espresso')], settings, now).referenceDose.mg).toBe(200);
    expect(planningDrink(findDrink('espresso')!)).toBe(true);
    expect(planningDrink(findDrink('pre-workout')!)).toBe(false);
    expect(planningDrink({ id: 'espresso', label: 'Espresso', custom: true })).toBe(false);
    expect(findDrink('caffeine-pill')).toBeUndefined();
  });
  it('drops a retired shortcut without losing the rest of a backup', () => {
    const backup = { ...settings, visitSeed: 0, pinnedDrinks: ['caffeine-pill', 'espresso'] };
    expect(readSettings(backup)).toMatchObject({ visitSeed: 0, pinnedDrinks: ['espresso'] });
    expect(backup.pinnedDrinks).toHaveLength(2);
    expect(readSettings({ ...backup, visitSeed: -1 })).toBeUndefined();
  });
});
