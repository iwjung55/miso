import type { CaffeineEntry } from '../metrics/caffeine';
import { findDrink, type Drink } from '../metrics/caffeine/drinks';
import { DAY } from './time';

/** A changed serving is a different order. Never train a full-serving
 * shortcut on a smaller, larger or renamed drink. */
export function menuChoice(entry: CaffeineEntry, custom: readonly Drink[]) {
  const id = entry.data.drinkId;
  if (!id) return;
  const item = findDrink(id, custom);
  if (item && entry.value === item.mg && entry.data.label === item.label) return id;
}

/** Let someone repeat the exact amount of their last adjusted drink.
 * A subsequent regular serving of the same item supersedes that shortcut. */
export function recentServing(entries: readonly CaffeineEntry[], custom: readonly Drink[], now: number) {
  const seen = new Set<string>();
  const recent = entries.filter((e) => e.startAt <= now && e.startAt >= now - 14 * DAY);
  for (const entry of recent.sort((a, b) => b.startAt - a.startAt || b.createdAt - a.createdAt)) {
    const id = entry.data.drinkId;
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const item = findDrink(id, custom);
    if (!item || item.label !== entry.data.label || item.mg === entry.value) continue;
    return { item, mg: entry.value, at: entry.startAt };
  }
}
