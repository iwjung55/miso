import { describe, expect, it } from 'vitest';
import type { Settings } from '../data/types';
import { dayBounds, type FreeDays } from '../freeDays';
import type { CaffeineEntry } from '../metrics/caffeine';
import { archive } from '../metrics/caffeine/derive';
import { timeToPeakMs } from '../metrics/caffeine/model';
import { compareSleep, matchNights, pairNights, sleepGroups, type BedtimePair } from './comparison';
import { chooseNights } from './model';
import { DAY, HOUR } from '../lib/time';

it('requires three nights in each group from one device and uses the median with ties at the target included', () => {
  const nights: BedtimePair[] = [400, 500, 300, 480, 480, 500, 455].map((asleepMin, i) => ({
    source: 'whoop',
    asleepMin,
    key: String(i),
    mg: i < 4 ? 30 : 30.1,
  }));
  expect(compareSleep(nights, 'whoop', 30)).toEqual({
    within: 440,
    above: 480,
    withinCount: 4,
    aboveCount: 3,
  });
  nights[6]!.source = 'apple';
  expect(compareSleep(nights, 'whoop', 30)).toBeNull();
  expect(compareSleep(nights, 'apple', 30)).toBeNull();
  expect(sleepGroups(nights, 'whoop', 30)).toEqual({ withinCount: 4, aboveCount: 2, comparison: null });
  expect(sleepGroups(nights, 'apple', 30)).toEqual({ withinCount: 0, aboveCount: 1, comparison: null });
});

it('includes a peak exactly at bedtime but rejects even a small later dose in an unsorted log', () => {
  const start = 10 * DAY;
  const bedtime = start + 19 * HOUR;
  const settings = { halfLifeHours: 7 };
  const atPeak = bedtime - timeToPeakMs(settings);
  const early = { startAt: bedtime - 8 * HOUR, value: 100 } as CaffeineEntry;
  const reading = {
    source: 'apple' as const,
    wakeAt: bedtime + 8 * HOUR,
    asleepMin: 480,
    score: 100,
    sleep: 100,
    target: 480,
  };
  function pairs(startAt: number) {
    const entries = [{ ...early, startAt, value: 1 }, early];
    const day = { key: 'night', start, bedtime, entries, total: 101 };
    return pairNights([day], entries, { night: reading }, settings);
  }
  expect(pairs(atPeak)).toHaveLength(1);
  expect(pairs(atPeak + 1)).toEqual([]);
  expect(pairs(bedtime)).toEqual([]);
});
it('excludes unlogged dates, post-bedtime drinks and incomplete nights, keeping carryover for logged dates', () => {
  const start = 10 * DAY,
    bedtime = start + 19 * HOUR;
  const entry = { startAt: bedtime - 4 * HOUR, value: 100 } as CaffeineEntry;
  const yesterday = { ...entry, startAt: entry.startAt - DAY };
  const day = { key: 'night', start, bedtime, entries: [entry], total: 100 };
  const reading = {
    wakeAt: bedtime + 9 * HOUR,
    source: 'apple' as const,
    asleepMin: 440,
    score: 92,
    sleep: 92,
    target: 480,
  };
  const settings = { halfLifeHours: 5 };
  const pair = pairNights([day], [entry, yesterday], { night: reading }, settings);
  expect(pair[0]!.mg).toBeGreaterThan(pairNights([day], [entry], { night: reading }, settings)[0]!.mg);
  expect(pairNights([{ ...day, entries: [] }], [yesterday], { night: reading }, settings)).toEqual([]);
  expect(
    pairNights(
      [{ ...day, entries: [{ ...entry, startAt: bedtime + 1 }] }],
      [entry],
      { night: reading },
      settings,
    ),
  ).toEqual([]);
  expect(pairNights([day], [entry], { night: { ...reading, wakeAt: bedtime } }, settings)).toEqual([]);
});

describe('matching Apple sleep to completed diary days', () => {
  // 00:30 bedtime, 04:00 reset, and a spring clock change in US time zones.
  const settings = {
    v: 1,
    halfLifeHours: 5,
    bedtimeMin: 30,
    dayStartMin: 240,
    dailyLimitMg: 400,
    bedtimeTargetMg: 30,
  } as const;
  const key = '2026-03-07';
  const at = (day: number, hour: number, minute = 0) => new Date(2026, 2, day, hour, minute).getTime();
  const now = at(8, 10);
  const evening = at(7, 15);
  const morning = at(8, 7);
  const confirmed = { day: key, ...dayBounds(key, settings.dayStartMin), updatedAt: now };
  const free = { [key]: confirmed };

  function match(
    starts: number[],
    wakeAt: number | undefined,
    freeDays?: FreeDays,
    schedule: Partial<Pick<Settings, 'dayStartMin' | 'bedtimeMin'>> = {},
  ) {
    const config = { ...settings, ...schedule };
    const entries = starts.map((startAt) => ({ startAt, value: 100 }) as CaffeineEntry);
    const completed = archive(entries, config, now, 2).slice(1);
    const readings = chooseNights(
      wakeAt === undefined ? [] : [{ source: 'apple', wakeAt, asleepMin: 290 }],
      now,
      { apple: 'local' },
    );
    const { nights, pairs } = matchNights(completed, entries, readings, config, freeDays);
    const night = nights[key]!;
    expect(pairs).toEqual(night.pair ? [night.pair] : []);
    return night;
  }

  it('distinguishes missing sleep from missing intake without guessing a zero', () => {
    expect(match([evening], undefined)).toEqual({ status: 'no-reading', diary: 'drinks' });
    expect(match([], undefined)).toEqual({ status: 'no-reading', diary: 'unknown' });
    expect(match([], morning)).toEqual({ status: 'no-log', diary: 'unknown' });
    expect(match([at(6, 22)], morning)).toEqual({ status: 'no-log', diary: 'unknown' });
  });

  it('requires a confirmation for the current bounds and keeps prior carryover', () => {
    const stale = { [key]: { ...confirmed, ...dayBounds(key, 300) } };
    expect(match([], morning, stale)).toEqual({ status: 'no-log', diary: 'unknown' });
    expect(match([], morning, free)).toMatchObject({ status: 'matched', diary: 'free', pair: { mg: 0 } });
    const carried = match([at(6, 22)], morning, free);
    expect(carried).toMatchObject({ status: 'matched', diary: 'free' });
    expect(carried.pair!.mg).toBeGreaterThan(0);
    expect(match([evening], morning, free).diary).toBe('drinks');
  });

  it('matches a wake before reset to the prior evening only if it follows planned bedtime', () => {
    expect(match([evening], at(8, 0, 15)).status).toBe('early-wake');
    expect(match([evening], at(8, 0, 30)).status).toBe('early-wake');
    expect(match([evening], at(8, 3))).toMatchObject({
      status: 'matched',
      diary: 'drinks',
      pair: { key, source: 'apple', asleepMin: 290 },
    });
  });

  it('skips the previous date’s bedtime when a second bedtime has arrived by wake-up', () => {
    for (const dayStartMin of [0, 30]) {
      const schedule = { dayStartMin };
      const zero = { [key]: { ...confirmed, ...dayBounds(key, dayStartMin) } };
      expect(match([evening], morning, undefined, schedule)).toEqual({
        status: 'bedtime-mismatch',
        diary: 'drinks',
      });
      expect(match([], morning, zero, schedule)).toEqual({ status: 'bedtime-mismatch', diary: 'free' });
      expect(match([], morning, undefined, schedule)).toEqual({ status: 'bedtime-mismatch', diary: 'unknown' });
      expect(match([evening], undefined, undefined, schedule).status).toBe('no-reading');
    }
    // Even one minute later, the reset keeps 00:30 on the intended night.
    expect(match([evening], morning, undefined, { dayStartMin: 31 })).toEqual(match([evening], morning));
  });

  it('uses the next local bedtime across the spring clock change, including the exact boundary', () => {
    const schedule = { dayStartMin: 0, bedtimeMin: 6 * 60 + 30 };
    const nextBedtime = at(8, 6, 30);
    expect(match([at(7, 3)], nextBedtime, undefined, schedule).status).toBe('bedtime-mismatch');
    expect(match([evening], morning, undefined, { dayStartMin: 0, bedtimeMin: 23 * 60 }).status).toBe('matched');
  });

  it('skips a missing bedtime even when the clock moves it past the reset on a confirmed day', () => {
    // On the US spring transition 02:50 becomes 03:50. A 03:00 drink
    // belongs to the next diary day and must not appear as carryover.
    const skipped = new Date(at(8, 2, 50)).getHours() !== 2;
    for (const dayStartMin of [180, 240]) {
      const zero = { [key]: { ...confirmed, ...dayBounds(key, dayStartMin) } };
      const drinks = dayStartMin === 180 ? [at(8, 3)] : [];
      const night = match(drinks, morning, zero, { dayStartMin, bedtimeMin: 170 });
      if (skipped) expect(night).toEqual({ status: 'clock-change', diary: 'free' });
      else expect(night.status).toBe(drinks.length ? 'late-dose' : 'matched');
    }
  });

  it('flags a skipped reset only if it pushes the tracking day past bedtime', () => {
    const nextMorning = at(9, 10);
    const entries = [{ startAt: at(8, 15), value: 100 } as CaffeineEntry];
    const readings = chooseNights(
      [{ source: 'apple', wakeAt: at(9, 7), asleepMin: 435 }],
      nextMorning,
      { apple: 'local' },
    );
    function status(bedtimeMin: number) {
      const config = { ...settings, dayStartMin: 150, bedtimeMin };
      const days = archive(entries, config, nextMorning, 2).slice(1);
      return matchNights(days, entries, readings, config).nights['2026-03-08']!.status;
    }
    expect(status(180)).toBe(at(8, 2, 30) > at(8, 3) ? 'clock-change' : 'bedtime-mismatch');
    expect(status(23 * 60)).toBe('matched');
  });

  it('excludes rising doses and drinks before waking, even across a diary reset', () => {
    for (const late of [at(8, 0, 29), at(8, 1), at(8, 4), at(8, 5), morning - 1]) {
      expect(match([late, evening], morning)).toEqual({ status: 'late-dose', diary: 'drinks' });
    }
    expect(match([at(8, 5)], morning, free)).toEqual({ status: 'late-dose', diary: 'free' });
  });

  it('a morning drink at or after wake neither counts as a log nor spoils a logged night', () => {
    const wake = at(8, 3);
    for (const after of [wake, at(8, 3, 30)]) {
      expect(match([after], wake)).toEqual({ status: 'no-log', diary: 'unknown' });
      expect(match([after, evening], wake)).toEqual(match([evening], wake));
    }
  });
});
