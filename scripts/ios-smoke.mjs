// Browser proof of the exact packaged document, with disposable native bridges.
// Never use this harness for real health data or a shipped build.
import { chromium, webkit, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { fileDigest, screens } from './bundle-inputs.mjs';

const url = pathToFileURL('ios/Daymark/Web/index.html').href;
const capture = process.argv.includes('--capture');
const output = 'store-kit/screenshot-drafts/';
const engine = process.env.ENGINE ?? 'webkit';
const browser =
  engine === 'webkit'
    ? await webkit.launch()
    : await chromium.launch({ channel: process.env.CHROME_CHANNEL || undefined });
const errors = [];
const widths = process.env.WIDTH ? [Number(process.env.WIDTH)] : [440, 320, 390];
if (capture) {
  mkdirSync(output, { recursive: true });
  mkdirSync('store-kit/thumbnails', { recursive: true });
}

async function test(width) {
  const shooting = capture && width === 440;
  const height = width === 440 ? 956 : width === 320 ? 568 : 844;
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: shooting ? 3 : 1,
    timezoneId: 'America/Los_Angeles',
    locale: 'en-US',
    hasTouch: true,
    isMobile: true,
    reducedMotion: 'reduce',
    offline: true,
  });
  const page = await context.newPage();
  const matches = (name) => ({ name, exact: true });
  const button = (name) => page.getByRole('button', matches(name));
  const click = (name) => button(name).click();
  const link = (name) => page.getByRole('link', matches(name)).first().click();
  page.setDefaultTimeout(16000);
  let checkpoint = 'launch';
  page.on('pageerror', (e) => {
    errors.push([engine, width, checkpoint, e.message.slice(0, 120), e.stack?.slice(0, 500)].join(' '));
  });
  page.on('request', (req) => {
    if (/^https?:/.test(req.url())) errors.push('Outbound request ' + req.url());
  });
  page.on('console', (m) => {
    if (m.type() === 'error')
      errors.push(
        [
          engine,
          width,
          checkpoint,
          'console',
          m.text().slice(0, 160),
          m.location().lineNumber,
          m.location().columnNumber,
        ].join(' '),
      );
  });
  await page.clock.setFixedTime(new Date('2026-12-20T10:30:00-08:00'));
  // JS closures on the test runner simulate the protected file across reloads.
  let raw = '';
  let minutes = 0;
  let connected = false;
  let share = null;
  let accepted = true;
  let failingAction = '';
  const privateError = 'Synthetic private bridge diagnostic';
  await page.exposeFunction('mockDiary', (m) => {
    if (m.action === 'read' && failingAction === 'readDiary') throw new Error(privateError);
    if (m.action === 'read') return raw;
    assert.equal(m.action, 'write');
    if (failingAction === 'save') throw new Error(privateError);
    raw = m.value;
    return true;
  });
  await page.exposeFunction('mockHealth', (m) => {
    if (m.action === failingAction) throw new Error(privateError);
    // A provisional authorization only becomes durable once the diary commits.
    if (m.action === 'connect' && failingAction === 'save') return { available: true, connected: true };
    if (m.action === 'connect') connected = true;
    if (m.action === 'disconnect') connected = false;
    if (m.action === 'sync')
      return {
        nights:
          connected && minutes
            ? [
                {
                  wakeAt: Date.parse('2026-12-20T07:30:00-08:00'),
                  asleepMin: minutes,
                  id: 'private-sample',
                },
              ]
            : [],
      };
    return { available: true, connected };
  });
  await page.exposeFunction('mockShare', (m) => {
    share = m;
    return accepted;
  });
  await page.addInitScript(() => {
    Object.defineProperty(window, 'webkit', {
      configurable: true,
      value: {
        messageHandlers: {
          demiDiary: { postMessage: window.mockDiary },
          demiShare: { postMessage: window.mockShare },
          daymarkHealth: { postMessage: window.mockHealth },
        },
      },
    });
  });
  const check = async (name, screenshot = false) => {
    checkpoint = name;
    await page.evaluate(() => document.fonts.ready.then(() => true));
    const overflow = await page.evaluate(() =>
      Math.max(
        document.body.scrollWidth - innerWidth,
        ...Array.from(document.querySelectorAll('dialog[open]')).map((d) => d.scrollWidth - d.clientWidth),
      ),
    );
    assert.ok(overflow <= 1, name + ' overflow ' + overflow + ' at ' + width);
    if (process.env.SHOTS)
      await page.screenshot({ path: process.env.SHOTS + '/' + name + width + '.png', scale: 'css' });
    if (screenshot && shooting) {
      await page.screenshot({ path: 'store-kit/thumbnails/' + name + '.png', scale: 'css' });
      const image = await page.screenshot({ path: output + name + '.png', scale: 'device' });
      assert.equal(image.readUInt32BE(16), 1320);
      assert.equal(image.readUInt32BE(20), 2868);
    }
    if (engine === 'chromium') {
      const { violations } = await new AxeBuilder({ page }).analyze();
      for (const v of violations)
        errors.push(
          name +
            ' ' +
            width +
            ' ' +
            v.id +
            ': ' +
            v.nodes[0]?.target +
            ' ' +
            v.nodes[0]?.failureSummary?.slice(0, 110),
        );
    }
    console.log(engine, width, name);
  };
  await page.goto(url);
  await expect(button('Start my day')).toBeVisible();
  await check('intro');
  if (width === 390) {
    // A temporary read or write failure at launch must leave the choice
    // editable and the diary untouched. Only a deliberate retry may save it.
    await click('Choose scarf');
    await click('Blueberry scarf');
    for (const action of ['readDiary', 'save']) {
      checkpoint = 'onboarding ' + action;
      failingAction = action;
      await click('Start my day');
      await expect(page.locator('.intro [role=alert]')).toContainText('Couldn’t save');
      await expect(button('Start my day')).toBeEnabled();
      await expect(button('Blueberry scarf')).toHaveAttribute('aria-pressed', 'true');
      await expect(page.locator('.intro')).not.toContainText(privateError);
      assert.equal(raw, '');
    }
    failingAction = '';
  }
  await click('Start my day');
  await expect(button('Feed Miso')).toBeVisible();
  if (width === 390) assert.equal(JSON.parse(raw).kv.settings.misoScarf, 'Blueberry');
  await check('01-today', true);
  await click('Feed Miso');
  await expect(button('Give him a scratch')).toBeVisible();
  await button('Log drink').tap();
  // Font readiness doesn't cover the six illustrated suggestions. Wait for the
  // WebP backgrounds before capturing the sheet, even on a cold WebKit launch.
  const plates = page.locator('.drink-results .cup-plate');
  await expect(plates.nth(5)).toBeAttached();
  await plates.evaluateAll(async (items) => {
    await Promise.all(
      items.slice(0, 6).map(async (item) => {
        const source = getComputedStyle(item).backgroundImage.match(/^url\(["']?(.+?)["']?\)$/)?.[1];
        if (!source) throw new Error('Missing suggested drink illustration');
        const image = new Image();
        image.src = source;
        await image.decode();
      }),
    );
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  await check('02-drinks', true);
  await click('Change log time, Now');
  await click('1h ago');
  await page
    .getByRole('button', { name: /^Log Espresso / })
    .first()
    .click();
  await expect(page.locator('.drink-dialog')).toHaveCount(0);
  await page.reload();
  await expect(button('Give him a scratch')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Edit Espresso at/ })).toBeVisible();
  await link('Science');
  await expect(page.locator('.atlas')).toBeVisible();
  await check('03-science', true);
  await click('Replay last drink');
  await page.locator('.rerun').getByRole('button', matches('Half')).click();
  await check('06-replay', true);
  await click('Close replay');
  await link('Friends');
  await check('friends');
  const code = page.getByLabel('Visit code', { exact: true });
  await code.fill('123123');
  await click('Invite in');
  await expect(page.getByRole('alert')).toContainText('six digits');
  await click('Send Miso');
  const name = page.getByLabel('Visiting as');
  await name.selectOption({ label: 'Yuzu' });
  await expect(name).toHaveValue('9');
  await click('Heart');
  const digits = await page.locator('.visit-number').innerText();
  await click('Share visit');
  await expect(page.locator('.visit [role=status]')).toHaveText('Visit shared.');
  assert.equal(share.name, 'miso-visit.png');
  assert.ok(share.data.startsWith('iVBOR'));
  if (process.env.SHOTS) writeFileSync(process.env.SHOTS + '/card.png', Buffer.from(share.data, 'base64'));
  await check('send');
  await click('All visits');
  await code.fill(digits);
  await expect(code).toHaveValue(digits);
  await click('Invite in');
  await expect(page.locator('.visit h1')).toContainText('sent a little love');
  await click('Cookie');
  await expect(page.locator('.visit [role=status]')).toContainText('Miso brought');
  await click('All visits');
  await code.fill('210003');
  await click('Invite in');
  await expect(page.locator('.visit h1')).toContainText('Sora brought');
  await check('04-tea', true);
  // Measure at the real viewport bottom. A stitched full-page capture can put
  // fixed navigation in front of content that is clear after scrolling.
  const gaps = await page.locator('.visit .tea-scene').evaluate((scene) => {
    const cookie = scene.querySelector('.pass-cookie').getBoundingClientRect();
    const saucer = Math.max(
      ...Array.from(scene.querySelectorAll('.tea-cup'), (cup) => cup.getBoundingClientRect().bottom),
    );
    return { top: cookie.top - saucer, bottom: scene.getBoundingClientRect().bottom - cookie.bottom };
  });
  console.log(engine, width, 'Gift clearance', gaps);
  assert.ok(gaps.top > 4 && gaps.bottom > 4, 'Gift too close to saucer or edge');
  await page.evaluate(() =>
    window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }),
  );
  const note = await page.locator('.visit .visit-note').boundingBox();
  const dock = await page.locator('.dock').boundingBox();
  assert.ok(note && dock && note.y + note.height < dock.y, 'Visit note covered by navigation');
  await click('Yarn');
  await expect(page.locator('.visit [role=status]')).toContainText('Miso caught it!');
  await click('Roll the yarn to Sora');
  await expect.poll(() => Object.values(JSON.parse(raw).kv['miso-care'])[0]?.play).toBe(true);
  await click('Heart');
  await click('Send Miso back');
  await expect(page.locator('.visit h1')).toHaveText('A card for Sora');
  await expect(page.locator('.visit .tea-scene [data-scarf]')).toHaveCount(2);
  await expect(page.locator('.visit-number')).toHaveText(digits);
  await expect(button('Share visit')).toBeEnabled();
  await check('reply');
  const invitation = share.data;
  await click('Share visit');
  await expect(page.locator('.visit [role=status]')).toHaveText('Visit shared.');
  assert.equal(share.name, 'miso-visit.png');
  assert.ok(share.data.startsWith('iVBOR') && share.data !== invitation);
  if (process.env.SHOTS)
    writeFileSync(process.env.SHOTS + '/two-cats.png', Buffer.from(share.data, 'base64'));
  const portrait = Buffer.from(share.data, 'base64');
  assert.deepEqual([portrait.readUInt32BE(16), portrait.readUInt32BE(20)], [1080, 1350]);
  await click('Back to Sora');
  await expect(page.locator('.visit h1')).toContainText('Sora brought');
  await page.reload();
  await expect(page.locator('.visit-guest')).toHaveCount(2);
  await click('Send Miso');
  await expect(name).toHaveValue('9');
  await click('Heart');
  await expect(page.locator('.visit-number')).toHaveText(digits);
  await click('All visits');
  await page.locator('.visit-guest button[aria-label^=Forget]').last().click();
  await expect(page.locator('.visit-guest')).toHaveCount(1);
  await page.locator('.visit-guest button').first().click();
  await expect(page.locator('.visit h1')).toContainText('Sora');
  await link('Today');
  await click('Share Miso');
  await click('Share picture');
  await expect.poll(() => share?.name).toBe('miso-postcard.png');
  await click('Close');
  await page.locator('.health-link').click();
  await expect(page.locator('body')).not.toContainText('WHOOP');
  await expect(page.locator('body')).not.toContainText('Choose file');
  if (width === 390) {
    for (const [action, message] of [
      ['connect', 'Couldn’t connect to Apple Health'],
      ['save', 'Couldn’t save your sleep preference'],
    ]) {
      failingAction = action;
      await click('Connect Apple Health');
      await expect(page.getByText(message)).toBeVisible();
      await expect(button('Connect Apple Health')).toBeEnabled();
      await expect(button('Retry Apple Health')).toHaveCount(0);
      await expect(page.locator('body')).not.toContainText(privateError);
      assert.ok(!JSON.parse(raw).kv.health?.apple);
    }
    await check('failed-opt-in');
    failingAction = '';
  }
  await click('Connect Apple Health');
  await expect(page.getByText(/No sleep to show/)).toBeVisible();
  minutes = 420;
  await click('Sync Apple Health');
  await expect(page.locator('.night-breakdown')).toContainText('7h asleep');
  await check('05-sleep', true);
  if (width === 390) {
    for (const [action, message] of [
      ['status', 'Couldn’t check the Apple Health connection'],
      ['sync', 'Couldn’t read sleep from Apple Health'],
    ]) {
      failingAction = action;
      await click('Sync Apple Health');
      await expect(page.getByText(message)).toBeVisible();
      await expect(page.locator('.night-breakdown, .await-rest')).toHaveCount(0);
      await expect(page.locator('body')).not.toContainText(privateError);
      failingAction = '';
      await click('Retry Apple Health');
      await expect(page.locator('.night-breakdown')).toContainText('7h asleep');
    }
    const disconnect = async () => {
      await click('Disconnect Apple Health');
      await click('Disconnect Apple Health');
    };
    failingAction = 'save';
    await disconnect();
    await expect(page.getByText(/Sync may still be on/)).toBeVisible();
    assert.ok(JSON.parse(raw).kv.health.apple);
    await expect(button('Retry Apple Health')).toHaveCount(0);
    failingAction = 'disconnect';
    await disconnect();
    await expect(page.getByText(/Retry to finish disconnecting/)).toBeVisible();
    assert.ok(!JSON.parse(raw).kv.health.apple && JSON.parse(raw).kv.health.unlink.apple);
    await check('disconnect-pending');
    failingAction = '';
    await click('Retry Apple Health');
    await expect(button('Connect Apple Health')).toBeEnabled();
    await expect.poll(() => JSON.parse(raw).kv.health.unlink?.apple).toBeFalsy();
    await click('Connect Apple Health');
    await expect(page.locator('.night-breakdown')).toContainText('7h asleep');
  }
  await link('Today');
  await expect(page.locator('.rest-badge strong')).toHaveText('88/100');
  await expect(page.locator('.club-miso')).toHaveAttribute('data-mood', 'Playful');
  minutes = 220;
  await page.evaluate(() => dispatchEvent(new Event('daymark-health-changed')));
  await expect(page.locator('.rest-badge strong')).toHaveText('46/100');
  await expect(page.locator('.club-miso')).toHaveAttribute('data-mood', 'Napping');
  // An interrupted connection can leave a local opt-in without a live native session.
  connected = false;
  await page.locator('.health-link').click();
  await page.evaluate(() => dispatchEvent(new Event('daymark-health-changed')));
  await expect(page.getByText('Reconnect Apple Health to resume sleep sync.')).toBeVisible();
  await click('Reconnect Apple Health');
  await expect(button('Sync Apple Health')).toBeVisible();
  assert.doesNotMatch(raw, /wakeAt|asleepMin|private-sample/);
  await link('Patterns');
  await check('patterns');
  await link('Today');
  await page.getByRole('button', { name: /Miso’s notebook/ }).click();
  await page.getByRole('switch', { name: 'Let Miso roam' }).click();
  await expect(page.getByRole('switch', { name: 'Let Miso roam' })).toHaveAttribute('aria-checked', 'true');
  await click('Close');
  await page.reload();
  await expect(page.locator('.roamer')).toHaveCSS('position', 'fixed');
  await page.getByRole('button', { name: /Miso’s notebook/ }).click();
  await expect(page.getByRole('switch', { name: 'Let Miso roam' })).toHaveAttribute('aria-checked', 'true');
  await check('notebook');
  await page.getByRole('switch', { name: 'Let Miso roam' }).click();
  await click('Close');
  await link('Settings');
  await check('settings');
  accepted = false;
  await click('Export backup (.json)');
  await expect.poll(() => share?.name).toMatch(/\.json$/);
  assert.ok(!JSON.parse(raw).kv.settings.lastExportAt);
  const backup = Buffer.from(share.data, 'base64').toString('utf8');
  assert.doesNotMatch(backup, /asleepMin|wakeAt|private-sample|apple|health|whoop/i);
  assert.equal(JSON.parse(backup).entries.length, 1);
  assert.deepEqual(JSON.parse(backup).settings.visitingCats, ['210003']);
  accepted = true;
  await click('Export backup (.json)');
  await expect.poll(() => JSON.parse(raw).kv.settings.lastExportAt).toBeTruthy();
  await page.locator('.calibrate__intro a[href="#/privacy"]').click();
  await expect(page.locator('h1')).toHaveText('Privacy');
  await check('privacy');
  for (const route of ['terms', 'support', 'health-privacy']) {
    await page.locator('nav a[href="#/' + route + '"]').click();
    await expect(page.locator('h1')).toBeVisible();
    await check(route);
  }
  await link('Back to Demi');
  await link('Settings');
  await click('Erase personal data…');
  await click('Erase all my data');
  await expect.poll(() => connected).toBe(false);
  assert.equal(JSON.parse(raw).entries.length, 0);
  assert.doesNotMatch(raw, /visitingCats|visitSeed|misoRoam|Espresso/);
  await link('Today');
  await expect(button('Start my day')).toBeVisible();
  await context.close();
}

try {
  const documentHash = fileDigest('ios/Daymark/Web/index.html');
  assert.ok(readFileSync('ios/Daymark/Web/index.html', 'utf8').includes("connect-src 'none'"));
  for (const width of widths) await test(width);
  if (errors.length) throw new Error(errors.join('\n'));
  if (capture && widths.includes(440) && engine === 'webkit') {
    assert.equal(fileDigest('ios/Daymark/Web/index.html'), documentHash, 'Bundle changed during capture');
    const drafts = Object.fromEntries(screens.map((key) => [key, fileDigest(output + key + '.png')]));
    const thumbnails = Object.fromEntries(
      screens.map((key) => [key, fileDigest('store-kit/thumbnails/' + key + '.png')]),
    );
    writeFileSync(
      'store-kit/Captures.json',
      JSON.stringify(
        {
          source: 'Playwright WebKit with fictional data and simulated bridges',
          documentHash,
          drafts,
          thumbnails,
        },
        null,
        2,
      ) + '\n',
    );
  }
  console.log('Offline flow passed with simulated native bridges. No network requests.');
} finally {
  if (errors.length) console.error(errors.join('\n').slice(0, 2000));
  await browser.close();
}
