import { describe, expect, it, vi } from 'vitest';
import {
  formatTime,
  formatDate,
  refreshLocalClock,
  formatClockMin,
  dayStartForKey,
  bedtimeFor,
  hhmmToMin,
  logicalDayKey,
  logicalDayStart,
  minToHHMM,
} from './time';

const at = (y: number, mo: number, d: number, h: number, mi = 0) => new Date(y, mo - 1, d, h, mi).getTime();
const DAY_START = 4 * 60;

it('refreshes local labels after travel without shifting recurring wall times', () => {
  const instant = Date.parse('2026-12-21T06:45:00Z');
  try {
    refreshLocalClock('America/Los_Angeles');
    const before = formatDate(instant);
    expect(formatTime(instant)).toBe(formatClockMin(22 * 60 + 45));
    refreshLocalClock('Asia/Tokyo');
    expect(formatDate(instant)).not.toBe(before);
    expect(formatTime(instant)).toBe(formatClockMin(15 * 60 + 45));
  } finally {
    refreshLocalClock();
  }
});

describe('logical days', () => {
  it('counts a 1 am espresso toward the previous evening', () => {
    expect(logicalDayKey(at(2026, 10, 3, 1), DAY_START)).toBe('2026-10-02');
    expect(logicalDayKey(at(2026, 10, 3, 4), DAY_START)).toBe('2026-10-03');
  });

  it('starts the day at the configured time', () => {
    expect(logicalDayStart(at(2026, 10, 2, 15), DAY_START)).toBe(at(2026, 10, 2, 4));
    expect(logicalDayStart(at(2026, 10, 3, 2), DAY_START)).toBe(at(2026, 10, 2, 4));
  });
});

describe('bedtimeFor', () => {
  it('uses the same evening for a pre-midnight bedtime', () => {
    expect(bedtimeFor(at(2026, 10, 2, 9), 23 * 60, DAY_START)).toBe(at(2026, 10, 2, 23));
  });

  it('rolls an after-midnight bedtime onto the next date', () => {
    expect(bedtimeFor(at(2026, 10, 2, 9), 30, DAY_START)).toBe(at(2026, 10, 3, 0, 30));
  });

  it('keeps the same bedtime when checked after midnight but before day start', () => {
    expect(bedtimeFor(at(2026, 10, 3, 0, 10), 30, DAY_START)).toBe(at(2026, 10, 3, 0, 30));
  });
});

describe('HH:MM conversion', () => {
  it('round-trips', () => {
    expect(minToHHMM(23 * 60 + 5)).toBe('23:05');
    expect(hhmmToMin('23:05')).toBe(23 * 60 + 5);
    expect(hhmmToMin('25:00')).toBeNull();
    expect(hhmmToMin('nope')).toBeNull();
  });
});

it('never returns a future boundary inside a spring-forward gap', () => {
  const t = at(2026, 3, 8, 3, 15);
  expect(logicalDayStart(t, 150)).toBeLessThanOrEqual(t);
});

it('preserves a chosen date across a reset change and seasonal clock changes', () => {
  for (const key of ['2026-12-31', '2026-03-08', '2026-11-01']) {
    for (const minute of [0, 90, 150, 240, 360, 1439]) {
      expect(logicalDayKey(dayStartForKey(key, minute), minute)).toBe(key);
    }
  }
});

it('formats a recurring clock time independently of the date when DST skips that hour', () => {
  vi.useFakeTimers();
  try {
    vi.setSystemTime(at(2026, 3, 8, 14));
    expect(formatClockMin(150)).toBe(formatTime(at(2026, 3, 7, 2, 30)));
  } finally {
    vi.useRealTimers();
  }
});
