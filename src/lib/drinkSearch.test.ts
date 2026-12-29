import { expect, it } from 'vitest';
import { DRINKS, type Drink } from '../metrics/caffeine/drinks';
import { searchDrinks } from './drinkSearch';
const chai: Drink = {
  id: 'custom-1',
  label: 'Half chai',
  mg: 33,
  serving: 'your own',
  custom: true,
  kind: 'tea',
};
const ids = (q: string) => searchDrinks(q, []).matches.map((d) => d.id);
it('finds every listed drink by name and keeps the exact name ahead of other matches', () => {
  for (const d of DRINKS) expect(ids(d.label)[0], d.label).toBe(d.id);
  expect(ids('espresso')[0]).toBe('espresso');
  expect(ids('coffee')[0]).toBe('drip-coffee');
  expect(ids('guayaki')).toEqual(['yerba-madre-15']);
  expect(ids('pre workout')).toContain('pre-workout');
});
it('respects the entire stated can size and units', () => {
  for (const phrase of ['redbull 12oz', '12 fl oz Red Bull', 'red bull 355 ml'])
    expect(ids(phrase)).toEqual(['red-bull-12']);
  expect(ids('red bull 8.4oz')).toEqual(['red-bull-8', 'red-bull-sf-8']);
  expect(ids('8 oz')).not.toContain('red-bull-8');
  expect(ids('12 oz')).not.toContain('cold-brew');
  expect(ids('5mg')).not.toContain('drip-coffee');
  expect(ids('half a 16 oz cold brew')).toContain('cold-brew');
});
it('recognizes only explicit serving prefixes and leaves the catalog untouched', () => {
  for (const [query, factor] of [
    ['1/4', '0.25'],
    ['quarter of a', '0.25'],
    ['a quarter of an', '0.25'],
    ['half a', '0.5'],
    ['half of an', '0.5'],
    ['½', '0.5'],
    ['1/2', '0.5'],
    ['¾', '0.75'],
    ['three-quarters of an', '0.75'],
    ['3/4', '0.75'],
    ['2x', '2'],
    ['2 ×', '2'],
  ] as const) {
    const result = searchDrinks(query + ' espresso', []);
    expect(result.matches[0]?.id).toBe('espresso');
    expect(result.matches[0]?.mg).toBe(64);
    expect(result.portion?.factor).toBe(Number(factor));
  }
  expect(ids('half caf')).toEqual([]);
  expect(ids('half-caff coffee')).toEqual([]);
  expect(ids('1/3 espresso')).toEqual([]);
  expect(ids('espresso 1/2')).toEqual([]);
  expect(ids('half ½ espresso')).toEqual([]);
  expect(searchDrinks('Double espresso', []).portion).toBeUndefined();
  expect(searchDrinks('C4 16 oz', []).portion).toBeUndefined();
});
it('a custom name or typed total never receives a second multiplier', () => {
  for (const label of ['Half chai', '½ chai', '1/2 chai', 'Chai 33mg']) {
    const order = searchDrinks(label, [{ ...chai, label }]);
    expect(order.draft).toBeUndefined();
    expect(order.matches[0]?.mg).toBe(33);
    expect(order.portion).toBeUndefined();
  }
  const order = searchDrinks('Half chai 35mg', [chai]);
  expect(order.draft).toEqual({ label: 'Half chai', mg: 35 });
  expect(order.portion).toBeUndefined();
  expect(order.matches).toEqual([]);
});

it('counts espresso shots against a single shot, never against a double or a recipe', () => {
  for (const [query, count] of [
    ['1 shot', 1],
    ['2 shots', 2],
    ['two shots of espresso', 2],
    ['3 espresso shots', 3],
    ['double shot', 2],
    ['4x shots', 4],
    ['espresso shots × 2', 2],
  ] as const) {
    const order = searchDrinks(query, []);
    expect(
      order.matches.map((d) => d.id),
      query,
    ).toEqual(['espresso']);
    expect(order.portion, query).toMatchObject({ factor: count, mark: count + '×' });
    expect(order.matches[0]?.mg).toBe(64);
  }
  expect(ids('energy shot')).toContain('energy-shot');
  for (const query of ['2 shots latte', 'latte 2 shots', '2 shot latte']) {
    const order = searchDrinks(query, []);
    expect(order.portion, query).toBeUndefined();
    expect(order.matches[0]?.id, query).toBe('latte');
    expect(order.matches.every((d) => /\b2 (?:decaf )?shots\b/u.test(d.serving))).toBe(true);
  }
  expect(ids('2 shot decaf espresso')).toEqual([]);
  for (const query of ['1.5 shots', '2 shots x3', '-2 shots', '1–2 shots', '1/2 caf', '2 shots + 1 shot']) {
    const order = searchDrinks(query, []);
    expect(order.matches, query).toEqual([]);
    expect(order.portion, query).toBeUndefined();
  }
});

it('reads a single explicit serving count in either direction', () => {
  for (const query of [
    '2x coffee',
    'coffee x2',
    'coffee × 2',
    'x 2 coffee',
    '2×coffee',
    'coffee×2',
    '2 coffees',
    '2x coffees',
  ]) {
    const order = searchDrinks(query, []);
    expect(order.matches[0]?.id, query).toBe('drip-coffee');
    expect(order.portion, query).toMatchObject({ factor: 2, mark: '2×' });
  }
  const half = searchDrinks('half oat latte', []);
  expect(half.matches[0]?.id).toBe('recipe-iced-oat-latte');
  expect(half.portion?.factor).toBe(0.5);
  const cans = searchDrinks('3x 12 oz red bull', []);
  expect(cans.matches.map((d) => d.id)).toEqual(['red-bull-12']);
  expect(cans.portion?.factor).toBe(3);
  expect(ids('2x 12oz red bull')).toEqual(['red-bull-12']);
  expect(searchDrinks('12 oz red bull', []).portion).toBeUndefined();
  expect(searchDrinks('5 hour energy', []).portion).toBeUndefined();
  for (const query of ['2x coffee x3', 'half coffee ×2', 'half-caf x2', '0 shots', '2x 2 shots']) {
    expect(ids(query), query).toEqual([]);
  }
});

it('treats whole mg totals at either end as editable, preserving the name and never scaling them', () => {
  for (const [query, label] of [
    ['latte 90 mg', 'latte'],
    ['90mg my drink', 'my drink'],
    [' 90 MG Café 9 ', 'Café 9'],
    ['90mg Half chai', 'Half chai'],
    ['1/2 chai 90mg', '1/2 chai'],
    ['C4 90mg', 'C4'],
  ] as const) {
    const order = searchDrinks(query, [chai]);
    expect(order.draft).toEqual({ label, mg: 90 });
    expect(order.portion).toBeUndefined();
    expect(order.matches).toEqual([]);
    expect(order.amountOnly).toBe(false);
  }
});

it('offers bare mg for review and still finds every drink with that exact amount', () => {
  for (const mg of [1, 5, 90, 200, 1000]) {
    const order = searchDrinks(mg + ' mg', [chai]);
    expect(order.amountOnly).toBe(true);
    expect(order.draft).toEqual({ label: 'Caffeine', mg });
    expect(order.matches).toEqual(DRINKS.filter((d) => d.mg === mg));
  }
  expect(searchDrinks('33mg', [chai]).matches).toEqual([chai]);
  expect(searchDrinks('95', []).draft).toBeUndefined();
  for (const label of ['33mg', '2 shots', 'latte x2', '90mg My drink']) {
    const saved = { ...chai, label };
    const result = searchDrinks(label, [saved]);
    expect(result.matches[0]).toBe(saved);
    expect(result.amountOnly).toBe(false);
    expect(result.draft).toBeUndefined();
    expect(result.portion).toBeUndefined();
  }
});

it('does not convert ambiguous amounts, mixed units or concentrations into a total', () => {
  for (const query of [
    '0mg',
    '1001 mg tea',
    'tea 1.5mg',
    '1,500mg latte',
    '1.5 mg',
    '-5mg',
    'tea - 5mg',
    '5mg/100ml',
    '30mg per cup',
    '30 mg per 100 ml tea',
    'coffee 30 mg each',
    '50 mg + 20 mg',
    '70mg iced tea 90mg',
    '80mg 5 mg tea',
    '5g powder 20mg',
    '200 mg 12 fl oz drink',
    '12 oz drink 200mg',
    'cola 5% 50mg',
    '50mg tea 2%',
    'coffee 20–50 mg',
    '90mg x 2',
    '2 x 90mg',
    '50 mg tablets',
    '1/2 mg tea',
    'chai <90 mg',
    'chai ~70 mg',
    'chai 25-50 mg',
    '3 coffees 80mg each',
    '80mg/100ml',
    'chai ≤ 90mg',
    'chai ~ 70mg',
    '70mg ± 5',
    'chai 25 to 50 mg',
    '90mg to 100mg tea',
    'about 90mg',
    'roughly 90mg latte',
    '1.5 shots 90mg each',
    '25% chai 90mg',
    '80mg : 100ml',
  ]) {
    const order = searchDrinks(query, []);
    expect(order.draft, query).toBeUndefined();
    expect(order.matches, query).toEqual([]);
    expect(order.amountOnly, query).toBe(false);
  }
});
