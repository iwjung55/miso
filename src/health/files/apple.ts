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
const depthLimit = 64;
const incomplete = 'Choose a complete Apple Health export.xml or the original Health ZIP.';

// Check the document structure as it streams. Keep only the open tag names,
// never a tree, and skip the DTD without resolving or expanding entities.
export function appleSleepReader(now: number) {
  const queryStart = shiftLogicalDay(now, -14, 0);
  const intervals: Interval[] = [];
  const stack: string[] = [];
  // A greater-than sign is valid inside a quoted device or source name.
  const opening = /<([\w:.-]+)(?:\s+[\w:.-]+\s*=\s*(?:"[^"<]*"|'[^'<]*'))*\s*(\/?)>/y;
  const closing = /<\/([\w:.-]+)\s*>/y;
  const doctype = /<!DOCTYPE\s+HealthData\s*(?:\[[\s\S]*?\]\s*)?>/y;
  let carry = '';
  let skipUntil = '';
  let declared = false;
  let closed = false;

  function record(tag: string) {
    if (!tag.includes('HKCategoryTypeIdentifierSleepAnalysis')) return;
    const attrs = new Map<string, string>();
    for (const match of tag.matchAll(/\s([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
      if (attrs.has(match[1]!)) throw new ImportIssue(incomplete);
      attrs.set(match[1]!, match[2] ?? match[3]!);
    }
    if (
      attrs.get('type') !== 'HKCategoryTypeIdentifierSleepAnalysis' ||
      !asleep.test(attrs.get('value') ?? '')
    )
      return;
    const start = timestamp(attrs.get('startDate') ?? '');
    const end = timestamp(attrs.get('endDate') ?? '');
    if (!Number.isFinite(start) || !Number.isFinite(end)) throw new ImportIssue(incomplete);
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
      let cursor = 0;
      while (cursor < text.length) {
        if (skipUntil) {
          const stop = text.indexOf(skipUntil, cursor);
          if (stop < 0) {
            carry = text.slice(Math.max(cursor, text.length - skipUntil.length + 1));
            return;
          }
          cursor = stop + skipUntil.length;
          skipUntil = '';
          continue;
        }
        const at = text.indexOf('<', cursor);
        if (!stack.length && /\S/.test(text.slice(cursor, at < 0 ? undefined : at)))
          throw new ImportIssue(incomplete);
        if (at < 0) return;
        if (text.startsWith('<!--', at)) {
          skipUntil = '-->';
          cursor = at + 4;
        } else if (text.startsWith('<![CDATA[', at)) {
          if (!stack.length) throw new ImportIssue(incomplete);
          skipUntil = ']]>';
          cursor = at + 9;
        } else if (text.startsWith('<?', at)) {
          skipUntil = '?>';
          cursor = at + 2;
        } else {
          const kind = text[at + 1];
          const tag = kind === '/' ? closing : kind === '!' ? doctype : opening;
          tag.lastIndex = at;
          const match = tag.exec(text);
          if ((match ? tag.lastIndex : text.length) - at > tagLimit) throw new ImportIssue(incomplete);
          if (!match) {
            // The opening, closing or declaration tag may span two chunks.
            carry = text.slice(at);
            return;
          }
          cursor = tag.lastIndex;
          if (closed) throw new ImportIssue(incomplete);
          if (tag === doctype) {
            if (declared || stack.length) throw new ImportIssue(incomplete);
            declared = true;
          } else if (tag === closing) {
            if (stack.pop() !== match[1]) throw new ImportIssue(incomplete);
            closed = !stack.length;
          } else {
            const name = match[1]!;
            const root = stack.length === 0;
            if (root !== (name === 'HealthData') || stack.length >= depthLimit) throw new ImportIssue(incomplete);
            if (name === 'Record') record(match[0]);
            if (!match[2]) stack.push(name);
            else closed = root;
          }
        }
      }
    },
    finish() {
      if (!closed || skipUntil || carry) throw new ImportIssue(incomplete);
      return summarize(intervals, now);
    },
  };
}
