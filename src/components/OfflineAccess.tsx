import { useEffect, useState } from 'react';
import { offlineWorkers, registerOffline } from '../lib/offline';

const messages = {
  checking: 'Checking offline access…',
  ready: 'Ready offline in this browser.',
  updated: 'A new offline copy is ready. It opens next time.',
  missing: 'Offline access couldn’t be confirmed. Try again when connected.',
};

/** Only mounted in Settings. An active worker can outlive its cache, and
 * a successful update may be controlling a page with an open draft. */
export function OfflineAccess() {
  const [state, setState] = useState<keyof typeof messages>('checking');
  const [attempt, setAttempt] = useState(0);
  const workers = offlineWorkers();
  useEffect(() => {
    if (!workers) return;
    let timer: number;
    let port: MessagePort | undefined;
    const stop = () => {
      window.clearTimeout(timer);
      port?.close();
    };
    const check = (repair = false) => {
      stop();
      const worker = workers.controller;
      timer = window.setTimeout(() => {
        stop();
        setState('missing');
      }, 8000);
      if (!worker) return;
      const { port1, port2 } = new MessageChannel();
      port = port1;
      port1.onmessage = ({ data }) => {
        stop();
        setState(data === 'ready' || data === 'updated' ? data : 'missing');
      };
      try {
        worker.postMessage({ type: 'daymark:offline', repair, entry: import.meta.url }, [port2]);
      } catch {
        stop();
        setState('missing');
      }
    };
    const recheck = () => {
      if (!document.hidden) check();
    };
    workers.addEventListener('controllerchange', recheck);
    document.addEventListener('visibilitychange', recheck);
    if (attempt && !workers.controller) void registerOffline().catch(() => {});
    check(attempt > 0);
    return () => {
      stop();
      workers.removeEventListener('controllerchange', recheck);
      document.removeEventListener('visibilitychange', recheck);
    };
  }, [attempt, workers]);

  if (!workers) return <p className="fineprint">Offline access is unavailable in this browser.</p>;
  return (
    <div className="offline-access">
      <p className="fineprint" role="status">
        {messages[state]}
      </p>
      {state === 'missing' && (
        <button
          type="button"
          className="text-btn"
          onClick={() => {
            setState('checking');
            setAttempt((n) => n + 1);
          }}
        >
          Retry offline setup
        </button>
      )}
      {state === 'updated' && (
        <button type="button" className="text-btn" onClick={() => window.location.reload()}>
          Reload Demi
        </button>
      )}
    </div>
  );
}
