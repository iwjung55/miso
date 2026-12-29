import { it, expect } from 'vitest';
import { parseNights, chooseNights, onErase, scoreNight, restResponse, type Night } from './model';
import { careRun, lastNight } from '../rest';
const now = new Date(2026, 2, 9, 3, 24).getTime();
const apple: Night = { wakeAt: now - 90_000, source: 'apple', asleepMin: 360 };
const whoop: Night = { ...apple, source: 'whoop', recovery: 60, performance: 90 };
const prefs = { whoop: 'session', apple: 'local' };

it('pairs early local wakes with the prior evening even before the caffeine reset', () => {
  expect(lastNight(now, 0)).toBe('2026-03-08');
  const nights = chooseNights([apple, whoop], now, prefs);
  expect(Object.keys(nights)).toEqual(['2026-03-08']);
  expect(nights['2026-03-08']).toMatchObject({ score: 72, source: 'whoop' });
  expect(careRun(nights, now, 0)).toEqual({ streak: 1, done: true, paused: false });
});
it('keeps the longest main sleep and honors preference independent of the arrival order', () => {
  const longer = { ...apple, asleepMin: 520 };
  for (const nights of [
    [whoop, longer, apple],
    [apple, longer, whoop],
  ]) {
    expect(chooseNights(nights, now, { ...prefs, prefer: 'apple' })['2026-03-08']).toMatchObject({
      asleepMin: 520,
      score: 100,
      source: 'apple',
    });
    expect(chooseNights(nights, now, {})).toEqual({});
  }
});
it('uses only the fields needed and drops stale, future and corrupt records', () => {
  expect(
    parseNights(
      'apple',
      [
        whoop,
        null,
        { ...apple, wakeAt: now + 1 },
        { ...apple, asleepMin: -1 },
        { ...apple, wakeAt: now - 14 * 86400000 },
      ],
      now,
    ),
  ).toEqual([apple]);
  const night = parseNights('whoop', [{ ...whoop, recovery: 106, id: 'secret', needMin: -600 }], now)[0]!;
  expect(night).not.toHaveProperty('id');
  expect(scoreNight(night, 420).score).toBe(90);
});
it('distinguishes a real zero from missing metrics and reacts to a short night', () => {
  expect(scoreNight({ ...whoop, recovery: 0 }, 480).score).toBe(36);
  expect(scoreNight(apple, 480).score).toBe(75);
  expect(scoreNight({ ...apple, source: 'whoop', needMin: 600 }, 480).score).toBe(60);
  expect(restResponse(scoreNight({ ...whoop, performance: 64, recovery: 100 }, 480))).toBe('Napping');
  expect(restResponse(scoreNight({ ...apple, asleepMin: 480 }, 480))).toBe('Playful');
});
it('remembers only pending unlinks after erase, including a repeated offline erase', () => {
  const clean = onErase({ ...prefs, target: 460 });
  expect(clean).toEqual({ unlink: prefs });
  expect(onErase(clean)).toEqual(clean);
});
