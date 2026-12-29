import type { Settings } from '../data/types';

const KG_PER_LB = 0.45359237;
type Unit = Settings['weightUnit'];

export const formatWeight = (kg: number, unit: Unit) =>
  String(Math.round((unit === 'lb' ? kg / KG_PER_LB : kg) * 10) / 10);

/** Blank removes an optional value. Keep decimals typed on comma keyboards
 * and reject notation or unit suffixes the text field cannot disambiguate.
 * Round in the chosen unit first so 165 lb doesn't reappear as 164.9. */
export function parseWeight(raw: string, unit: Unit): number | undefined | null {
  const text = raw.trim().replace(',', '.');
  if (!text) return undefined;
  if (!/^\d+(?:\.\d+)?$/.test(text)) return null;
  const value = Number(text);
  if (value < Number(formatWeight(30, unit)) || value > Number(formatWeight(250, unit))) return null;
  const tenth = Math.round(value * 10) / 10;
  if (unit !== 'lb') return tenth;
  // Displayed endpoints in pounds are rounded too. Keep the stored
  // kilogram equivalent inside the range accepted by backup import.
  return Math.min(250, Math.max(30, Math.round(tenth * KG_PER_LB * 10000) / 10000));
}

/** The field accepts pasted units. A suffix applies to the typed value,
 * while changing the selector converts the already saved weight. */
export function weightInput(raw: string, selected: NonNullable<Unit>) {
  const text = raw.trim();
  const match = /^(\d+(?:[.,]\d+)?)\s*(kg|lbs?)$/i.exec(text);
  const weightUnit = match ? (match[2]!.toLowerCase() === 'kg' ? 'kg' : 'lb') : selected;
  const bodyWeightKg = parseWeight(match?.[1] ?? text, weightUnit);
  return { bodyWeightKg, weightUnit } as const;
}
