import { describe, expect, it } from 'vitest';
import type { Settings } from '../data/types';
import type { CaffeineEntry } from '../metrics/caffeine';
import { deriveDay } from '../metrics/caffeine/derive';
import { activeAt, timeToPeakMs } from '../metrics/caffeine/model';
import { dayWindows, inHours } from './focus';
import { advise, checkLimits, MIN_GAP_MS, type Option, profileFor, sleepImpact, tagFor } from './engine';

const settings: Settings = {
  v: 1,
  halfLifeHours: 5,
  bedtimeMin: 23 * 60,
  dayStartMin: 4 * 60,
  dailyLimitMg: 400,
  bedtimeTargetMg: 30,
};
const at = (h: number, m = 0, dayOffset = 0) => new Date(2026, 9, 5 + dayOffset, h, m).getTime();
let n = 0;
const drink = (t: number, mg: number, label = 'Drip coffee'): CaffeineEntry => ({
  id: `e${n++}`,
  metric: 'caffeine',
  startAt: t,
  tz: 'UTC',
  value: mg,
  data: { v: 1, label },
  createdAt: t,
  updatedAt: t,
});
const OPTIONS: Option[] = [
  { label: 'drip coffee', mg: 95 },
  { label: 'half a drip coffee', mg: 48 },
  { label: 'black tea', mg: 47 },
  { label: 'green tea', mg: 28 },
  { label: 'cold brew', mg: 205 },
];
const run = (entries: CaffeineEntry[], now: number, s: Settings = settings) => {
  const day = deriveDay(entries, s, now);
  return { day, advice: advise(entries, s, day, OPTIONS, true) };
};

describe('profile', () => {
  it('scales the range with body weight and assumes 70 kg until told', () => {
    const { advice } = run([], at(9));
    expect(advice.profile.weightKnown).toBe(false);
    expect(advice.profile.floorMg).toBe(70);
    expect(advice.profile.ceilingMg).toBe(210);
    const heavy = run([], at(9), { ...settings, bodyWeightKg: 90 }).advice.profile;
    expect(heavy.ceilingMg).toBe(270);
    expect(heavy.maxDoseMg).toBe(200); // never above 200 mg per dose
  });

  it('changes intake comparisons without inferring clearance from weight', () => {
    const log = [drink(at(8), 95)];
    const a = run(log, at(10), { ...settings, bodyWeightKg: 50 });
    const b = run(log, at(10), { ...settings, bodyWeightKg: 110 });
    expect(a.day.activeNow).toBeGreaterThan(0);
    expect(a.day.activeNow).toBe(b.day.activeNow);
    expect(a.day.activeAtBedtime).toBe(b.day.activeAtBedtime);
    expect(a.day.activeAtBedtimeBand).toEqual(b.day.activeAtBedtimeBand);
    expect(a.advice.profile.maxDailyMg).toBeLessThan(b.advice.profile.maxDailyMg);
    expect(a.advice.profile.maxDoseMg).toBeLessThan(b.advice.profile.maxDoseMg);
  });

  it('learns when your day starts from your first drinks', () => {
    const history = [1, 2, 3, 4].map((d) => drink(at(7, 30, -d), 95));
    const day = deriveDay(history, settings, at(8));
    const p = profileFor(history, settings, day);
    expect(p.startLearned).toBe(true);
    expect(new Date(p.focusStart).getHours()).toBe(7);
    expect(new Date(p.focusStart).getMinutes()).toBe(30);
  });
});

describe('advise', () => {
  it('keeps timing scenarios out of default forecasts, even if options are supplied', () => {
    for (const hour of [6, 9, 12, 16, 21]) {
      const day = deriveDay([], settings, at(hour));
      const advice = advise([], settings, day, OPTIONS);
      expect(advice.firstDrink).toBeNull();
      expect(['have-now', 'top-up']).not.toContain(advice.verdict.kind);
      expect(advise([], settings, day)).toEqual(advice);
    }
  });

  it('respects a zero daily setting throughout the day even after opt-in', () => {
    const disabled = { ...settings, dailyLimitMg: 0 };
    for (const hour of [6, 9, 11, 17, 23]) {
      const { advice } = run([], at(hour), disabled);
      expect(advice.firstDrink).toBeNull();
      expect(['have-now', 'top-up']).not.toContain(advice.verdict.kind);
    }
    expect(run([drink(at(8), 95)], at(9), disabled).day.todayTotal).toBe(95);
  });

  it('models a first drink only on request', () => {
    const { advice } = run([], at(9));
    expect(advice.verdict.kind).toBe('have-now');
  });

  it('keeps logged amounts separate from tolerance and serving limits', () => {
    const history = Array.from({ length: 7 }, (_, i) => drink(at(8, 0, -1 - i), 400));
    const loaded = run(history, at(9)).advice.profile;
    const empty = run([], at(9)).advice.profile;
    expect(loaded.tolerance).toBe(400);
    expect(loaded.floorMg).toEqual(empty.floorMg);
    expect(loaded.ceilingMg).toEqual(empty.ceilingMg);
    expect(loaded.maxDailyMg).toEqual(empty.maxDailyMg);
    expect(loaded.maxDoseMg).toEqual(empty.maxDoseMg);
  });

  it('does not increase a small usual serving to cross a hypothetical threshold', () => {
    const history = [drink(at(9, 0, -1), 28, 'Tea')];
    const { day, advice } = run(history, at(9));
    expect(day.referenceDose.mg).toBe(28);
    expect(advice.verdict.kind).toBe('wait');
  });

  it('prefers a smaller eligible serving even when the larger one adds more time', () => {
    const options = [
      { label: 'Coffee', mg: 95 },
      { label: 'Small coffee', mg: 85 },
    ];
    const day = deriveDay([], settings, at(9));
    const advice = advise([], settings, day, options, true);
    expect(advice.verdict).toMatchObject({ kind: 'have-now', option: { mg: 85 } });
  });

  it('does not stack a drink right after a big one', () => {
    const { advice } = run([drink(at(10), 205, 'Cold brew')], at(10, 20), { ...settings, bedtimeTargetMg: 60 });
    expect(advice.verdict).toEqual({ kind: 'wait', reason: 'rising' });
  });

  it('is quiet in the evening after focus hours', () => {
    expect(run([], at(20)).advice.verdict.kind).toBe('outside');
  });

  it('says done for today when any more would hurt sleep', () => {
    const { advice } = run([drink(at(14), 200, 'Energy drink')], at(16, 30));
    expect(['done', 'set', 'skip-high']).toContain(advice.verdict.kind);
    expect(advice.verdict.kind).not.toBe('have-now');
  });

  it('finds when modeled caffeine drops below the range', () => {
    const { advice } = run([drink(at(9), 150)], at(10));
    expect(advice.dipAt).not.toBeNull();
    expect(advice.dipAt!).toBeGreaterThan(at(10));
  });

  it('never breaks a hard limit across many random days', () => {
    let seed = 7;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    let recommended = 0;
    for (let trial = 0; trial < 1000; trial++) {
      const entries: CaffeineEntry[] = [];
      const count = Math.floor(rand() * 5);
      for (let i = 0; i < count; i++)
        entries.push(
          drink(at(6 + Math.floor(rand() * 10), Math.floor(rand() * 60)), 20 + Math.floor(rand() * 200)),
        );
      entries.sort((a, b) => a.startAt - b.startAt);
      const now = at(7 + Math.floor(rand() * 12), Math.floor(rand() * 60));
      const s = { ...settings, bodyWeightKg: 45 + Math.floor(rand() * 60) };
      const past = entries.filter((e) => e.startAt <= now);
      const { day, advice } = run(past, now, s);
      const v = advice.verdict;
      if (v.kind !== 'have-now' && v.kind !== 'top-up') continue;
      recommended++;
      const when = v.kind === 'top-up' ? v.at : now;
      const p = advice.profile;
      expect(v.option.mg).toBeLessThanOrEqual(p.maxDoseMg);
      expect(v.option.mg).toBeLessThanOrEqual(day.referenceDose.mg);
      expect(day.todayTotal + v.option.mg).toBeLessThanOrEqual(p.maxDailyMg);
      expect(activeAt([...day.doses, { at: when, mg: v.option.mg }], day.bedtime, day.params)).toBeLessThanOrEqual(
        s.bedtimeTargetMg + 1e-9,
      );
      const last = Math.max(-Infinity, ...day.doses.map((d) => d.at));
      expect(when).toBeGreaterThanOrEqual(last + MIN_GAP_MS);
      expect(checkLimits(v.option.mg, when, day, p, s)).toBeNull();
      expect(when + timeToPeakMs(day.params)).toBeLessThanOrEqual(day.bedtime);
      const doses = [...day.doses, { at: when, mg: v.option.mg }];
      const after = dayWindows({ ...day, doses }, p, s);
      const end = Math.min(day.bedtime, p.focusEnd);
      expect(inHours(after, now, end) - inHours(advice.windows, now, end)).toBeGreaterThanOrEqual(15 * 60_000);
      for (let t = when; t < when + 2 * 3_600_000; t += 60_000) {
        expect(activeAt(doses, t, day.params)).toBeLessThanOrEqual(p.ceilingMg);
      }
    }
    // The property only means something if plenty of random days produced a recommendation.
    expect(recommended).toBeGreaterThan(80);
  });
});

describe('tags and sleep impact', () => {
  it('warns about sleep for a big drink late in the day', () => {
    const { day, advice } = run([], at(17));
    expect(tagFor(205, advice, day, settings)).toMatchObject({ tone: 'warn' });
  });

  it('shows neutral bedtime estimates even for a simulated serving', () => {
    const { day, advice } = run([], at(9));
    if (advice.verdict.kind !== 'have-now') throw new Error('expected have-now');
    expect(tagFor(advice.verdict.option.mg, advice, day, settings)).toMatchObject({
      tone: 'neutral',
      text: expect.stringContaining('bedtime'),
    });
    expect(tagFor(advice.verdict.option.mg - 1, advice, day, settings).tone).toBe('neutral');
  });

  it('compares modeled caffeine to an adjustable bedtime target', () => {
    expect(sleepImpact(deriveDay([], settings, at(9)), settings)).toBe('low');
    expect(sleepImpact(deriveDay([drink(at(18), 200)], settings, at(18, 30)), settings)).toBe('high');
  });
});

describe('honest recommendations', () => {
  it('stays below both absolute and weight-based references even for high or fractional settings', () => {
    const { profile } = run([], at(9), { ...settings, bodyWeightKg: 120, dailyLimitMg: 600 }).advice;
    expect(profile.maxDailyMg).toBe(400);
    expect(profile.maxDoseMg).toBe(200);
    const smaller = run([], at(9), { ...settings, bodyWeightKg: 54.6 }).advice.profile;
    expect(smaller.maxDoseMg).toBeLessThanOrEqual(54.6 * 3);
    expect(smaller.maxDailyMg).toBeLessThanOrEqual((54.6 * 400) / 70);
    expect(run([], at(9)).advice.profile.maxDailyMg).toBe(400);
    expect(run([], at(9), { ...settings, dailyLimitMg: 125 }).advice.profile.maxDailyMg).toBe(125);
  });

  it('catches a combined peak between quarter-hour samples', () => {
    const s = { ...settings, bodyWeightKg: 50 };
    const { day, advice } = run([drink(at(8), 49)], at(8, 45), s);
    const doses = [...day.doses, { at: day.now, mg: 121 }];
    const p = advice.profile;
    expect(activeAt(doses, at(9, 30), day.params)).toBeLessThan(p.ceilingMg);
    expect(activeAt(doses, at(9, 26), day.params)).toBeGreaterThan(p.ceilingMg);
    expect(checkLimits(121, day.now, day, p, s)).toBe('jitters');
  });

  it('keeps late drinks from appearing to fit when they have not peaked yet', () => {
    for (const t of [at(22, 59), at(23), at(23, 20)]) {
      const { day, advice } = run([], t);
      expect(checkLimits(10, t, day, advice.profile, settings)).toBe('sleep');
      expect(tagFor(10, advice, day, settings).tone).toBe('warn');
    }
    const extended = { ...settings, focusEndMin: 23 * 60, bedtimeTargetMg: 100 };
    const { day, advice } = run([], at(22, 25), extended);
    expect(checkLimits(10, at(22, 25), day, advice.profile, extended)).toBe('sleep');
    expect(advice.verdict).toEqual({ kind: 'done', reason: 'sleep' });
  });

  it('does not report a window, dip or set verdict for a small drink alone', () => {
    const tea: Option[] = [{ label: 'tea', mg: 25 }];
    const day = deriveDay([], settings, at(10));
    const advice = advise([], settings, day, tea, true);
    expect(advice.windows).toEqual([]);
    expect(advice.dipAt).toBeNull();
    expect(advice.verdict).toMatchObject({ kind: 'wait', reason: 'low' });
    expect(run([], at(17, 55)).advice.verdict).toEqual({ kind: 'wait', reason: 'late' });
    expect(run([drink(at(10), 25)], at(10), { ...settings, focusEndMin: 10 * 60 + 50 }).advice.verdict).toEqual({
      kind: 'wait',
      reason: 'rising',
    });
  });

  it('does not report the projected end of an already finished window as a future dip', () => {
    const entries = [drink(at(9, 1), 95)];
    const until = run(entries, at(9, 45)).advice.dipAt!;
    const { day, advice } = run(entries, until - 1);
    expect(day.activeNow).toBeLessThan(advice.profile.floorMg);
    expect(advice.dipAt).toBeNull();
  });

  it('does not call an above-range exit a dip', () => {
    const entries = [drink(at(9), 100), drink(at(10), 250)];
    const { advice } = run(entries, at(10, 3), { ...settings, focusEndMin: 12 * 60, bedtimeTargetMg: 100 });
    expect(advice.windows[0]!.end).toBeLessThan(at(11));
    expect(advice.dipAt).toBeNull();
    expect(advice.verdict.kind).toBe('skip-high');
  });

  it('supports a late shift across midnight and catches reversed or impossible hours', () => {
    const night = { ...settings, focusStartMin: 20 * 60, focusEndMin: 2 * 60, bedtimeMin: 3 * 60 };
    const { advice } = run([], at(0, 30), night);
    expect(advice.profile.focusStart).toBe(at(20, 0, -1));
    expect(advice.profile.focusEnd).toBe(at(2));
    expect(advice.verdict.kind).not.toBe('outside');
    for (const s of [
      { ...settings, focusEndMin: 8 * 60 },
      { ...settings, bedtimeMin: 8 * 60 },
    ]) {
      expect(run([], at(7), s).advice.verdict).toEqual({ kind: 'wait', reason: 'schedule' });
    }
  });

  it('avoids inventing a new schedule from first drinks after all focus hours', () => {
    const history = [1, 2, 3].map((d) => drink(at(22, 0, -d), 90));
    const { profile } = run(history, at(8)).advice;
    expect(profile.startLearned).toBe(false);
    expect(profile.focusStart).toBe(at(9));
  });
});
