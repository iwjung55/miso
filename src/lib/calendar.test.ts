import { describe, expect, it } from 'vitest';
import { calendarFile } from './calendar';
import { resolveGoalTime } from './goalTime';
import { dayStartForKey, HOUR } from './time';

const date = dayStartForKey('2026-12-31', 240);
const hours = (start: number, end: number) => resolveGoalTime(date, 240, 1380, { start, end });
describe('goal hours', () => {
  it('places a late end on the following calendar date', () => {
    const { block } = hours(1320, 75);
    expect(block?.start).toBe(new Date(2026, 11, 31, 22, 0).getTime());
    expect(block?.end).toBe(new Date(2027, 0, 1, 1, 15).getTime());
  });
  it('allows a complete after-midnight block when bedtime is also after midnight', () => {
    const { block } = resolveGoalTime(date, 240, 145, { start: 30, end: 120 });
    expect(block?.start).toBe(new Date(2027, 0, 1, 0, 30).getTime());
    expect(block?.end).toBe(new Date(2027, 0, 1, 2, 0).getTime());
  });
  it('rejects reversed, empty or out-of-day plans and starts after bedtime', () => {
    for (const [a, b] of [
      [600, 500],
      [600, 600],
      [1200, 240],
      [1390, 150],
      [15, 30],
    ] as const) {
      expect(hours(a, b).problem).toBeTruthy();
    }
    expect(hours(240, 720).block).toBeTruthy();
  });
  it('handles a missing hour and preserves real elapsed time on offset changes', () => {
    for (const key of ['2026-03-07', '2026-10-31', '2026-03-28', '2026-10-24', '2026-10-03']) {
      const day = dayStartForKey(key, 240);
      const end = new Date(day);
      end.setDate(end.getDate() + 1);
      end.setHours(2, 15);
      const result = resolveGoalTime(day, 240, 1380, { start: 1320, end: 135 });
      if (end.getHours() !== 2 || end.getMinutes() !== 15) {
        expect(result.problem).toMatch(/clocks/);
      } else {
        expect(result.block!.end - result.block!.start).toBe(
          (4.25 + (end.getTimezoneOffset() - new Date(day).getTimezoneOffset()) / 60) * HOUR,
        );
      }
    }
  });
});

describe('calendar files', () => {
  const block = { start: Date.parse('2026-12-31T22:30:00-08:00'), end: Date.parse('2027-01-01T01:30:00-08:00') };
  it('creates one private event at absolute UTC instants without attendees or alarms', () => {
    const text = calendarFile(block, 'Focus time');
    expect(text.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n')).toBe(true);
    expect(text.endsWith('END:VEVENT\r\nEND:VCALENDAR\r\n')).toBe(true);
    expect(text).toContain('DTSTART:20270101T063000Z\r\nDTEND:20270101T093000Z');
    expect(text).toContain('CLASS:PRIVATE\r\nSUMMARY:Focus time');
    expect(text).not.toMatch(/ATTENDEE|ORGANIZER|DESCRIPTION|VALARM|LOCATION|URL:/);
    expect(text).toMatch(/UID:[\da-f-]{36}\r\n/);
  });
  it('escapes literal text and cannot add extra event properties via a title', () => {
    const text = calendarFile(block, 'Write, read; tea\\notes\r\nATTENDEE:ignored');
    expect(text).toContain('SUMMARY:Write\\, read\\; tea\\\\notes  ATTENDEE:ignored\r\n');
    expect(text).not.toContain('\r\nATTENDEE:');
  });
  it('folds by UTF-8 byte length and never splits Unicode characters', () => {
    const title = '카페 ☕️ 📙 '.repeat(8);
    const text = calendarFile(block, title);
    expect(text).toContain('\r\n ');
    for (const line of text.split('\r\n')) {
      expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    }
    expect(text.replaceAll('\r\n ', '')).toContain('SUMMARY:' + title.trim() + '\r\n');
  });
});
