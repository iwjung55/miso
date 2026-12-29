import type { GoalTime } from './goalTime';

const stamp = (time: number) =>
  new Date(time)
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}Z$/, 'Z');

// RFC 5545 TEXT. A pasted title cannot insert properties or extra events.
function summary(title: string) {
  const text = title
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .trim()
    .replace(/[\\,;]/g, (character) => '\\' + character);
  const encoder = new TextEncoder();
  let line = 'SUMMARY:';
  let bytes = line.length;
  for (const char of text) {
    const count = encoder.encode(char).length;
    if (bytes + count > 75) {
      line += '\r\n ';
      bytes = 1;
    }
    line += char;
    bytes += count;
  }
  return line;
}

/** A single local file. Deliberately accepts only times and a reviewed title.
 * UTC instants keep overnight plans and changes of offset unambiguous. */
export function calendarFile({ start, end }: GoalTime, title: string) {
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Demi//Focus time//EN',
    'BEGIN:VEVENT',
    'UID:' + crypto.randomUUID(),
    'DTSTAMP:' + stamp(Date.now()),
    'DTSTART:' + stamp(start),
    'DTEND:' + stamp(end),
    'CLASS:PRIVATE',
    summary(title),
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n');
}
