/** Fill an editable draft only. Require an explicit amount and unit, so
 * product names and package sizes are never mistaken for caffeine. */
export function drinkDraft(query: string) {
  const parts = /^(.+?)\s+([1-9]\d{0,3})\s*mg$/iu.exec(query.trim());
  if (!parts) return;
  const label = parts[1]!.trim();
  if (label.length > 60 || !/\p{L}/u.test(label) || /\d\s*mg\b|[-–+×/.,]$/iu.test(label)) return;
  const mg = Number(parts[2]);
  if (mg > 1000) return;
  return { label, mg };
}
