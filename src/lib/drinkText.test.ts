import { expect, it } from 'vitest';
import { drinkDraft } from './drinkText';
it('keeps the name and uses an explicit whole mg amount', () => {
  expect(drinkDraft('  Café 9  65 MG ')).toEqual({ label: 'Café 9', mg: 65 });
  expect(drinkDraft('iced tea 40mg')).toEqual({ label: 'iced tea', mg: 40 });
});
it('leaves sizes, product names and ambiguous amounts alone', () => {
  for (const input of [
    'C4 12oz',
    '12 mg',
    'cola 300 ml',
    'cola 1.5 mg',
    'Tea 1,500 mg',
    'matcha -4mg',
    'espresso 0mg',
    'espresso 1001mg',
    'a 50mg 100mg',
    'cola 5mg/100 ml',
    'tea 10 - 50 mg',
  ])
    expect(drinkDraft(input)).toBeUndefined();
});
