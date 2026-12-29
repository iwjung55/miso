// Read-only iPhone release check. No network requests, signing or submissions.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { isIP } from 'node:net';
import { fileDigest, inputsDigest, screens } from './bundle-inputs.mjs';
import { loadEnv } from 'vite';

const env = { ...loadEnv('production', process.cwd(), ''), ...process.env };
const run = (bin, ...args) => {
  const result = spawnSync(bin, args, { encoding: 'utf8' });
  return result.status === 0 ? result.stdout.trim() : '';
};
function read(path) {
  try {
    return readFileSync(path, 'utf8');
  } catch {
    return '';
  }
}
function parse(value) {
  try {
    return JSON.parse(value) ?? {};
  } catch {
    return {};
  }
}
const plist = (path) => parse(run('plutil', '-convert', 'json', '-o', '-', path));
let open = 0;
function check(ok, message) {
  console.log(ok ? 'OK   ' : 'OPEN ', message);
  if (!ok) open++;
}

console.log('Demi · offline iPhone release review');
const listingText = read('store/metadata.json');
const listing = parse(listingText);
check(
  listingText && listingText === read('store-kit/metadata.json'),
  'Generated listing matches store/metadata.json (npm run store:kit).',
);
const limits = { name: 30, subtitle: 30, promotionalText: 170, description: 4000, reviewNotes: 4000 };
for (const [key, limit] of Object.entries(limits)) {
  const value = listing[key];
  const units = key === 'reviewNotes' ? 'bytes' : 'characters';
  const str = typeof value === 'string' ? value.trim() : '';
  const count = units === 'bytes' ? Buffer.byteLength(str) : [...str].length;
  check(count && count <= limit && value === str, `Listing ${key} (${count}/${limit} ${units}).`);
}
const keys = typeof listing.keywords === 'string' ? listing.keywords : '';
const bytes = Buffer.byteLength(keys);
const words = keys.toLowerCase().split(',');
check(
  bytes <= 100 &&
    words.every((w) => [...w.trim()].length >= 3 && w === w.trim()) &&
    new Set(words).size === words.length,
  `Distinct keywords (${bytes}/100 bytes).`,
);
check(
  listing.locale === 'en-US' &&
    listing.category === 'Health & Fitness' &&
    typeof listing.reviewNotes === 'string' &&
    listing.reviewNotes.includes('000000') &&
    !/\b(free|sale|discount)\b/i.test([listing.name, listing.subtitle, keys].join(' ')),
  'US wellness listing, guest review code and no pricing terms in search fields.',
);

const operator = env.VITE_OPERATOR_NAME?.trim();
const email = env.VITE_SUPPORT_EMAIL?.trim();
const support = env.VITE_SUPPORT_URL?.trim().replace(/\/+$/, '');
const placeholder = /\b(?:example|placeholder|todo|changeme|localhost|invalid|test)\b/i;
const domain = (host) =>
  !placeholder.test(host) &&
  !isIP(host) &&
  /^(?:[a-z\d](?:[a-z\d-]*[a-z\d])?\.)+[a-z]{2,}$/i.test(host) &&
  !/\.(local|internal|lan|home|arpa)$/i.test(host);
function validSite(value) {
  try {
    const url = new URL(value);
    return (
      /^https:\/\//i.test(value) &&
      domain(url.hostname) &&
      !url.username &&
      !url.password &&
      !/[<>"'?#\\\s]/.test(value)
    );
  } catch {
    return false;
  }
}
check(
  operator && operator.length <= 150 && !/[<>\x00-\x1f]/.test(operator) && !placeholder.test(operator),
  'VITE_OPERATOR_NAME is set and passes local format checks.',
);
check(
  email &&
    email.length <= 254 &&
    /^[a-z0-9_+-]+(?:\.[a-z0-9_+-]+)*@[^@]+$/i.test(email) &&
    domain(email.split('@')[1]),
  'VITE_SUPPORT_EMAIL has a public email format.',
);
check(validSite(support), 'VITE_SUPPORT_URL is a public HTTPS base without credentials, query or fragment.');
const notices = parse(read('src/release/notices.json'));
const paths = { support: '', privacy: 'privacy/', 'health-privacy': 'consumer-health/', terms: 'terms/' };
function hasNotice(text, id) {
  const page = notices[id];
  return (
    Array.isArray(page?.sections) &&
    page.sections.length > 0 &&
    [notices.edition, page.title, page.intro, ...page.sections.flat()].every((s) => s && text.includes(s))
  );
}
for (const [id, path] of Object.entries(paths)) {
  const html = read(`store-kit/site/${path}index.html`);
  const plain = html
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replace(/&#(?:39|x27);|&apos;/g, "'")
    .replaceAll('&amp;', '&');
  check(
    validSite(support) &&
      plain.includes(`<link rel="canonical" href="${support}/${path}">`) &&
      operator &&
      email &&
      plain.includes(operator) &&
      plain.includes(`href="mailto:${email}"`) &&
      hasNotice(plain, id) &&
      !/private preview/i.test(html),
    `Local /${path} matches notice, support URL and contact (npm run store:kit).`,
  );
}

const ios = 'ios/Daymark/';
const project = plist('ios/Daymark.xcodeproj/project.pbxproj').objects ?? {};
const target = Object.values(project).find(
  (o) => o.isa === 'PBXNativeTarget' && o.productType === 'com.apple.product-type.application',
);
const configs = project[target?.buildConfigurationList]?.buildConfigurations?.map((id) => project[id]) ?? [];
const settings = configs.map((c) => c.buildSettings);
const common = (key, pattern) => {
  const values = settings.map((s) => s[key]);
  return (
    ['Debug', 'Release'].every((n) => configs.some((c) => c.name === n)) &&
    new Set(values).size === 1 &&
    pattern.test(values[0] ?? '')
  );
};
check(
  common('PRODUCT_BUNDLE_IDENTIFIER', /^[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/) &&
    !placeholder.test(settings[0].PRODUCT_BUNDLE_IDENTIFIER),
  'One bundle ID across target configurations. Confirm registration separately.',
);
check(common('DEVELOPMENT_TEAM', /^[A-Z0-9]{10}$/), 'Same signing team in Debug and Release.');
const info = plist(ios + 'Info.plist');
check(
  listing.version === '1.0' &&
    common('MARKETING_VERSION', /^1\.0$/) &&
    common('CURRENT_PROJECT_VERSION', /^[1-9]\d*$/) &&
    info.CFBundleShortVersionString === '$(MARKETING_VERSION)' &&
    info.CFBundleVersion === '$(CURRENT_PROJECT_VERSION)' &&
    common('TARGETED_DEVICE_FAMILY', /^1$/),
  'iPhone target, listing version and positive build number agree.',
);
const resources = (target?.buildPhases ?? [])
  .map((id) => project[id])
  .filter((phase) => phase.isa === 'PBXResourcesBuildPhase')
  .flatMap((phase) => phase.files.map((id) => project[project[id]?.fileRef]?.path));
check(
  ['Web', 'Assets.xcassets', 'PrivacyInfo.xcprivacy', 'Notices.txt'].every((name) =>
    resources.includes(name),
  ) && read(ios + 'Notices.txt').includes('MIT License'),
  'Web folder, asset catalog, privacy manifest and licenses in Copy Bundle Resources.',
);
const icon = run(
  'sips',
  '-g',
  'pixelWidth',
  '-g',
  'pixelHeight',
  '-g',
  'hasAlpha',
  ios + 'Assets.xcassets/AppIcon.appiconset/Demi.png',
);
check(
  /pixelWidth: 1024\b/.test(icon) && /pixelHeight: 1024\b/.test(icon) && /hasAlpha: no/.test(icon),
  '1024 × 1024 opaque app icon.',
);
const entitlements = plist(ios + 'Daymark.entitlements');
check(
  common('CODE_SIGN_ENTITLEMENTS', /^Daymark\/Daymark\.entitlements$/) &&
    entitlements['com.apple.developer.healthkit'] === true &&
    Object.keys(entitlements).length === 1 &&
    /sleep/i.test(info.NSHealthShareUsageDescription) &&
    !('NSHealthUpdateUsageDescription' in info),
  'HealthKit entitlement and purpose text for reading Sleep only.',
);
check(
  /save/i.test(info.NSPhotoLibraryAddUsageDescription) && !('NSPhotoLibraryUsageDescription' in info),
  'Add-only Photos usage text for saving a picture.',
);
const manifest = plist(ios + 'PrivacyInfo.xcprivacy');
check(
  manifest.NSPrivacyTracking === false &&
    manifest.NSPrivacyCollectedDataTypes?.length === 0 &&
    manifest.NSPrivacyAccessedAPITypes?.some(
      (entry) =>
        entry.NSPrivacyAccessedAPIType === 'NSPrivacyAccessedAPICategoryUserDefaults' &&
        entry.NSPrivacyAccessedAPITypeReasons?.includes('CA92.1'),
    ),
  'Privacy manifest matches intended local storage and no tracking.',
);
const web = read(ios + 'Web/index.html');
const header = web.slice(0, 16384);
const js = web.match(/<script>([\s\S]+)<\/script>/)?.[1] ?? '';
check(
  header.includes(
    '<meta name="demi-inputs" content="' + inputsDigest({ operator, email, site: support }) + '">',
  ),
  'Bundled frontend matches current source, artwork, lockfile and public configuration.',
);
const captures = parse(read('store-kit/Captures.json'));
check(
  web &&
    captures.documentHash === createHash('sha256').update(web).digest('hex') &&
    screens.every((key) => {
      try {
        const path = 'store-kit/screenshot-drafts/' + key + '.png';
        const preview = 'store-kit/thumbnails/' + key + '.png';
        const image = readFileSync(path);
        const thumbnail = readFileSync(preview);
        return (
          image.readUInt32BE(16) === 1320 &&
          image.readUInt32BE(20) === 2868 &&
          thumbnail.readUInt32BE(16) === 440 &&
          thumbnail.readUInt32BE(20) === 956 &&
          captures.thumbnails?.[key] === fileDigest(preview) &&
          captures.drafts?.[key] === fileDigest(path)
        );
      } catch {
        return false;
      }
    }),
  'Six WebKit screenshot drafts and thumbnails match the packaged app (npm run ios:smoke -- --capture).',
);
const hash = createHash('sha256').update(js).digest('base64');
check(
  !['DaymarkURL', 'NSLocalNetworkUsageDescription', 'NSAppTransportSecurity'].some((key) => key in info) &&
    header.includes("connect-src 'none'") &&
    header.includes(`script-src 'sha256-${hash}'`) &&
    ['demiDiary', 'demiShare', 'daymarkHealth', 'Visit code', 'demi://licenses'].every((key) =>
      js.includes(key),
    ) &&
    !/api\/(whoop|tea|circle|rooms)\b|serviceWorker|\bfetch\(|\bWebSocket\(/.test(js),
  'Offline policy, script hash and native bridge references match (npm run ios:prepare).',
);
check(
  Object.keys(paths).every((id) => hasNotice(js, id)),
  'Bundled policies and help match src/release/notices.json.',
);
check(
  email &&
    operator &&
    js.includes(operator) &&
    js.includes(email) &&
    header.includes(`<meta name="demi-support" content="${email}">`) &&
    !/private preview|private test has no public support inbox/i.test(js),
  'Bundled operator and support contact match and omit preview text.',
);
const xcode = Number(run('xcodebuild', '-version').match(/^Xcode (\d+)/)?.[1]);
const sdk = parseInt(run('xcrun', '--sdk', 'iphoneos', '--show-sdk-version'), 10);
check(xcode >= 26 && sdk >= 26, 'Full Xcode 26+ with iPhoneOS SDK 26+ selected.');

for (const gate of ['RIGHTS', 'PRIVACY', 'DEVICE', 'ARCHIVE', 'REVIEWER']) {
  check(env['REVIEW_' + gate] === 'approved', `REVIEW_${gate} evidence recorded per docs/app-store.md.`);
}
console.log(
  open
    ? `${open} items open. Keep the build private.`
    : 'Local checks complete. Confirm evidence against the exact signed archive before any submission.',
);
process.exitCode = open ? 1 : 0;
