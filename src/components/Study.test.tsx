import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import type { Settings } from '../data/types';
import { scoreNight } from '../health/model';
import { HOUR, MINUTE } from '../lib/time';
import type { CaffeineEntry } from '../metrics/caffeine';
import { archive } from '../metrics/caffeine/derive';
import { SleepComparison } from './SleepComparison';
import { Trends } from './Study';

const settings: Settings = {
  v: 1,
  halfLifeHours: 5,
  bedtimeMin: 23 * 60,
  dayStartMin: 240,
  bedtimeTargetMg: 30,
  dailyLimitMg: 400,
};
const now = new Date(2026, 11, 20, 10).getTime();
const serving = (day: number, beforeBed: number): CaffeineEntry => {
  const startAt = new Date(2026, 11, day, 23).getTime() - beforeBed;
  return {
    id: String(day),
    metric: 'caffeine',
    startAt,
    createdAt: startAt,
    updatedAt: startAt,
    tz: 'UTC',
    value: 59,
    data: { v: 1, label: 'Espresso' },
  };
};

it('keeps late drinks on the graph and groups only eligible nights using unrounded amounts', () => {
  // The first drink leaves about 30.36 mg, which displays as 30 mg.
  const entries = [serving(9, 5 * HOUR), serving(14, MINUTE), serving(19, -MINUTE)];
  const completed = archive(entries, settings, now).slice(1);
  const known = completed.filter((d) => d.entries.length);
  const rest = Object.fromEntries(
    known.map(({ key }) => [key, { day: key, rating: 'rested' as const, updatedAt: now }]),
  );
  const html = renderToStaticMarkup(
    <Trends completed={completed} known={known} rest={rest} entries={entries} settings={settings} />,
  );
  expect(html).toContain('3 of 14 days');
  expect(html).toContain(' · 30 mg"');
  expect(html).toContain(' · 0 mg"');
  expect(html).toContain('Up to 30 mg · 0 of 3 paired nights needed');
  expect(html).toContain('Above 30 mg · 1 of 3 paired nights needed');
  expect(html).toContain('still rising at bedtime');
});

it('explains a skipped device night even if it was the only one logged', () => {
  const entries = [serving(19, MINUTE)];
  const days = archive(entries, settings, now).slice(1);
  const selected = days[0]!.key;
  const reading = scoreNight({ source: 'apple', wakeAt: now, asleepMin: 420 }, 480);
  const html = renderToStaticMarkup(
    <SleepComparison
      days={days}
      entries={entries}
      selected={selected}
      readings={{ [selected]: reading }}
      settings={settings}
    />,
  );
  expect(html).toContain('expected to peak after bedtime');
  expect(html).not.toContain('at your planned');
});
