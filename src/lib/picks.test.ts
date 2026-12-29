import { expect, it } from 'vitest';
import { rankedPicks } from './picks';
import { quickDrinks } from '../metrics/caffeine/derive';
import { findDrink } from '../metrics/caffeine/drinks';
import { logicalDayStart } from './time';

function sample(day: number, h: number, id: string) {
  const startAt = new Date(2026, 3, day, h).getTime(),
    d = findDrink(id)!;
  return {
    startAt,
    metric: 'caffeine' as const,
    id: String(startAt),
    value: d.mg,
    createdAt: startAt,
    updatedAt: startAt,
    tz: 'UTC',
    data: { v: 1 as const, label: d.label, drinkId: id },
  };
}
const routine = Array.from({ length: 25 }, (_, i) => [
  sample(i + 1, 8, 'espresso'),
  sample(i + 1, 11, 'espresso'),
  sample(i + 1, 16, 'green-tea'),
]).flat();
const at = new Date(2026, 3, 20, 16).getTime();
it('falls back when disabled, sparse, or there is no local time pattern', () => {
  const baseline = quickDrinks(routine, [], logicalDayStart(at, 240));
  expect(rankedPicks(routine, [], at, 240, true).picks).toEqual(baseline);
  expect(rankedPicks(routine.slice(0, 5), [], at, 240).personalized).toBe(false);
  expect(rankedPicks(routine, [], new Date(2026, 3, 20, 22).getTime(), 240).personalized).toBe(false);
});
it('promotes an afternoon drink without touching the preset or seeing later data', () => {
  const first = rankedPicks(routine, [], at, 240);
  expect(first).toEqual(rankedPicks(routine.slice(0, 19 * 3).reverse(), [], at, 240));
  expect(first.picks[0]).toEqual(findDrink('green-tea'));
  expect(first.personalized).toBe(true);
  expect(new Set(first.picks.map((d) => d.id)).size).toBe(6);
});
it('walks forward over an unseen ten-day synthetic routine', () => {
  let ranked = 0,
    favorites = 0;
  for (const row of routine.slice(-30)) {
    const before = routine.filter((e) => e.startAt < row.startAt);
    if (rankedPicks(before, [], row.startAt, 240).picks[0]?.id === row.data.drinkId) ranked++;
    if (quickDrinks(before, [], logicalDayStart(row.startAt, 240))[0]?.id === row.data.drinkId) favorites++;
  }
  expect({ ranked, favorites }).toEqual({ ranked: 30, favorites: 20 });
});
it('sees late night times as adjacent across midnight and counts one neighbor per day', () => {
  const mixed = Array.from({ length: 9 }, (_, i) => [
    sample(i + 1, 8, 'espresso'),
    sample(i + 1, 10, 'espresso'),
    sample(i + 1, 23, 'green-tea'),
  ]).flat();
  expect(rankedPicks(mixed, [], new Date(2026, 3, 11, 0).getTime(), 240).picks[0]?.id).toBe('green-tea');
  const repeat = Array.from({ length: 20 }, () => sample(10, 15, 'espresso'));
  expect(rankedPicks(repeat, [], at, 240).personalized).toBe(false);
});
it('keeps the full frequency ordering available for comparisons independently of the prediction', () => {
  const forecast = rankedPicks(routine, [], at, 240);
  expect(forecast.personalized).toBe(true);
  expect(forecast.favorites).toEqual(rankedPicks(routine, [], at, 240, true).picks);
  expect(forecast.favorites[0]?.id).toBe('espresso');
});
it('abstains until the prediction has actually beaten frequency on earlier days', () => {
  const beforeValidation = routine.slice(0, 4 * 3);
  const dayFive = new Date(2026, 3, 5, 16).getTime();
  expect(rankedPicks(beforeValidation, [], dayFive, 240).personalized).toBe(false);
});

it('does not use adjusted servings or mismatched labels as votes for a full drink', () => {
  for (const adjusted of [
    routine.map((e) => (e.data.drinkId === 'green-tea' ? { ...e, value: 14 } : e)),
    routine.map((e) => (e.data.drinkId === 'green-tea' ? { ...e, data: { ...e.data, label: 'Other' } } : e)),
  ]) {
    const result = rankedPicks(adjusted, [], at, 240);
    expect(result.personalized).toBe(false);
    expect(result.favorites.map((d) => d.id)).not.toContain('green-tea');
  }
});
it('cannot validate a different drink from another time even if it won every day', () => {
  const withEvening = [...routine, ...[17, 18, 19].map((day) => sample(day, 21, 'matcha'))];
  expect(rankedPicks(withEvening, [], at, 240).personalized).toBe(true);
  expect(rankedPicks(withEvening, [], new Date(2026, 3, 20, 21).getTime(), 240).personalized).toBe(false);
});
it('requires wins on two different days', () => {
  const repeated = [...routine.slice(0, 12), sample(4, 16, 'green-tea')];
  expect(rankedPicks(repeated, [], new Date(2026, 3, 5, 16).getTime(), 240).personalized).toBe(false);
  expect(
    rankedPicks([...repeated, sample(5, 16, 'green-tea')], [], new Date(2026, 3, 6, 16).getTime(), 240).personalized,
  ).toBe(true);
});

it('can follow a changed order even when older orders matched the clock better', () => {
  const changed = routine.map((e) => {
    const date = new Date(e.startAt).getDate();
    if (date < 13 || e.data.drinkId !== 'green-tea') return e;
    const cup = sample(date, 16, 'matcha');
    return { ...cup, startAt: cup.startAt + 5 * 60000 };
  });
  const next = new Date(2026, 3, 26, 16).getTime();
  const forecast = rankedPicks(changed, [], next, 240);
  expect(forecast.personalized).toBe(true);
  expect(forecast.picks[0]?.id).toBe('matcha');
});

it('abstains when the two wins tie two misses even if the favorite also missed', () => {
  const rows = routine.slice(0, 21).map((e) => {
    const day = new Date(e.startAt).getDate();
    return (day === 4 || day === 7) && e.data.drinkId === 'green-tea' ? sample(day, 16, 'matcha') : e;
  });
  expect(rankedPicks(rows, [], new Date(2026, 3, 8, 16).getTime(), 240).personalized).toBe(false);
});
