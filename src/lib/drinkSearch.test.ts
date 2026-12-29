import { expect, it } from 'vitest';
import { DRINKS, type Drink } from '../metrics/caffeine/drinks';
import { searchDrinks } from './drinkSearch';
const chai: Drink = { id: 'custom-1', label: 'Half chai', mg: 33, serving: 'your own', custom: true, kind: 'tea' };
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
    ['half a', '0.5'],
    ['½', '0.5'],
    ['1/2', '0.5'],
    ['¾', '0.75'],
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
