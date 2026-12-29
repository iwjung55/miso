// Produce one local document. No origin configuration, remote code, service
// worker, optional provider relay or Health ZIP parser belongs in the iPhone app.
import { build } from 'vite';
import react from '@vitejs/plugin-react';
import { createHash } from 'node:crypto';
import { readFileSync, mkdirSync, writeFileSync, renameSync } from 'node:fs';
import { inputsDigest } from './bundle-inputs.mjs';
import { contact } from './contact.mjs';

const inline = (file, type) =>
  'data:image/' + type + ';base64,' + readFileSync('public/' + file).toString('base64');
const prints = { 'shore.webp': inline('shore.webp', 'webp'), 'moonrise.webp': inline('moonrise.webp', 'webp') };
const env = {
  IOS: 'true',
  ENABLE_WHOOP: 'false',
  DAY_PRINT: prints['shore.webp'],
  NIGHT_PRINT: prints['moonrise.webp'],
  SEAL_PRINT: inline('icon.svg', 'svg+xml'),
  OPERATOR_NAME: contact.operator,
  SUPPORT_EMAIL: contact.email,
  SUPPORT_URL: contact.site,
};
// Vite processes imports even in unreachable JSX. Completely omit files which
// bring in a server client or a file-parser worker, even as side effects.
const exclude = {
  'components/SocialAccess': ['SocialAccess', 'useSocialAccess'],
  'components/Circle': ['Arrival','Circle','useCircle','forgetCircle'],
  'components/TeaBreak': ['Visitor','TeaBreak','forgetTea'],
  'components/HealthFiles': ['HealthFiles'],
  'components/OfflineAccess': ['OfflineAccess'],
  'lib/offline': ['registerOffline'],
};
const native = {
  name: 'demi-native',
  enforce: 'pre',
  load(id) {
    for (const [name, exports] of Object.entries(exclude)) {
      if (id.endsWith('/src/' + name + '.tsx') || id.endsWith('/src/' + name + '.ts'))
        return exports.map((key) => 'export const ' + key + ' = () => null;').join('\n');
    }
  },
};
const result = await build({
  configFile: false, envDir: false, base: './', logLevel: 'warn',
  define: Object.fromEntries(Object.entries(env).map(([key, value]) => ['import.meta.env.VITE_' + key, JSON.stringify(value)])),
  plugins: [native, react()],
  build: {
    write: false, target: 'safari16', cssCodeSplit: false, modulePreload: false,
    assetsInlineLimit: 10_000_000, copyPublicDir: false, reportCompressedSize: false,
    rolldownOptions: { input: 'src/main.tsx', output: { codeSplitting: false, format: 'iife' } },
  },
});
const output = result.output;
const entry = output.find((item) => item.type === 'chunk' && item.isEntry);
const style = output.find((item) => item.fileName.endsWith('.css'));
if (!entry || !style || output.length !== 2)
  throw new Error('Unexpected native outputs ' + output.map((item) => item.fileName).join(', '));
const source = entry.code.replace(/<\/script/gi, '<\\/script').replace(/\r\n?/g, '\n');
if (/api\/(circle|tea|whoop)|serviceWorker|api\.prod\.whoop|\bfetch\(/.test(source)) throw new Error('Unexpected networking code');
const css = String(style.source).replace(/url\(["']?\.{0,2}\/(shore\.webp|moonrise\.webp)["']?\)/g, (_, name) => 'url(' + prints[name] + ')');
if (/<\/style/i.test(css) || /url\(["']?(?!["']|data:|%23|#)/.test(css)) throw new Error('Unexpected stylesheet resource ' + JSON.stringify(css.match(/url\(["']?(?!["']|data:|%23|#).{0,45}/g)?.slice(0,10)));
const hash = createHash('sha256').update(source).digest('base64');
const policy = [
  "default-src 'none'", "script-src 'sha256-" + hash + "'", "style-src 'unsafe-inline'",
  "font-src data:", "img-src data: blob:", "connect-src 'none'", "object-src 'none'",
  "base-uri 'none'", "form-action 'none'",
].join('; ');
const html = [
  '<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8">',
  '<meta name="demi-inputs" content="' + inputsDigest(contact) + '">',
  '<meta name="demi-support" content="' + contact.email + '">',
  '<meta http-equiv="Content-Security-Policy" content="' + policy + '">',
  '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">',
  '<meta name="color-scheme" content="light"><title>Demi · Caffeine &amp; Sleep</title>',
  '<style>' + css + '</style></head><body><div id="root"></div>',
  '<script>' + source + '</script></body></html>',
].join('\n');
const dir = 'ios/Daymark/Web';
mkdirSync(dir, { recursive: true });
writeFileSync(dir + '/index.tmp', html);
renameSync(dir + '/index.tmp', dir + '/index.html');
console.log('Packaged standalone Demi · ' + Buffer.byteLength(html) + ' bytes.' +
  (contact.configured ? '' : ' Private preview. Configure support before release.'));
