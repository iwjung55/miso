import { useEffect, useRef, useState } from 'react';
import { ChevronDown, FileHeart } from 'lucide-react';
import type { Night, Source } from '../health/model';
import type { ImportUpdate } from '../health/files/reader.worker';
import '../health/files/health-files.css';

interface Props {
  onImport: (source: Source, nights: Night[]) => void;
  imported: Partial<Record<Source, Night[]>>;
  clear: (source: Source) => void;
}

export function HealthFiles({ onImport, imported, clear }: Props) {
  const panel = useRef<HTMLDetailsElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const worker = useRef<Worker | null>(null);
  const [file, select] = useState<File>();
  const [progress, showProgress] = useState<number>();
  const [error, warn] = useState('');
  const count = imported.apple?.length ?? 0;
  const busy = progress !== undefined;

  useEffect(
    () => () => {
      worker.current?.terminate();
      worker.current = null;
    },
    [],
  );

  function stop(message = '') {
    worker.current?.terminate();
    worker.current = null;
    showProgress(undefined);
    select(undefined);
    warn(message);
  }

  function start() {
    if (!file || worker.current) return;
    const unavailable = 'Couldn’t start the import. Choose the file again and keep Demi open.';
    const interrupted = 'The import stopped. Choose the file again and keep Demi open until it finishes.';
    let reading = false;
    try {
      const task = new Worker(new URL('../health/files/reader.worker.ts', import.meta.url), {
        type: 'module',
      });
      worker.current = task;
      task.onerror = task.onmessageerror = (event: Event) => {
        event.preventDefault();
        if (task === worker.current) stop(reading ? interrupted : unavailable);
      };
      task.onmessage = ({ data }: MessageEvent<ImportUpdate>) => {
        if (task !== worker.current) return;
        // A completion can arrive before the browser dispatches the queued toggle event.
        if (!panel.current?.open) return stop();
        if ('progress' in data) {
          reading = true;
          showProgress(data.progress);
        } else if ('error' in data) stop(data.error);
        else {
          stop();
          onImport('apple', data.nights);
        }
      };
      showProgress(0);
      task.postMessage(file);
      select(undefined);
    } catch {
      stop(unavailable);
    }
  }

  return (
    <details
      ref={panel}
      className="health-files"
      onToggle={(event) => {
        if (!event.currentTarget.open) stop();
      }}
    >
      <summary>
        <FileHeart size={19} />
        <span>Import Apple Health data</span>
        <ChevronDown size={17} />
      </summary>
      <p>
        In Health, tap your profile picture, then Export All Health Data. Save the ZIP to Files and choose it
        here.
      </p>
      <p>
        The export contains your full health history. Demi scans it on this device and keeps up to 14 days
        of sleep summaries until you reload. Nothing from the file is uploaded.
      </p>
      <input
        ref={input}
        type="file"
        hidden
        aria-label="Apple Health ZIP or export.xml"
        accept=".zip,.xml,application/zip,application/xml,text/xml"
        onChange={({ currentTarget }) => {
          select(currentTarget.files?.[0]);
          currentTarget.value = '';
          warn('');
        }}
      />
      {file && <p className="health-filename">{file.name}</p>}
      {busy && (
        <>
          <p role="status">Reading sleep data… {progress}%</p>
          <progress aria-label="Reading Apple Health export" max={100} value={progress} />
        </>
      )}
      <div className="health-file-actions">
        {!busy &&
          (file ? (
            <button type="button" className="btn btn--key" onClick={start}>
              {count ? 'Replace imported sleep' : 'Import sleep'}
            </button>
          ) : (
            <button type="button" className="btn" onClick={() => input.current?.click()}>
              Choose file
            </button>
          ))}
        {(file || busy) && (
          <button type="button" className="text-btn" onClick={() => stop()}>
            Cancel
          </button>
        )}
      </div>
      {error && (
        <p role="alert">
          {error}
          {count > 0 && ' Your previous import is unchanged.'}
        </p>
      )}
      <div role="status">
        {count > 0 && (
          <div className="health-file-actions">
            <span>
              {count} {count === 1 ? 'night' : 'nights'} imported from Apple Health
            </span>
            <button
              type="button"
              className="text-btn"
              disabled={busy}
              onClick={() => {
                stop();
                clear('apple');
              }}
            >
              Clear import
            </button>
          </div>
        )}
      </div>
    </details>
  );
}
