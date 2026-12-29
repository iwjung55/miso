import { it, expect } from 'vitest';
import { gifts, keepVisit, readVisit, validGuests, visitCode } from './visit';
import { scarves, type Scarf } from './miso';

it('keeps old cards readable and reveals only illustration choices', () => {
  expect(readVisit('000000')).toEqual({ name: 'Sora', scarf: 'Poppy', gift: 'toast' });
  for (const color of Object.keys(scarves) as Scarf[])
    for (const gift of gifts) {
      for (const n of [0, 103, 999]) {
        const code = visitCode(color, gift, n);
        expect(readVisit(code)).toMatchObject({ scarf: color, gift });
        for (let i = 0; i < 6; i++) {
          const typo = code.slice(0, i) + ((Number(code[i]) + 1) % 10) + code.slice(i + 1);
          expect(readVisit(typo)).toBeUndefined();
        }
      }
    }
});
it('limits local visits, moves a returning guest to the front and rejects malformed imports', () => {
  const cards = Array.from({ length: 7 }, (_, index) => visitCode('Honey', 'heart', index));
  const saved = cards.reduce(keepVisit, [] as string[]);
  expect(validGuests(saved)).toBe(true);
  expect(saved).toEqual(cards.slice(1).reverse());
  expect(keepVisit(saved, cards[1]!)).toEqual([cards[1], ...saved.slice(0, 5)]);
  for (const invalid of [cards, ['000000', '000000'], [0], '000000', ['1111111'], ['999999'], [null]]) {
    expect(validGuests(invalid)).toBe(false);
  }
  expect(() => visitCode('Poppy', 'toast', 1000)).toThrow();
  expect(() => keepVisit([], '123')).toThrow();
});
