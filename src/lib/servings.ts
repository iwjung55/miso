import type { CaffeineEntry } from '../metrics/caffeine';
import { DRINKS, findDrink, type Drink } from '../metrics/caffeine/drinks';
import { DAY } from './time';

/** Keep all sources in the diary and load model. Only use recognizable
 * beverages for automatic timing examples. Old backups may lack a catalog ID. */
const beverageLabels = new Set(['tea', 'coffee', 'home brew', 'energy drink']);
const beverageIds = new Map<string, string>();
for (const drink of DRINKS) {
  if (drink.kind === 'other' || ['energy-shot', 'five-hour-energy', 'five-hour-energy-xs'].includes(drink.id))
    continue;
  beverageLabels.add(drink.label.toLowerCase());
  beverageIds.set(drink.id, drink.label);
}

export function planningDrink(drink: Pick<Drink, 'id' | 'label' | 'custom'>) {
  return !drink.custom && beverageIds.get(drink.id) === drink.label;
}

export function planningEntry({ data: { drinkId, label } }: CaffeineEntry) {
  return drinkId ? beverageIds.get(drinkId) === label : beverageLabels.has(label.toLowerCase());
}

/** A changed serving is a different order. Never train a full-serving
 * shortcut on a smaller, larger or renamed drink. */
export function menuChoice(entry: CaffeineEntry, custom: readonly Drink[]) {
  const id = entry.data.drinkId;
  if (!id) return;
  const item = findDrink(id, custom);
  if (item && entry.value === item.mg && entry.data.label === item.label) return id;
}

/** One exact serving per menu item. An unsaved drink or a renamed entry
 * should never reappear as a personalized menu suggestion. */
export function recentServings(entries: readonly CaffeineEntry[], custom: readonly Drink[], now: number) {
  const servings: { item: Drink; mg: number; at: number }[] = [];
  const seen = new Set<string>();
  const recent = entries.filter((e) => e.startAt <= now && e.startAt >= now - 14 * DAY);
  for (const entry of recent.sort((a, b) => b.startAt - a.startAt || b.createdAt - a.createdAt)) {
    const id = entry.data.drinkId;
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const item = findDrink(id, custom);
    if (!item || item.label !== entry.data.label) continue;
    servings.push({ item, mg: entry.value, at: entry.startAt });
  }
  return servings;
}

/** A subsequent regular serving supersedes only that item's adjusted shortcut. */
export function recentServing(entries: readonly CaffeineEntry[], custom: readonly Drink[], now: number) {
  return recentServings(entries, custom, now).find(({ item, mg }) => item.mg !== mg);
}
