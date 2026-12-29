import { expect, it } from 'vitest';
import { recentServing, recentServings } from './servings';
import { DAY } from './time';
import type { CaffeineEntry } from '../metrics/caffeine';
const now = new Date(2026, 11, 20, 10).getTime();
const cup = (ago: number, value: number, label = 'Espresso', drinkId = 'espresso'): CaffeineEntry => ({
  id: String(ago),
  metric: 'caffeine',
  value,
  startAt: now - ago,
  createdAt: now - ago,
  updatedAt: now - ago,
  tz: 'UTC',
  data: { v: 1, label, drinkId },
});
it('repeats only the last adjusted serving per item within 14 days', () => {
  const rows = [cup(DAY, 43), cup(2 * DAY, 21), cup(-10, 35), cup(0, 120, 'Other', 'unknown')];
  expect(recentServing(rows, [], now)?.mg).toBe(43);
  expect(recentServing([...rows].reverse(), [], now)?.mg).toBe(43);
  expect(recentServing([...rows, cup(0, 64)], [], now)).toBeUndefined();
  expect(recentServing([cup(15 * DAY, 45)], [], now)).toBeUndefined();
  expect(recentServing([cup(0, 42, 'Something else')], [], now)).toBeUndefined();
});
it('a return to regular suppresses only the corresponding adjusted drink', () => {
  const rows = [cup(DAY, 32), cup(2 * DAY, 53, 'Cold brew', 'cold-brew'), cup(0, 64)];
  expect(recentServing(rows, [], now)).toMatchObject({ item: { id: 'cold-brew', mg: 205 }, mg: 53 });
});
it('keeps a single repeatable amount per known drink without promoting one-offs', () => {
  const rows = [
    cup(3 * DAY, 32),
    cup(0, 64),
    cup(DAY, 51, 'Matcha', 'matcha'),
    cup(2 * DAY, 40, 'Matcha', 'matcha'),
    cup(1, 97, 'One off', ''),
    cup(10, 15, 'Green tea', 'green-tea'),
    cup(9, 15, 'Renamed', 'green-tea'),
    cup(15 * DAY, 200, 'Cold brew', 'cold-brew'),
    cup(-1, 30),
  ];
  expect(recentServings(rows, [], now).map(({ item, mg }) => [item.id, mg])).toEqual([
    ['espresso', 64],
    ['matcha', 51],
  ]);
});
