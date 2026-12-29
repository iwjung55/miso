// Local readiness check. No external requests or submissions.
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { isIP } from 'node:net';
import { loadEnv } from 'vite';
const env = { ...loadEnv('production', process.cwd(), ''), ...process.env };
const read = (file) => readFileSync(file, 'utf8');
const plist = read('ios/Daymark/Info.plist');
const project = read('ios/Daymark.xcodeproj/project.pbxproj');
const field = (name) =>
  plist
    .split('<key>' + name + '</key>')[1]
    ?.match(/^\s*<string>([^<]*)<\/string>/)?.[1]
    ?.trim();
const unresolved = (s) =>
  !s || /example|placeholder|todo|changeme|localhost|\.local$|\.invalid$|\.test$/i.test(s);
const publicAddress = (v) => {
  try {
    const u = new URL(v);
    return (
      !unresolved(u.hostname) &&
      u.hostname.includes('.') &&
      !isIP(u.hostname) &&
      u.protocol === 'https:' &&
      !u.username &&
      !u.password &&
      !u.search &&
      !u.hash
    );
  } catch {
    return false;
  }
};
const checks = [];
const check = (ok, msg) => {
  console.log(ok ? 'OK   ' : 'OPEN ', msg);
  if (!ok) checks.push(msg);
};
const email = env.VITE_SUPPORT_EMAIL?.trim();
console.log('Demi · local release review');
check(!unresolved(env.VITE_OPERATOR_NAME?.trim()), 'Set VITE_OPERATOR_NAME to the verified operator.');
check(
  !unresolved(email) &&
    /^[a-z0-9._+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(email) &&
    field('SupportEmail') === email &&
    env.CIRCLE_SUPPORT_EMAIL === email,
  'Use the same monitored address in VITE_SUPPORT_EMAIL, CIRCLE_SUPPORT_EMAIL and Info.plist SupportEmail.',
);
for (const key of ['PRIVACY_URL', 'HEALTH_PRIVACY_URL', 'SUPPORT_URL', 'TERMS_URL']) {
  check(publicAddress(env[key]), 'Supply the public HTTPS page for ' + key + '.');
}
check(
  publicAddress(field('DaymarkURL')) && field('DaymarkURL').endsWith('/'),
  'Set a dedicated HTTPS app origin in DaymarkURL.',
);
const ids = [...project.matchAll(/PRODUCT_BUNDLE_IDENTIFIER\s*=\s*([^;]+)/g)].map((m) => m[1]);
check(
  ids.length > 0 && ids.every((id) => !unresolved(id)) && new Set(ids).size === 1,
  'Match a registered bundle ID in all configurations.',
);
check(
  /DEVELOPMENT_TEAM\s*=\s*[A-Z0-9]{10};/.test(project),
  'Configure the signing team and verify the HealthKit entitlement.',
);
check(
  parseInt(
    spawnSync('xcrun', ['--sdk', 'iphoneos', '--show-sdk-version'], { encoding: 'utf8' }).stdout || '0',
    10,
  ) >= 26,
  'Verify the iPhone SDK with full Xcode.',
);
check(
  env.VITE_ENABLE_WHOOP !== 'true' &&
    !env.WHOOP_CLIENT_ID &&
    !env.WHOOP_CLIENT_SECRET &&
    !project.includes('ENABLE_WHOOP'),
  'Keep the deferred provider disabled.',
);
for (const gate of ['RIGHTS', 'PRIVACY', 'MODERATION', 'DEVICE', 'REVIEWER']) {
  check(
    env['REVIEW_' + gate] === 'approved',
    'Record the completed ' + gate.toLowerCase() + ' review described in docs/app-store.md.',
  );
}
console.log(
  checks.length
    ? checks.length + ' items open. Keep the build private.'
    : 'Local checks complete. Verify evidence and the signed archive manually before submission.',
);
process.exitCode = checks.length ? 1 : 0;
