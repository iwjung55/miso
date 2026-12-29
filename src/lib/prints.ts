import { nativeApp } from './platform';

export const sealUrl = nativeApp ? import.meta.env.VITE_SEAL_PRINT : import.meta.env.BASE_URL + 'icon.svg';
export function printUrl(moon: boolean): string {
  if (nativeApp) return moon ? import.meta.env.VITE_NIGHT_PRINT : import.meta.env.VITE_DAY_PRINT;
  return import.meta.env.BASE_URL + (moon ? 'moonrise.webp' : 'shore.webp');
}
