import { expect, it } from 'vitest';
import { formatWeight, parseWeight, weightInput } from './weight';

it('converts pounds at the boundary and preserves every stored tenth of a kilogram', () => {
  for (let i = 300; i <= 2500; i++) {
    const kg = i / 10;
    expect(formatWeight(parseWeight(formatWeight(kg, 'lb'), 'lb')!, 'kg')).toBe(String(kg));
    expect(parseWeight(formatWeight(kg, 'kg'), 'kg')).toBe(kg);
  }
  expect(parseWeight('154', 'lb')).toBeCloseTo(69.8532, 4);
  expect(parseWeight(' 64,5 ', 'kg')).toBe(64.5);
  expect(parseWeight(' ', undefined)).toBeUndefined();
});

it('keeps the saved weight when the input is invalid', () => {
  for (const raw of ['1e2', '0x50', '3.4.5', '30kg', '29.99', '250.01']) {
    expect(parseWeight(raw, 'kg')).toBeNull();
  }
  expect(parseWeight('66', 'lb')).toBeNull();
  expect(parseWeight('552', 'lb')).toBeNull();
});

it('applies an explicit unit before checking the number and keeps the chosen unit for bare values', () => {
  expect(weightInput(' 154 LBS ', 'kg')).toEqual({ weightUnit: 'lb', bodyWeightKg: 69.8532 });
  expect(weightInput('64,5kg', 'lb')).toEqual({ weightUnit: 'kg', bodyWeightKg: 64.5 });
  expect(weightInput('300 lb', 'kg')).toEqual({ weightUnit: 'lb', bodyWeightKg: 136.0777 });
  expect(weightInput('300', 'kg').bodyWeightKg).toBeNull();
  expect(weightInput('154', 'lb').bodyWeightKg).toBe(69.8532);
  expect(weightInput('', 'lb')).toEqual({ weightUnit: 'lb', bodyWeightKg: undefined });
  for (const ambiguous of [
    '12 kg',
    '90 kg lb',
    '180lbs + 2',
    '2e2 kg',
    '100.3.4 lb',
    '-140lb',
    '0x64kg',
    'kg',
    '5,1,5kg',
  ]) {
    expect(weightInput(ambiguous, 'kg').bodyWeightKg).toBeNull();
  }
});

it('preserves every displayed tenth of a pound through storage and unit changes', () => {
  for (let i = 661; i <= 5512; i++) {
    const pounds = String(i / 10);
    const kg = parseWeight(pounds, 'lb')!;
    expect(kg).toBeGreaterThanOrEqual(30);
    expect(kg).toBeLessThanOrEqual(250);
    expect(formatWeight(kg, 'lb')).toBe(pounds);
  }
});
