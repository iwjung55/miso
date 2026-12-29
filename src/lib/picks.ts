import { menuChoice } from './servings';
import type { CaffeineEntry } from '../metrics/caffeine';
import { quickDrinks } from '../metrics/caffeine/derive';
import { findDrink, type Drink } from '../metrics/caffeine/drinks';
import { DAY, logicalDayStart } from './time';

interface Example {
  at: number;
  day: number;
  minute: number;
  id: string;
}
function minute(at: number) {
  const date = new Date(at);
  return date.getHours() * 60 + date.getMinutes();
}

/** Time-of-day nearest neighbors. Only the order changes, never a dose.
 * One vote per tracking day avoids giving one repeated order outsized influence. */
function predict(history: readonly Example[], time: number, asOf: number) {
  const best = new Map<number, { id: string; distance: number }>();
  for (const sample of history) {
    if (sample.day >= asOf || sample.at < asOf - 30 * DAY) continue;
    const gap = Math.abs(sample.minute - time);
    const distance = Math.min(gap, 1440 - gap);
    if (distance > 150) continue;
    const current = best.get(sample.day);
    if (!current || distance < current.distance) best.set(sample.day, { id: sample.id, distance });
  }
  // Rank by the same time and recency weights used to vote. A near-perfect
  // clock match from weeks ago shouldn't crowd out a new routine.
  const nearest = [...best.entries()]
    .map(([day, { id, distance }]) => ({ day, id, weight: 2 ** (-(asOf - day) / (14 * DAY)) / (1 + distance / 45) }))
    .sort((a, b) => b.weight - a.weight || b.day - a.day)
    .slice(0, 7);
  if (nearest.length < 3) return;
  const votes = new Map<string, number>();
  let sum = 0;
  for (const { id, weight } of nearest) {
    votes.set(id, (votes.get(id) ?? 0) + weight);
    sum += weight;
  }
  const winner = [...votes].sort(([, a], [, b]) => b - a)[0];
  return winner && winner[1] / sum >= 0.6 && nearest.filter((v) => v.id === winner[0]).length >= 2
    ? winner[0]
    : undefined;
}

/** Walk forward through earlier days to compare the classifier to the
 * frequency baseline on this browser's own history. Ties keep favorites. */
export function rankedPicks(
  entries: readonly CaffeineEntry[],
  custom: readonly Drink[],
  now: number,
  reset: number,
  fixed = false,
) {
  const today = logicalDayStart(now, reset);
  const favorites = quickDrinks(entries, custom, today);
  const fallback = { picks: favorites, favorites, personalized: false };
  if (fixed) return fallback;
  const sample: Example[] = [];
  for (const entry of entries) {
    if (entry.startAt >= today || entry.startAt < today - 44 * DAY) continue;
    const id = menuChoice(entry, custom);
    if (!id) continue;
    sample.push({ at: entry.startAt, minute: minute(entry.startAt), day: logicalDayStart(entry.startAt, reset), id });
  }
  if (sample.length < 6) return fallback;
  sample.sort((a, b) => a.at - b.at);
  const guess = predict(sample, minute(now), today);
  if (!guess || guess === favorites[0]?.id) return fallback;
  // A reliable morning pick cannot validate an unrelated evening guess.
  // Count a day once even when the same drink was logged repeatedly.
  const wins = new Set<number>();
  const misses = new Set<number>();
  const baselines = new Map<number, string | undefined>();
  for (const example of sample.slice(-32)) {
    if (example.day < today - 14 * DAY) continue;
    const predicted = predict(sample, example.minute, example.day);
    if (predicted !== guess) continue;
    if (!baselines.has(example.day)) baselines.set(example.day, quickDrinks(entries, custom, example.day, 1)[0]?.id);
    const baseline = baselines.get(example.day);
    if (predicted === baseline) continue;
    if (example.id === predicted) wins.add(example.day);
    else misses.add(example.day);
  }
  // A mixed day counts as a miss. Require a majority even when both the
  // prediction and frequency would have picked the wrong drink.
  for (const day of misses) wins.delete(day);
  if (wins.size < 2 || wins.size <= misses.size) return fallback;
  const first = findDrink(guess, custom)!;
  return { favorites, picks: [first, ...favorites.filter((d) => d.id !== guess)].slice(0, 6), personalized: true };
}
