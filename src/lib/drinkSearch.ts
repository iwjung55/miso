import { DRINKS, type Drink } from '../metrics/caffeine/drinks';
import { drinkDraft } from './drinkText';

const portions = [
  { factor: 0.25, mark: '¼', prefix: /^(?:¼|1\/4|quarter(?: of)?(?: a)?)\s+/iu },
  { factor: 0.5, mark: '½', prefix: /^(?:½|1\/2|half(?: a)?)\s+/iu },
  { factor: 0.75, mark: '¾', prefix: /^(?:¾|3\/4|three quarters(?: of)?(?: a)?)\s+/iu },
  { factor: 2, mark: '2×', prefix: /^(?:2\s*[×x]|[×x]\s*2)\s+/iu },
];

function normalize(input: string) {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/(\d+(?:\.\d+)?)\s*(?:fl\.?\s*)?(oz|ml|mg|g)\b/gu, '$1$2')
    .replace(/[^\p{L}\p{N}.]+/gu, ' ')
    .trim();
}
const compact = (text: string) => text.replace(/\s/g, '');

function indexDrink(drink: Drink) {
  const name = normalize(drink.label);
  const brand = normalize(drink.brand ?? '');
  const serving = normalize(drink.serving);
  const fields = [name, brand, serving, drink.kind, drink.mg + 'mg'];
  const numbers = new Set(fields.join(' ').match(/\d+(?:\.\d+)?(?:oz|ml|mg|g)?/g));
  return { drink, name, numbers, words: fields.map(compact) };
}
const menu = DRINKS.map(indexDrink);

/** Match product sizes as units, never as digits in the caffeine count.
 * "12 oz" and "12oz" match the same can. No serving is scaled by volume. */
export function searchDrinks(query: string, custom: readonly Drink[]) {
  const q = query.trim();
  const savedName = custom.filter((d) => d.label.toLowerCase() === q.toLowerCase());
  const draft = savedName.length ? undefined : drinkDraft(q);
  // A typed total is already the amount consumed. A saved name may itself
  // start with a fraction. Neither should be multiplied a second time.
  // Half-caf describes the brew. It is not half of a café drip preset.
  const blend = /^half[\s-]+caf(?:f|feine|feinated)?\b/iu.test(q);
  const portion = savedName.length || draft || blend ? undefined : portions.find((p) => p.prefix.test(q));
  const subject = portion ? q.replace(portion.prefix, '') : q;
  const terms = normalize(subject).split(/\s+/).filter(Boolean);
  const matches: Drink[] = [];
  if (!draft && !blend && terms.length && !/[¼½¾×]|\d\s*\//u.test(subject)) {
    const phrase = terms.join('');
    const scored = [...custom.map(indexDrink), ...menu].flatMap(({ drink, words, numbers, name }) => {
      const matched = terms.every((term) => {
        if (/^\d+(?:\.\d+)?(?:oz|ml|mg|g)$/.test(term)) return numbers.has(term);
        if (/^\d+(?:\.\d+)?$/.test(term)) return [...numbers].some((n) => n.replace(/[a-z]+$/, '') === term);
        return words.some((field) => field.includes(term));
      });
      if (!matched) return [];
      const label = compact(name);
      const rank = label === phrase ? 0 : label.startsWith(phrase) ? 1 : label.includes(phrase) ? 2 : 3;
      return [{ drink, rank }];
    });
    matches.push(...scored.sort((a, b) => a.rank - b.rank).map((row) => row.drink));
  }
  for (const saved of savedName) if (!matches.includes(saved)) matches.push(saved);
  return { matches, draft, portion };
}
