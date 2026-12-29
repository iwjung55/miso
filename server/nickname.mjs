// Keep the only free-form field short. Normalize for filtering, retain the
// spelling of names in non-Latin scripts. Reports cover gaps in this filter.
export function nickname(name) {
  if (typeof name !== 'string' || name.length > 20) return null;
  const clean = name.normalize('NFKC').trim();
  if (!/^\p{L}[\p{L}\p{M} '’-]{0,19}$/u.test(clean)) return null;
  const folded = clean
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z]/g, '')
    .replace(/(.)\1+/g, '$1');
  if (
    /fuck|shit|bitch|cunt|nigah|kilyourself|kilurself|porn|nudes|^rape$|^whore$/.test(folded) ||
    /nigger|faggot/.test(clean.toLowerCase().replace(/[^a-z]/g, ''))
  )
    return null;
  return clean;
}
