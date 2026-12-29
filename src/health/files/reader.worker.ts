import type { Night } from '../model';
import { ImportIssue } from './issue';
import { readAppleFile } from './read';

export type ImportUpdate = { progress: number } | { nights: Night[] } | { error: string };

const send = (message: ImportUpdate) => self.postMessage(message);
const unavailable = 'Couldn’t open the export. Save it to Files and choose it again.';
self.onmessageerror = () => send({ error: unavailable });
self.onmessage = async ({ data }: MessageEvent<File>) => {
  try {
    const nights = await readAppleFile(data, Date.now(), (progress) => send({ progress }));
    send({ nights });
  } catch (error) {
    send({ error: error instanceof ImportIssue ? error.message : unavailable });
  }
};
