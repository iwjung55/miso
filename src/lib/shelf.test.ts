import { expect, it } from 'vitest';
import { DEFAULT_QUICK_IDS, findDrink, type Drink } from '../metrics/caffeine/drinks';
import { samePins, shelfDrinks, validPins } from './shelf';

const tea: Drink = { id: 'custom-1', label: 'House tea', mg: 24, serving: 'cup', kind: 'tea', custom: true };
const ids = (drinks: Drink[]) => drinks.map((d) => d.id);

it('keeps pins first, fills by existing rank and never changes the input order or serving', () => {
  const usual = Object.freeze([findDrink('espresso')!, tea, findDrink('cold-brew')!]);
  const pins = Object.freeze([tea.id, 'black-tea']);
  const shelf = shelfDrinks(pins, usual, [tea]);
  expect(ids(shelf)).toEqual([tea.id, 'black-tea', 'espresso', 'cold-brew', 'drip-coffee', 'red-bull-8']);
  expect(shelf[0]).toBe(tea);
  expect(usual[1]!.mg).toBe(24);
  expect(ids(shelfDrinks([], usual, [tea])).slice(0, 3)).toEqual(['espresso', tea.id, 'cold-brew']);
});

it('falls back to six defaults for empty history, stale shortcuts and duplicates', () => {
  expect(ids(shelfDrinks([], [], []))).toEqual(DEFAULT_QUICK_IDS);
  expect(ids(shelfDrinks(['missing', tea.id, 'espresso', 'espresso'], [tea, tea], []))).toEqual(DEFAULT_QUICK_IDS);
  const reversed = [...DEFAULT_QUICK_IDS].reverse();
  expect(ids(shelfDrinks([...reversed, tea.id], [tea], [tea]))).toEqual(reversed);
});

it('accepts only ordered, unique current menu ids and equates unpinned with an empty list', () => {
  expect(validPins([...DEFAULT_QUICK_IDS], [])).toBe(true);
  expect(validPins([tea.id], [tea])).toBe(true);
  expect(validPins([tea.id], [])).toBe(false);
  expect(validPins(new Array(1), [])).toBe(false);
  expect(validPins([...DEFAULT_QUICK_IDS, tea.id], [tea])).toBe(false);
  expect(samePins([], undefined)).toBe(true);
  expect(samePins(['espresso', tea.id], [tea.id, 'espresso'])).toBe(false);
});
