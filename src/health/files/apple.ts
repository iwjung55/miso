import { ImportIssue } from './issue';
import { HOUR, MINUTE, logicalDayStart, shiftLogicalDay } from '../../lib/time';
import type { Night } from '../model';

type Interval = { start: number; end: number };

// Match SleepWindow in ios/Daymark/SleepNights.swift. Overlaps count once,
// and gaps can join two sleep stages but never count as time asleep.
function summarize(intervals: Interval[], now: number): Night[] {
  const firstWake = shiftLogicalDay(now, -13, 0);
  const days = new Map<number, { wakeAt: number; duration: number }>();
  let wakeAt = 0;
  let duration = 0;
  function finish() {
    if (wakeAt < firstWake || duration < 3 * HOUR) return;
    const day = logicalDayStart(wakeAt, 0);
    if (duration > (days.get(day)?.duration ?? 0)) days.set(day, { wakeAt, duration });
  }
  for (const { start, end } of intervals.sort((a, b) => a.start - b.start)) {
    if (!duration || start - wakeAt > 90 * MINUTE) {
      finish();
      duration = end - start;
    } else if (end > wakeAt) {
      duration += end - Math.max(wakeAt, start);
    }
    wakeAt = Math.max(wakeAt, end);
  }
  finish();
  return Array.from(days.values())
    .reverse()
    .map(({ wakeAt, duration }) => ({
      source: 'apple',
      wakeAt,
      asleepMin: Math.round(duration / MINUTE),
    }));
}

// Apple's timestamps contain a space before the numeric offset. Always use
// the offset on each endpoint, including across a daylight saving transition.
function timestamp(text: string): number {
  const match =
    /^(\d{4}-\d\d-\d\d)[ T]((?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?) ?(Z|[+-]\d\d:?\d\d)$/.exec(text);
  if (!match) return NaN;
  const [, date, time, offset] = match;
  const day = new Date(date + 'T00:00:00Z');
  if (!Number.isFinite(day.getTime()) || day.toISOString().slice(0, 10) !== date) return NaN;
  return Date.parse(date + 'T' + time + offset!.replace(/([+-]\d\d)(\d\d)/, '$1:$2'));
}

const asleep = /^(?:HKCategoryValueSleepAnalysisAsleep(?:Unspecified|Core|Deep|REM)?|[1345])$/;
const tagLimit = 64 * 1024;
const incomplete = 'Choose a complete Apple Health export.xml or the original Health ZIP.';

// Scan only the opening tags we need. Never resolve the export's DTD, expand
// entities, construct a document tree or keep historical records in memory.
export function appleSleepReader(now: number) {
  const queryStart = shiftLogicalDay(now, -14, 0);
  const intervals: Interval[] = [];
  const marker = /<HealthData(?=[\s>])|<\/HealthData>|<Record(?=\s)|<!--|<!\[CDATA\[/g;
  // A greater-than sign is valid inside a quoted device or source name.
  const tag = /(?:[^"'>]|"[^"]*"|'[^']*')*>/y;
  let carry = '';
  let skipUntil = '';
  let opened = false;
  let closed = false;

  function record(tag: string) {
    if (!tag.includes('HKCategoryTypeIdentifierSleepAnalysis')) return;
    const attrs = new Map<string, string>();
    for (const match of tag.matchAll(/\s([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
      attrs.set(match[1]!, match[2] ?? match[3]!);
    }
    if (
      attrs.get('type') !== 'HKCategoryTypeIdentifierSleepAnalysis' ||
      !asleep.test(attrs.get('value') ?? '')
    )
      return;
    const start = timestamp(attrs.get('startDate') ?? '');
    const end = timestamp(attrs.get('endDate') ?? '');
    if (start >= queryStart && end > start && end <= now) {
      if (intervals.length >= 100_000)
        throw new ImportIssue('Too many recent sleep stages. Check for duplicate recordings in Health.');
      intervals.push({ start, end });
    }
  }

  return {
    write(chunk: string) {
      const text = carry + chunk;
      carry = '';
      marker.lastIndex = 0;
      while (true) {
        if (skipUntil) {
          const stop = text.indexOf(skipUntil, marker.lastIndex);
          if (stop < 0) {
            carry = text.slice(Math.max(marker.lastIndex, text.length - 2));
            return;
          }
          marker.lastIndex = stop + skipUntil.length;
          skipUntil = '';
        }
        const from = marker.lastIndex;
        const match = marker.exec(text);
        if (!match) {
          // Preserve a possible partial marker, even one split byte by byte.
          carry = text.slice(Math.max(from, text.length - 13));
          return;
        }
        if (match[0] === '<!--' || match[0] === '<![CDATA[') {
          skipUntil = match[0] === '<!--' ? '-->' : ']]>';
        } else if (match[0] === '<HealthData') {
          if (opened) throw new ImportIssue(incomplete);
          opened = true;
        } else if (match[0] === '</HealthData>') {
          if (!opened || closed) throw new ImportIssue(incomplete);
          closed = true;
        } else {
          if (!opened || closed) throw new ImportIssue(incomplete);
          tag.lastIndex = marker.lastIndex;
          const found = tag.test(text);
          if ((found ? tag.lastIndex : text.length) - match.index > tagLimit)
            throw new ImportIssue(incomplete);
          if (!found) {
            carry = text.slice(match.index);
            return;
          }
          record(text.slice(match.index, tag.lastIndex));
          marker.lastIndex = tag.lastIndex;
        }
      }
    },
    finish() {
      if (!closed || skipUntil) throw new ImportIssue(incomplete);
      return summarize(intervals, now);
    },
  };
}
