import { useRef, useState } from 'react';
import { prepareImport, type BackupReview, type ImportReport } from '../data/store';
import { Dialog } from './Dialog';

const categories = {
  entries: 'Logged drinks',
  goals: 'Goals and check-ins',
  rest: 'Morning ratings',
  freeDays: 'Caffeine-free days',
  customDrinks: 'Menu shortcuts',
};

function receipt({ imported, unchanged, skipped }: ImportReport, preferences: boolean) {
  return [
    imported && `Imported ${imported} ${imported === 1 ? 'entry' : 'entries'}`,
    preferences && 'Settings restored',
    unchanged && `${unchanged} already up to date`,
    skipped && `${skipped} skipped`,
  ]
    .filter(Boolean)
    .join(' · ');
}

export function BackupImport({ onFinish }: { onFinish: (message: string, settings: boolean) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const [review, setReview] = useState<BackupReview>();
  const [replace, setReplace] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  function close() {
    setReview(undefined);
    setBusy(false);
    requestAnimationFrame(() => button.current?.focus());
  }

  async function preview(file: File) {
    setError('');
    setBusy(true);
    try {
      const next = await prepareImport(file);
      if (!next.total && !next.preferences) {
        setError('This file has no valid entries or settings to import. Nothing changed.');
        return;
      }
      setReplace(!next.total);
      setReview(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Couldn’t read this file.');
    } finally {
      setBusy(false);
    }
  }

  async function apply() {
    if (!review || busy) return;
    setBusy(true);
    try {
      const report = await review.apply(replace);
      onFinish(receipt(report, replace), replace);
    } catch (err) {
      setError(
        err instanceof Error && !(err instanceof DOMException)
          ? err.message
          : 'Couldn’t import this backup. Check available storage.',
      );
    } finally {
      close();
    }
  }

  return (
    <>
      <button ref={button} className="btn" type="button" disabled={busy} onClick={() => input.current?.click()}>
        {busy && !review ? 'Reading file…' : 'Import backup'}
      </button>
      <input
        ref={input}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) void preview(file);
        }}
      />
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {review && (
        <Dialog title="Review backup" onClose={close} busy={busy}>
          {review.exportedAt !== undefined && (
            <p className="sub">
              Saved{' '}
              {new Date(review.exportedAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}
            </p>
          )}
          {review.total > 0 && (
            <>
              <dl className="backup-counts" aria-label="Items in this file">
                {(Object.keys(categories) as (keyof typeof categories)[])
                  .filter((key) => review.counts[key])
                  .map((key) => (
                    <div key={key}>
                      <dt>{categories[key]}</dt>
                      <dd>{review.counts[key]}</dd>
                    </div>
                  ))}
              </dl>
              <p className="sub">
                The latest edit wins. Deleted items can return. Drinks override caffeine-free days.
              </p>
            </>
          )}
          {review.skipped > 0 && (
            <p className="error">
              {review.skipped === 1 ? '1 invalid or duplicate item' : review.skipped + ' invalid or duplicate items'}{' '}
              will be skipped.
            </p>
          )}
          {review.preferences && (
            <div className="backup-prefs">
              {review.total > 0 ? (
                <label className="toggle">
                  <input
                    type="checkbox"
                    checked={replace}
                    disabled={busy}
                    onChange={(event) => setReplace(event.target.checked)}
                    aria-describedby="backup-effect"
                  />
                  Use settings from the file
                </label>
              ) : (
                <strong>Only settings are available to restore.</strong>
              )}
              <p className="sub" id="backup-effect">
                {replace
                  ? `Replaces your schedule, favorites, Miso’s scarf and caffeine settings. ${review.preferences.weight ? 'Restores' : 'Clears'} saved weight. Personalized picks turn ${review.preferences.personalized ? 'on' : 'off'}.`
                  : 'Your current settings and weight will stay as they are.'}
              </p>
            </div>
          )}
          <div className="actions backup-actions">
            <button type="button" className="btn btn--quiet" disabled={busy} onClick={close}>
              Cancel
            </button>
            <button type="button" className="btn btn--key" disabled={busy} onClick={apply}>
              {busy
                ? 'Importing…'
                : !review.total
                  ? 'Restore settings'
                  : replace
                    ? 'Import with settings'
                    : 'Import records'}
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}
