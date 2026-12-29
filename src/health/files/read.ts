import { ImportIssue } from './issue';
import { BlobReader, ZipReader, type FileEntry } from '@zip.js/zip.js/lib/zip-core-native.js';
import { parseNights, type Night } from '../model';
import { appleSleepReader } from './apple';

const MiB = 1024 ** 2;
const maxBytes = 4096 * MiB;
const maxArchive = 2048 * MiB;
const unzipHelp = 'In Files, tap the ZIP to expand it. Choose export.xml inside the Apple Health folder.';

// Limit random reads too. The ZIP directory is loaded before entries are
// enumerated, so an entry-count limit alone cannot bound this allocation.
class HealthArchive extends BlobReader {
  override readUint8Array(offset: number, length: number) {
    if (length > 8 * MiB) throw new ImportIssue(unzipHelp);
    return super.readUint8Array(offset, length);
  }
}

export async function readAppleFile(
  file: File,
  now: number,
  progress: (percent: number) => void,
): Promise<Night[]> {
  if (!file.size) throw new ImportIssue('The file is empty. Save a new Apple Health export to Files.');
  const zipped = /\.zip$/i.test(file.name);
  if (!zipped && !/\.xml$/i.test(file.name))
    throw new ImportIssue('Choose the Apple Health ZIP or export.xml.');
  if (/^export_cda\.xml$/i.test(file.name))
    throw new ImportIssue('This is a clinical document. Choose export.xml in the same folder or the original ZIP.');
  if (zipped && file.size > maxArchive)
    throw new ImportIssue('ZIP files must be 2 GiB or smaller. ' + unzipHelp);
  const sleep = appleSleepReader(now);
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let lastPercent = -1;
  let size = file.size;
  let bytes = 0;
  function write(data: Uint8Array) {
    bytes += data.byteLength;
    if (bytes > size) throw new ImportIssue('The export size changed. Try a new export from Apple Health.');
    sleep.write(decoder.decode(data, { stream: true }));
    const percent = Math.min(99, Math.floor((bytes * 100) / size));
    if (percent !== lastPercent) {
      lastPercent = percent;
      progress(percent);
    }
  }

  const archive = zipped ? new ZipReader(new HealthArchive(file), { useWebWorkers: false }) : null;
  try {
    let entry: FileEntry | undefined;
    if (archive) {
      let count = 0;
      for await (const item of archive.getEntriesGenerator()) {
        if (++count > 50_000) throw new ImportIssue(unzipHelp);
        if (item.directory || !/(^|[\\/])export\.xml$/i.test(item.filename)) continue;
        if (entry || item.encrypted) throw new ImportIssue(unzipHelp);
        entry = item;
      }
      if (!entry)
        throw new ImportIssue(
          'No export.xml found. Choose the ZIP from Apple Health or its extracted XML file.',
        );
      size = entry.uncompressedSize;
    }
    if (size > maxBytes)
      throw new ImportIssue('This XML exceeds the 4 GiB limit. Use the iPhone app with HealthKit instead.');
    if (entry) {
      await entry.getData(new WritableStream({ write }), { checkSignature: true });
    } else {
      // Slice rather than calling File.text(), even for an uncompressed export.
      for (let offset = 0; offset < size; offset += MiB) {
        write(new Uint8Array(await file.slice(offset, offset + MiB).arrayBuffer()));
      }
    }
    if (!bytes || bytes !== size) throw new ImportIssue('Incomplete file. Save a new Apple Health export.');
    sleep.write(decoder.decode());
    const nights = parseNights('apple', sleep.finish(), now);
    if (!nights.length) {
      throw new ImportIssue(
        'No recent sleep found. Check Health for at least 3 hours asleep in a session in the past 14 days, then export again.',
      );
    }
    return nights;
  } catch (error) {
    // Never display decoder, file system or library errors containing raw data.
    if (error instanceof ImportIssue) throw error;
    if (
      error instanceof DOMException &&
      ['NotReadableError', 'NotFoundError', 'NotAllowedError', 'SecurityError', 'AbortError'].includes(error.name)
    )
      throw new ImportIssue('Couldn’t access the file. Save it under On My iPhone in Files, then choose it again.');
    throw new ImportIssue(
      zipped
        ? 'Couldn’t read this ZIP. ' + unzipHelp
        : 'Couldn’t read this file. Choose the original Apple Health export.xml.',
    );
  } finally {
    await archive?.close();
  }
}
