import { readFileSync, existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { contact } from './contact.mjs';

// Checkpoints must verify the same bytes the generator would write, including
// preview pages when public contact details have not yet been configured.
const check = process.argv.includes('--check');
const stale = [];
function emit(path, data) {
  if (check) {
    if (!existsSync(path) || !readFileSync(path).equals(Buffer.from(data))) stale.push(path);
    return;
  }
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, data);
}
const copyAsset = (source, target) => emit(target, readFileSync(source));

const pages = JSON.parse(readFileSync('src/release/notices.json', 'utf8'));
const metadata = JSON.parse(readFileSync('store/metadata.json', 'utf8'));
const route = { support: '', privacy: 'privacy/', 'health-privacy': 'consumer-health/', terms: 'terms/' };
const esc = (s) =>
  String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
const root = 'store-kit/site/';
for (const name of ['icon.svg', 'shore.webp', 'font-licenses.txt']) copyAsset('public/' + name, root + name);
for (const font of ['dm-sans', 'newsreader']) {
  copyAsset(
    'node_modules/@fontsource-variable/' + font + '/files/' + font + '-latin-standard-normal.woff2',
    root + font + '.woff2',
  );
}
copyAsset('store/site.css', root + 'site.css');
for (const [id, slug] of Object.entries(route)) {
  const page = pages[id];
  const base = slug ? '../' : './';
  const link = (key, text) =>
    '<a href="' +
    base +
    route[key] +
    'index.html"' +
    (key === id ? ' aria-current="page"' : '') +
    '>' +
    esc(text) +
    '</a>';
  const url = contact.configured ? '<link rel="canonical" href="' + esc(contact.site) + '/' + slug + '">' : '';
  const address = contact.configured
    ? '<p>' +
      esc(contact.operator) +
      '<br><a href="mailto:' +
      esc(contact.email) +
      '">' +
      esc(contact.email) +
      '</a></p>'
    : '<p>Private preview. A public support inbox has not been configured.</p>';
  const html = `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self'; style-src 'self'; font-src 'self'; base-uri 'none'; form-action 'none'">
<meta name="referrer" content="no-referrer">
${url || '<meta name="robots" content="noindex,nofollow">'}
<link rel="stylesheet" href="${base}site.css">
<link rel="icon" href="${base}icon.svg">
<title>${esc(page.title)} · Demi</title></head>
<body><header>
<a href="${base}index.html" class="brand">Demi<img width="24" height="24" src="${base}icon.svg" alt=""></a>
<nav aria-label="Support and policies">${link('support', 'Support')}${link('privacy', 'Privacy')}${link('terms', 'Terms')}${link('health-privacy', 'Consumer Health Data Privacy Policy')}</nav>
</header>
<main>
<article><div class="edition">Demi for iPhone · ${esc(pages.edition)}</div>
<h1>${esc(page.title)}</h1>
<p class="lead">${esc(page.intro)}</p>
${page.sections.map(([heading, copy]) => '<section><h2>' + esc(heading) + '</h2><p>' + esc(copy) + '</p></section>').join('\n')}
</article>
<aside aria-label="Contact"><img class="print" src="${base}shore.webp" alt="">
<h2>Contact</h2>${address}
<p>For privacy or support requests, please leave health information out of your message.</p>
</aside></main><footer>${link('support', 'Demi support')} · <a href="${base}font-licenses.txt">Font licenses</a></footer>
</body></html>`;
  emit(root + slug + 'index.html', html);
}
copyAsset('store/metadata.json', 'store-kit/metadata.json');
// The kit can travel without the source tree. Preserve source paths as text.
function guide(name, target) {
  const copy = readFileSync('docs/' + name, 'utf8').replace(
    /\[([^\]]+)\]\((?!https?:|#)([^)]+)\)/g,
    (_, label, url) => label + ' (source `' + (url.startsWith('../') ? url.slice(3) : 'docs/' + url) + '`)',
  );
  emit('store-kit/' + target, copy);
}
guide('app-store.md', 'App-Store-review.md');
copyAsset('ios/Daymark/Assets.xcassets/AppIcon.appiconset/Demi.png', 'store-kit/Demi-icon.png');
const fields = ['name', 'subtitle', 'category', 'promotionalText', 'description', 'keywords', 'reviewNotes'];
const titles = [
  'Name',
  'Subtitle',
  'Category',
  'Promotional text',
  'Description',
  'Keywords',
  'Notes for App Review',
];
emit(
  'store-kit/Listing.txt',
  'Demi · iPhone · ' +
    metadata.locale +
    ' · ' +
    metadata.version +
    '\n\n' +
    fields.map((key, i) => titles[i] + '\n' + metadata[key]).join('\n\n') +
    '\n\n' +
    (contact.configured
      ? 'Support\n' + contact.site + '/\n\nPrivacy\n' + contact.site + '/privacy/\n'
      : 'Private preview. Add verified seller contact details before publishing the support and privacy pages.\n'),
);
// A local-only review sheet lives outside the public hosting directory.
copyAsset('store/review.css', 'store-kit/review.css');
guide('verification.md', 'Verification.md');
guide('healthkit.md', 'Device-testing.md');
const captures = [
  [
    '01-today',
    'Today with Miso',
    'Feed him, give him a scratch or share a picture. The diary is one tap away.',
  ],
  ['02-drinks', 'Your usual order', 'Log the drink you had, adjust the serving or choose an earlier time.'],
  ['03-science', 'By bedtime', 'An example espresso logged at 9:30 am leaves an estimated 10 mg at 11 pm.'],
  ['06-replay', 'Try half', 'Change the serving in the forecast while keeping the original entry.'],
  [
    '05-sleep',
    'Your sleep goal',
    'Seven hours asleep toward an eight-hour goal. This example uses a simulated Apple Health response.',
  ],
  [
    '04-tea',
    'Tea for two',
    'Enter 210003 in Friends. Sora brings a cookie. No messages or sleep records cross devices.',
  ],
];
const hasShots = captures.every(([name]) => existsSync('store-kit/screenshot-drafts/' + name + '.png'));
const figures = captures
  .map(([name, title, copy]) => {
    const path = 'screenshot-drafts/' + name + '.png';
    const thumb = 'thumbnails/' + name + '.png';
    const preview = existsSync('store-kit/' + thumb) ? thumb : path;
    return (
      '<figure><a href="' +
      path +
      '"><img width="1320" height="2868" src="' +
      preview +
      '" alt="View the full ' +
      esc(title) +
      ' screenshot"></a><figcaption><b>' +
      esc(title) +
      '</b>' +
      esc(copy) +
      '</figcaption></figure>'
    );
  })
  .join('');
const results = existsSync('store-kit/Readiness.txt') ? '<a href="Readiness.txt">Local checks</a>' : '';
const overview = `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><meta name="referrer" content="no-referrer">
<title>Demi for iPhone · Private review</title><link rel="stylesheet" href="review.css">
</head><body>
<header><div class="title"><img src="Demi-icon.png" width="43" height="43" alt="">Demi</div>
<nav aria-label="Review files"><a href="Listing.txt">Store listing</a><a href="App-Store-review.md">Review plan</a><a href="site/index.html">Support &amp; policies</a></nav></header>
<main>
<div class="status">Private review · iPhone 1.0 · US English</div>
<h1>Caffeine, sleep &amp; Miso.</h1>
<p class="intro">Follow one morning from the first espresso to a visit from Sora. Your diary stays on your phone, even when Miso goes out for tea.</p>
${hasShots ? '<small>Six draft screens from the offline WebKit walkthrough. Open any screen at 1320 × 2868. All entries are fictional.</small><div class="grid">' + figures + '</div>' : '<p>Run <code>npm run ios:smoke -- --capture</code> with WebKit and rebuild this kit to include screen drafts.</p>'}
<section><h2>Before submission</h2>
<p>Keep this folder private. Only the <strong>site</strong> subfolder is intended for hosting, after review and approval.</p>
<div class="next">
<div><h3>Seller &amp; support</h3><p>Confirm the registered seller, name rights, inbox, territory and pricing. Review the support and privacy pages, then verify their public addresses.</p></div>
<div><h3>Sign &amp; test</h3><p>Use full Xcode with the approved App ID, signing team and HealthKit capability. Check permission choices, sleep, sharing and erase on a real iPhone.</p></div>
<div><h3>Privacy &amp; age rating</h3><p>Review the final privacy report, legal notices, declarations and age questionnaire. The intended audience is adults 18 and older.</p></div>
<div><h3>Final archive</h3><p>Match the screenshots and listing to the signed build. Verify the reviewer steps, record the build number and validate the release archive.</p></div>
</div>
<nav aria-label="More release files">${results}<a href="Verification.md">Test record</a><a href="Device-testing.md">Device testing</a><a href="metadata.json">Listing data</a><a href="Demi-icon.png">App icon</a><a href="site/privacy/index.html">Privacy</a><a href="site/consumer-health/index.html">Consumer health</a><a href="site/terms/index.html">Terms</a></nav>
</section></main></body></html>`;
emit('store-kit/Start-here.html', overview);
if (stale.length) {
  console.error('Run npm run store:kit to refresh the following files\n' + stale.join('\n'));
  process.exitCode = 1;
} else if (check) {
  console.log('Generated review files match the current sources and public contact settings.');
} else {
  console.log(
    'Built four local pages and listing drafts.' +
      (contact.configured ? '' : ' Preview only. No public contacts configured.'),
  );
}
