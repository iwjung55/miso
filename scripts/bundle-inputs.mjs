// Bind the local release checks to the same frontend inputs used when packaging.
// Deliberately exclude environment secrets, device data, generated files and tests.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';

export function inputsDigest({ operator, email, site }) {
  const hash = createHash('sha256');
  const sources = readdirSync('src', {recursive: true, withFileTypes: true})
    .filter(item => item.isFile() && !/\.test\.|^\./.test(item.name))
    .map(item => item.parentPath + '/' + item.name);
  const files = [...sources, 'package-lock.json', 'tsconfig.json', 'scripts/ios.mjs', 'scripts/contact.mjs',
    'scripts/bundle-inputs.mjs', 'public/shore.webp', 'public/moonrise.webp', 'public/icon.svg'];
  for (const path of files.sort()) {
    const data = readFileSync(path);
    hash.update(JSON.stringify([path, data.length]));
    hash.update(data);
  }
  return hash.update(JSON.stringify([operator || '', email || '', site || ''])).digest('hex');
}

export function fileDigest(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

export const screens = ['01-today', '02-drinks', '03-science', '04-tea', '05-sleep', '06-replay'];
