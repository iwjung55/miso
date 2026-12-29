import type { Scarf } from './miso';

// Version one is a tiny illustration recipe, not a login, address or friend ID.
// Keep the order stable so an old paper card always recreates the same visitor.
const colors: readonly Scarf[] = ['Poppy', 'Mint', 'Blueberry', 'Honey', 'Lilac'];
export const gifts = ['toast', 'cookie', 'heart'] as const;
export type Gift = (typeof gifts)[number];
export const visitNames = ['Sora', 'Kumo', 'Nori', 'Mochi', 'Yuki', 'Umi', 'Mugi', 'Hana', 'Maru', 'Yuzu'];
const check = (digits: string) =>
  (10 - ([...digits].reduce((n, digit, i) => n + Number(digit) * (i % 2 ? 1 : 3), 0) % 10)) % 10;

export function visitCode(scarf: Scarf, gift: Gift, seed: number) {
  if (!Number.isInteger(seed) || seed < 0 || seed > 999 || !colors.includes(scarf) || !gifts.includes(gift))
    throw new RangeError('Invalid visit');
  const first = String(colors.indexOf(scarf)) + gifts.indexOf(gift) + String(seed).padStart(3, '0');
  return first + check(first);
}
export function readVisit(code: string) {
  if (!/^[0-4][0-2][0-9]{4}$/.test(code) || Number(code[5]) !== check(code.slice(0, 5))) return;
  return {
    scarf: colors[Number(code[0])]!,
    gift: gifts[Number(code[1])]!,
    name: visitNames[Number(code[4])]!,
  };
}
export function validGuests(codes: unknown): codes is string[] {
  return (
    Array.isArray(codes) &&
    codes.length <= 6 &&
    new Set(codes).size === codes.length &&
    codes.every((value) => typeof value === 'string' && !!readVisit(value))
  );
}
export const keepVisit = (codes: string[], code: string) => {
  if (!readVisit(code)) throw new Error('Invalid visit code');
  return [code, ...codes.filter((old) => old !== code)].slice(0, 6);
};
