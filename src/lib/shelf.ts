import { DEFAULT_QUICK_IDS, findDrink, type Drink } from '../metrics/caffeine/drinks';

export const SHELF_SIZE = 6;

export function validPins(ids: unknown, custom: readonly Drink[]): ids is string[] {
  if (!Array.isArray(ids) || ids.length > SHELF_SIZE || new Set(ids).size !== ids.length) return false;
  for (const id of ids) {
    if (typeof id !== 'string' || !findDrink(id, custom)) return false;
  }
  return true;
}

/** Empty and unset both mean automatic ordering. Compare positions, not array references. */
export function samePins(a: readonly string[] = [], b: readonly string[] = []): boolean {
  return a.length === b.length && a.every((id, i) => id === b[i]);
}

/** Overlay manual choices without feeding them back into the ranking model.
 * Resolve every ID against today's menu so a removed custom drink can't linger. */
export function shelfDrinks(pins: readonly string[], usual: readonly Drink[], custom: readonly Drink[]): Drink[] {
  const shelf = new Map<string, Drink>();
  for (const id of [...pins, ...usual.map((d) => d.id), ...DEFAULT_QUICK_IDS]) {
    if (shelf.has(id)) continue;
    const drink = findDrink(id, custom);
    if (drink) shelf.set(id, drink);
    if (shelf.size === SHELF_SIZE) break;
  }
  return [...shelf.values()];
}
