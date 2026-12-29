import { BlobWriter, TextReader, ZipWriter } from '@zip.js/zip.js/lib/zip-core-native.js';
import { expect, it } from 'vitest';
import { HOUR, MINUTE, shiftLogicalDay } from '../../lib/time';
import { appleSleepReader } from './apple';
import { readAppleFile } from './read';

const now = new Date(2026, 2, 16, 21).getTime();
const wakeAt = new Date(2026, 2, 16, 7).getTime();
const stamp = (t: number) => new Date(t).toISOString().slice(0, 19).replace('T', ' ') + ' +0000';
function stage(from: number, to: number, kind = 'Asleep') {
  return `<Record type="HKCategoryTypeIdentifierSleepAnalysis" sourceName="Phone > Watch 💤"
    endDate="${stamp(wakeAt + to * MINUTE)}" startDate="${stamp(wakeAt + from * MINUTE)}"
    value="HKCategoryValueSleepAnalysis${kind}"/>`;
}
function xml(content: string) {
  return `<?xml version="1.0" encoding="UTF-8"?>
    <!DOCTYPE HealthData [<!ELEMENT HealthData (Record*)>]>
    <HealthData locale="en_US">${content}</HealthData>`;
}
const expected = [{ source: 'apple', asleepMin: 420, wakeAt }];
const read = (file: File) => readAppleFile(file, now, () => {});

it('handles arbitrary tag boundaries, overlap, duplicates, awake time and comment/CDATA text', () => {
  const text = xml(
    [
      stage(-210, 0, 'AsleepREM'),
      stage(-270, -20, 'AsleepCore'),
      stage(-270, -20, 'AsleepCore'),
      stage(-450, -300, 'AsleepDeep'),
      stage(-110, -100, 'AsleepUnspecified'),
      stage(-490, 30, 'InBed'),
      stage(-300, -270, 'Awake'),
      '<!--' + stage(-500, 30) + '-->',
      '<![CDATA[' + stage(-500, 30) + ']]>',
      stage(180, 400), // shorter sleep on the same day
      stage(450, 900), // future
    ].join('\n'),
  );
  for (const length of [1, 7, 12, 31, 499, text.length]) {
    const reader = appleSleepReader(now);
    for (let i = 0; i < text.length; i += length) reader.write(text.slice(i, i + length));
    expect(reader.finish()).toEqual(expected);
  }
});

it('uses the explicit offsets across spring-forward', async () => {
  const record = `<Record value='HKCategoryValueSleepAnalysisAsleepUnspecified'
    startDate='2026-03-07 23:00:00 -0800' endDate='2026-03-08 07:00:00 -0700'
    type='HKCategoryTypeIdentifierSleepAnalysis'></Record>`;
  expect(await read(new File([xml(record)], 'export.xml'))).toEqual([
    { source: 'apple', asleepMin: 420, wakeAt: Date.parse('2026-03-08T14:00:00Z') },
  ]);
});

it('joins gaps up to 90 minutes, excludes shorter sleeps, and admits the evening before the first wake day', async () => {
  const first = shiftLogicalDay(now, -13, 0);
  const relative = (first - wakeAt) / MINUTE;
  const file = new File(
    [
      xml(
        [
          stage(-510, -330),
          stage(-240, 0),
          stage(91, 270),
          stage(relative - 180, relative + 210),
          stage(relative - 900, relative - 450),
        ].join(''),
      ),
    ],
    'export.xml',
  );
  expect(await read(file)).toEqual([
    ...expected,
    { source: 'apple', wakeAt: first + 210 * MINUTE, asleepMin: 390 },
  ]);
});

it('streams raw UTF-8 across the slice boundary and reports monotone progress', async () => {
  const bytes = 1024 ** 2;
  const header = '<HealthData><!--';
  const file = new File(
    [header, ' '.repeat(bytes - 1 - header.length), '🌿-->', stage(-420, 0), '</HealthData>'],
    'export.xml',
  );
  const progress: number[] = [];
  expect(await readAppleFile(file, now, (p) => progress.push(p))).toEqual(expected);
  expect(progress).toEqual([...new Set(progress)].sort((a, b) => a - b));
  expect(progress.at(-1)).toBe(99);
});

async function zip(names: string[], level = 6, contents = xml(stage(-420, 0))) {
  const writer = new ZipWriter(new BlobWriter(), { useWebWorkers: false });
  for (const name of names) await writer.add(name, new TextReader(contents), { level });
  return new File([await writer.close()], 'Health.ZIP');
}
it.each([0, 6])('accepts a nested Health ZIP entry, compression level %i', async (level) => {
  expect(
    await read(await zip(['apple_health_export/export_cda.xml', 'apple_health_export/export.xml'], level)),
  ).toEqual(expected);
});

it('rejects missing, ambiguous and damaged ZIPs without accepting partial results', async () => {
  await expect(read(await zip(['export_cda.xml']))).rejects.toThrow('No export.xml');
  await expect(read(await zip(['export.xml', 'older/export.xml']))).rejects.toThrow('In Files');
  const file = await zip(['export.xml'], 0);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const marker = new TextDecoder().decode(bytes).indexOf('Phone');
  expect(marker).toBeGreaterThan(0);
  bytes[marker] = 65;
  await expect(read(new File([bytes], 'export.zip'))).rejects.toThrow('ZIP');
});

it('rejects structurally damaged XML even when its ZIP checksum is valid', async () => {
  const broken = xml(stage(-420, 0) + '<Workout>');
  await expect(read(await zip(['export.xml'], 6, broken))).rejects.toThrow('complete');
});

it('rejects incomplete, empty, stale and unsupported imports', async () => {
  await expect(read(new File([xml(stage(-420, 0)).slice(0, -1)], 'export.xml'))).rejects.toThrow('complete');
  await expect(read(new File([], 'export.xml'))).rejects.toThrow('empty');
  await expect(read(new File([xml(stage(-200, 0))], 'notes.txt'))).rejects.toThrow('ZIP or export.xml');
  const older = (-24 * 15 * HOUR) / MINUTE;
  await expect(read(new File([xml(stage(older, older + 420))], 'export.xml'))).rejects.toThrow(
    'No recent sleep',
  );
});

it.each([
  ['unclosed record', xml(stage(-420, 0).replace('/>', '>'))],
  ['mismatched tags', xml(stage(-420, 0) + '<Workout><MetadataEntry/></Record>')],
  ['damaged opening tag', xml(stage(-420, 0) + '<Record type="damaged"')],
  [
    'duplicate start date',
    xml(stage(-420, 0).replace('/>', ' startDate="' + stamp(wakeAt - 240 * MINUTE) + '"/>')),
  ],
  [
    'malformed sleep date',
    xml(stage(-420, 0) + stage(-1800, -1440).replace(/startDate="[^"]*"/, 'startDate="invalid"')),
  ],
  ['trailing XML fragment', xml(stage(-420, 0)) + '<Healt'],
  ['extra document', xml(stage(-420, 0)) + '<Other/>'],
  ['excessive nesting', xml(stage(-420, 0) + '<A>'.repeat(64) + '</A>'.repeat(64))],
  ['oversized tag', xml(stage(-420, 0) + '<Record type="' + 'x'.repeat(64 * 1024) + '"/>')],
])('rejects a replacement with an earlier valid night and %s', async (_, text) => {
  await expect(read(new File([text], 'export.xml'))).rejects.toThrow('complete');
});

it('handles nested metadata and ignores instructions split across chunks', () => {
  const text =
    xml(
      [
        '<?note ' + stage(-600, 0) + '?>',
        stage(-420, 0).replace('/>', '><MetadataEntry key="test" value="a > b"/></Record>'),
        '<Workout><WorkoutEvent/><MetadataEntry key="test" value="&lt;Record"/></Workout>',
      ].join(''),
    ) + '<!-- End -->\n';
  for (const length of [1, 2, 19, text.length]) {
    const reader = appleSleepReader(now);
    for (let i = 0; i < text.length; i += length) reader.write(text.slice(i, i + length));
    expect(reader.finish()).toEqual(expected);
  }
});

it('rejects an interrupted file without exposing diagnostics or returning a partial summary', async () => {
  class Interrupted extends File {
    override slice(start = 0, end?: number) {
      if (start) throw new DOMException('private file path', 'NotReadableError');
      return super.slice(start, end);
    }
  }
  const parts = [xml(stage(-420, 0)), ' '.repeat(1024 ** 2)];
  const progress: number[] = [];
  await expect(
    readAppleFile(new Interrupted(parts, 'private.xml'), now, (p) => progress.push(p)),
  ).rejects.toThrow(/^Couldn’t access the file\. Save it under On My iPhone in Files, then choose it again\.$/);
  expect(progress).toEqual([99]);
  expect(await read(new File(parts, 'export.xml'))).toEqual(expected);
});

it('points users who pick the clinical document to the sleep export', async () => {
  await expect(read(new File(['<ClinicalDocument/>'], 'export_cda.xml'))).rejects.toThrow(
    'Choose export.xml in the same folder',
  );
});
