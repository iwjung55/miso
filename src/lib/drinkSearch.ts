import { DRINKS, type Drink } from '../metrics/caffeine/drinks';
import { drinkDraft } from './drinkText';

const fractions = [
  { factor: 0.25, mark: '¼', prefix: /^(?:¼|1\/4|(?:a )?quarter)(?: of)?(?: an?)?\s+/iu },
  { factor: 0.5, mark: '½', prefix: /^(?:½|1\/2|half)(?: of)?(?: an?)?\s+/iu },
  { factor: 0.75, mark: '¾', prefix: /^(?:¾|3\/4|three[ -]quarters)(?: of)?(?: an?)?\s+/iu },
];

const halfCaf = /^(?:half|½|1\/2)(?: of)?(?: a)?[\s-]+caf(?:f|feine|feinated)?\b/iu;
const shots = /^(?:espresso shots?|shots?(?: of espresso)?)$/iu;
const recipeShots = /(?:^|\s)([1-9]\d?)\s+(?:(?:espresso|decaf)\s+)?shots?\b/iu;
const plural = /\b(coffee|latte|espresso|cappuccino|americano|tea|cold brew|matcha)s$/iu;
const counts = new Map([
  ['one', 1],
  ['two', 2],
  ['three', 3],
  ['four', 4],
  ['single', 1],
  ['double', 2],
  ['triple', 3],
  ['quad', 4],
]);

function counted(subject: string, factor: number) {
  return { subject, portion: { factor, mark: factor + '×' } };
}

function serving(query: string) {
  const fraction = fractions.find((p) => p.prefix.test(query));
  if (fraction) return { portion: fraction, subject: query.replace(fraction.prefix, '') };

  // A package size or a digit in a product name isn't a serving count.
  const prefix = /^(?:([1-9]\d?)\s*[×x]\s*|[×x]\s*([1-9]\d?)\s+)(.+)$/iu.exec(query);
  if (prefix) return counted(prefix[3]!, Number(prefix[1] ?? prefix[2]));
  const suffix = /^(.+?)(?:(?:\s+x|\s*×)\s*([1-9]\d?)|\s+([1-9]\d?)\s*[×x])$/iu.exec(query);
  if (suffix) return counted(suffix[1]!, Number(suffix[2] ?? suffix[3]));

  const words = /^([1-9]\d?|one|two|three|four|single|double|triple|quad)\s+(.+)$/iu.exec(query);
  if (words) {
    const count = words[1]!.toLowerCase();
    const subject = words[2]!;
    const factor = counts.get(count) ?? Number(count);
    if (shots.test(subject) || plural.test(subject)) return counted(subject, factor);
  }
  return { subject: query, portion: undefined };
}

// Only one explicit total is actionable. A concentration or a second unit
// needs the label calculator, even when one end looks like a valid total.
function total(query: string) {
  const leading = /^([1-9]\d{0,3})\s*mg(?:\s+(.+))?$/iu.exec(query);
  const draft = leading
    ? drinkDraft((leading[2] ?? 'Caffeine') + ' ' + leading[1] + 'mg')
    : drinkDraft(query);
  if (!draft) return;
  const label = draft.label.replace(/^(?:1\/2|1\/4|3\/4)\s+/u, '');
  if (
    /[\p{Sm}/%:–—]|^[-.,]/iu.test(label) ||
    /\b(?:per|each|to|through|about|roughly|around|approx|approximately|under|over|tablets?|capsules?|pills?|doses?)\b/iu.test(
      label,
    ) ||
    /\d\s*(?:fl\.?\s*)?(?:oz|ml|l|g|kg|mg|mcg|μg|grams?|milligrams?|ounces?|milliliters?)\b/iu.test(label) ||
    /(?:^|\s)x\s*\d|\d\s*x\b|\bx$/iu.test(label)
  ) {
    return;
  }
  return { draft, amountOnly: !!leading && !leading[2] };
}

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
  const shotCount = recipeShots.exec(serving)?.[1];
  return { drink, name, numbers, shotCount, words: fields.map(compact) };
}
const menu = DRINKS.map(indexDrink);

/** Match product sizes as units, never as digits in the caffeine count.
 * "12 oz" and "12oz" match the same can. No serving is scaled by volume. */
export function searchDrinks(query: string, custom: readonly Drink[]) {
  const q = query.trim();
  const savedName = custom.filter((d) => d.label.toLowerCase() === q.toLowerCase());
  const empty = { matches: [] as Drink[], draft: undefined, portion: undefined, amountOnly: false };
  // Saved names can contain a literal fraction, count or caffeine amount.
  if (!savedName.length && /\d\s*mg\b/iu.test(q)) {
    const typed = total(q);
    if (!typed) return empty;
    const matches = typed.amountOnly ? [...custom, ...DRINKS].filter((d) => d.mg === typed.draft.mg) : [];
    return { ...typed, portion: undefined, matches };
  }

  const { subject, portion } = savedName.length ? { subject: q, portion: undefined } : serving(q);
  if (portion && shots.test(subject)) {
    // A two-shot order is two single espressos. Matching "2 shots" against
    // serving descriptions would also surface lattes and double their dose.
    return { ...empty, portion, matches: DRINKS.filter((d) => d.id === 'espresso') };
  }
  if (portion && serving(subject).portion) {
    // "quarter of a Half chai" is meaningful when "Half chai" is saved.
    const saved = custom.filter((d) => d.label.toLowerCase() === subject.toLowerCase());
    return saved.length ? { ...empty, matches: saved, portion } : empty;
  }
  // A shot count inside a recipe describes the ingredients, not the number
  // of drinks. Never match those digits against a can size or caffeine mg.
  const shotCount = savedName.length ? undefined : recipeShots.exec(subject)?.[1];
  if (!savedName.length) {
    if (halfCaf.test(q) || halfCaf.test(subject)) return empty;
    if (!shotCount && /\d\s+(?:(?:espresso|decaf)\s+)?shots?\b/iu.test(subject)) return empty;
    if (shotCount && /\bshots?\b.*\bshots?\b/iu.test(subject)) return empty;
  }
  const matches: Drink[] = [];
  const terms = normalize(portion ? subject.replace(plural, '$1') : subject)
    .split(/\s+/)
    .filter(Boolean);
  if (terms.length && !/[¼½¾×]|\d\s*\//u.test(subject)) {
    const phrase = terms.join('');
    const scored = [...custom.map(indexDrink), ...menu].flatMap(
      ({ drink, words, numbers, name, shotCount: count }) => {
        if (shotCount && shotCount !== count) return [];
        const matched = terms.every((term) => {
          if (/^\d+(?:\.\d+)?(?:oz|ml|mg|g)$/.test(term)) return numbers.has(term);
          if (/^\d+(?:\.\d+)?$/.test(term))
            return [...numbers].some((n) => n.replace(/[a-z]+$/, '') === term);
          return words.some((field) => field.includes(term));
        });
        if (!matched) return [];
        const label = compact(name);
        const rank = label === phrase ? 0 : label.startsWith(phrase) ? 1 : label.includes(phrase) ? 2 : 3;
        return [{ drink, rank }];
      },
    );
    matches.push(...scored.sort((a, b) => a.rank - b.rank).map((row) => row.drink));
  }
  for (const saved of savedName) if (!matches.includes(saved)) matches.push(saved);
  return { ...empty, matches, portion };
}
