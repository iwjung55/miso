import { useId, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { ArrowLeft, Pencil, Plus, Trash2, Undo2, X } from 'lucide-react';
import { logCaffeine, removeCaffeine, correctDrink } from '../data/store';
import { sameDrink, type CaffeineEntry } from '../metrics/caffeine';
import { findDrink } from '../metrics/caffeine/drinks';
import { formatDate, formatTime, logicalDayStart, logicalDayKey, minToHHMM } from '../lib/time';

import { DrinkIcon } from './DrinkIcon';
export { DrinkIcon } from './DrinkIcon';

interface Props {
  entries: readonly CaffeineEntry[];
  now: number;
  onRemoved: (entry: CaffeineEntry) => void;
  onLogged: (entry: CaffeineEntry) => void;
  onUndoLog: (entry: CaffeineEntry) => void;
  editingId: string | null;
  onEditingChange: (id: string | null) => void;
  onAdd?: () => void;
  history?: boolean;
  title?: string;
}

export function TodayLog({ entries, now, onLogged, onUndoLog, onEditingChange, history, title, onAdd }: Props) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const id = useId();
  const headingId = history ? id : 'today-log-title';
  const newest = entries.reduce<CaffeineEntry | null>((a, e) => (!a || e.createdAt >= a.createdAt ? e : a), null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  const repeat = async (e: CaffeineEntry) => {
    setPending(true);
    setError('');
    try {
      const result = await logCaffeine({ label: e.data.label, mg: e.value, at: Date.now(), drinkId: e.data.drinkId });
      if (result.entry) onLogged(result.entry);
      else setError(result.error);
    } catch {
      setError('Couldn’t save the drink. Check your storage and try again.');
    } finally {
      setPending(false);
    }
  };

  return (
    <section className="drink-log" aria-labelledby={headingId}>
      <div className="drink-log__head">
        <h2 id={headingId} ref={headingRef} tabIndex={-1}>
          {title ?? (history ? 'Drinks' : 'Today’s log')}
        </h2>
        {entries.length > 0 && (
          <span>
            {entries.length} {entries.length === 1 ? 'drink' : 'drinks'}
          </span>
        )}
      </div>
      {entries.length === 0 ? (
        <div className="drink-log__empty">
          <DrinkIcon kind="coffee" />
          <p>{history ? 'No drinks logged.' : 'No drinks logged yet.'}</p>
          {onAdd && (
            <button className="drink-tool" type="button" onClick={onAdd} aria-label="Add a drink">
              <Plus size={18} />
              <span>Add</span>
            </button>
          )}
        </div>
      ) : (
        <ul className="drink-log__list">
          {[...entries].reverse().map((e) => {
            const canUndo = newest === e && e.updatedAt === e.createdAt && now - e.createdAt < 120_000;
            const time = formatTime(e.startAt);
            const drink = e.data.drinkId ? findDrink(e.data.drinkId) : undefined;
            // Older preview entries already include the fraction in the name.
            const portion =
              drink && drink.mg !== e.value && drink.label === e.data.label
                ? servingOptions(drink.mg).find(([factor]) => Math.round(drink.mg * factor) === e.value)
                : undefined;
            return (
              <li key={e.id} id={`entry-${e.id}`} data-arrived={!history && canUndo}>
                <DrinkIcon id={e.data.drinkId} kind={drink?.kind} />
                <div className="drink-name">
                  {e.data.label}
                  <time dateTime={new Date(e.startAt).toISOString()}>
                    {time}
                    {portion && ' · ' + (portion[2] ?? portion[1])}
                  </time>
                </div>
                <span className="drink-mg">
                  {e.value} <small>mg</small>
                  {canUndo && !history && (
                    <svg aria-hidden="true" className="drink-underline" viewBox="0 0 62 8" preserveAspectRatio="none">
                      <path
                        pathLength="1"
                        d="M2 6q27-6 57-3L8 6"
                        fill="none"
                        stroke="currentColor"
                        strokeLinecap="round"
                        strokeWidth="2"
                      />
                    </svg>
                  )}
                </span>
                {!history &&
                  (canUndo ? (
                    <button
                      type="button"
                      className="drink-tool"
                      title="Undo"
                      aria-label={`Undo logging ${e.data.label} at ${time}`}
                      onClick={() => {
                        onUndoLog(e);
                        headingRef.current?.focus();
                      }}
                    >
                      <Undo2 size={17} />
                      <span>Undo</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="drink-tool"
                      title="Log again now"
                      disabled={pending}
                      aria-label={`Log ${e.data.label} again now`}
                      onClick={() => void repeat(e)}
                    >
                      <Plus size={17} />
                      <span>Again</span>
                    </button>
                  ))}
                <button
                  type="button"
                  className="drink-tool"
                  title="Edit or delete"
                  aria-label={`Edit ${e.data.label} at ${time}`}
                  onClick={() => onEditingChange(e.id)}
                >
                  <Pencil size={16} />
                  <span>Edit</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {error && (
        <p className="drink-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}

interface DialogProps {
  title: string;
  onClose: () => void;
  onBack?: () => void;
  pending: boolean;
  picker?: boolean;
  children: ReactNode;
}

/** Native dialog traps focus and restores the trigger when unmounted, including after an edit. */
export function DrinkDialog({ title, onClose, onBack, pending, picker, children }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    // Start on the title so a touch-opened sheet doesn't raise the keyboard
    // or select a destructive action. Tab continues to the first control.
    dialog.querySelector('h2')?.focus({ preventScroll: true });
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      className={`drink-dialog${picker ? ' drink-dialog--picker' : ''}`}
      onCancel={(e) => {
        e.preventDefault();
        if (!pending) (onBack ?? onClose)();
      }}
      onClick={(e) => {
        if (!pending && e.target === ref.current) onClose();
      }}
    >
      <div className="drink-dialog__inner">
        <header>
          {onBack && (
            <button
              type="button"
              className="drink-tool"
              onClick={onBack}
              disabled={pending}
              aria-label="Back to drinks"
            >
              <ArrowLeft size={20} />
            </button>
          )}
          <h2 id={id} tabIndex={-1}>{title}</h2>
          <button type="button" className="drink-tool" onClick={onClose} disabled={pending} aria-label="Close">
            <X size={20} />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}

export function localStamp(at: number) {
  const d = new Date(at);
  return { date: logicalDayKey(at, 0), time: minToHHMM(d.getHours() * 60 + d.getMinutes()) };
}

type Stamp = ReturnType<typeof localStamp>;

// Round-trip local fields to reject times that disappear on a spring clock change.
export function stampTime(stamp: Stamp): number | null {
  const ms = new Date(`${stamp.date}T${stamp.time}:00`).getTime();
  if (!Number.isFinite(ms) || ms < 0) return null;
  const actual = localStamp(ms);
  return actual.date === stamp.date && actual.time === stamp.time ? ms : null;
}

export function DrinkTime({ stamp, onChange, max }: { stamp: Stamp; onChange: (value: Stamp) => void; max: number }) {
  return (
    <div className="drink-time">
      <label>
        Date
        <input
          type="date"
          min="1970-01-01"
          required
          value={stamp.date}
          max={logicalDayKey(max, 0)}
          onChange={(e) => onChange({ ...stamp, date: e.target.value })}
        />
      </label>
      <label>
        Time
        <input
          type="time"
          required
          value={stamp.time}
          onChange={(e) => onChange({ ...stamp, time: e.target.value })}
        />
      </label>
    </div>
  );
}

const servings = [
  [0.25, '¼', 'Quarter'],
  [0.5, 'Half'],
  [0.75, '¾', 'Three quarters'],
  [1, 'Regular'],
  [2, 'Double'],
] as const;

// Keep the same label in the log and picker when a tiny drink rounds
// multiple serving sizes to the same whole milligram.
function servingOptions(base: number) {
  return servings.filter(([factor, , fraction]) => {
    const amount = Math.round(base * factor);
    return !fraction || (amount > 0 && amount !== base && amount !== Math.round(base / 2));
  });
}

export function ServingChoices({
  base,
  mg,
  setMg,
  editing = false,
}: {
  base: number;
  mg: string;
  setMg: (value: string) => void;
  editing?: boolean;
}) {
  return (
    <div className="drink-choices" role="group" aria-label="Serving">
      {servingOptions(base).map(([factor, label, spoken]) => {
        const amount = Math.round(base * factor);
        const disabled = amount > 1000 || (factor === 0.5 && amount === base);
        return (
          <button
            type="button"
            key={factor}
            aria-label={spoken}
            title={spoken && spoken + ' · ' + amount + ' mg'}
            className={spoken && 'serving-fraction'}
            disabled={disabled}
            aria-pressed={!disabled && amount === Number(mg)}
            onClick={() => setMg(String(amount))}
          >
            {factor === 1 && editing ? 'As logged' : label}
          </button>
        );
      })}
    </div>
  );
}

interface EditorProps extends Pick<Props, 'entries' | 'editingId' | 'onEditingChange' | 'onRemoved'> {
  dayStartMin: number;
  onSaved: (original: CaffeineEntry, corrected: CaffeineEntry) => void;
}

export function EditDrinkDialog(props: EditorProps) {
  if (!props.editingId) return null;
  const entry = props.entries.find((e) => e.id === props.editingId);
  return <Editor key={props.editingId} {...props} entry={entry} />;
}

function Editor({
  entry,
  onEditingChange,
  onRemoved,
  onSaved,
  dayStartMin,
}: EditorProps & { entry?: CaffeineEntry }) {
  const [original, setOriginal] = useState(entry);
  const stale = original && !sameDrink(original, entry);
  const loadLatest = () => {
    if (!entry) return;
    setOriginal(entry);
    setLabel(entry.data.label);
    setMg(String(entry.value));
    setStamp(localStamp(entry.startAt));
    setError('');
  };
  const [label, setLabel] = useState(entry?.data.label ?? '');
  const [mg, setMg] = useState(String(entry?.value ?? ''));
  const [stamp, setStamp] = useState(() => localStamp(entry?.startAt ?? Date.now()));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const close = () => onEditingChange(null);
  const was = original && localStamp(original.startAt);
  // Retain seconds and the original occurrence of a repeated local hour.
  const at =
    original && was && stamp.time === was.time && stamp.date === was.date ? original.startAt : stampTime(stamp);
  const moved =
    original && at !== null && logicalDayKey(at, dayStartMin) !== logicalDayKey(original.startAt, dayStartMin);

  const save = async (event: FormEvent, action: 'save' | 'delete') => {
    event.preventDefault();
    if (!original || !entry || stale || pending) return;
    setPending(true);
    setError('');
    try {
      if (action === 'delete') {
        const problem = await removeCaffeine(original);
        if (problem) return setError(problem);
        onRemoved(original);
      } else {
        if (at === null) return setError('Choose a valid local date and time.');
        if (at > Date.now()) return setError('Choose a time that has already passed.');
        if (at === original.startAt && label.trim() === original.data.label && Number(mg) === original.value)
          return close();
        const result = await correctDrink(original, { label, mg: Number(mg), at });
        if (!result.entry) return setError(result.error);
        onSaved(original, result.entry);
      }
      close();
    } catch {
      setError('Couldn’t update the drink. Check your storage and try again.');
    } finally {
      setPending(false);
    }
  };

  return (
    <DrinkDialog title="Edit drink" onClose={close} pending={pending}>
      {!entry ? (
        <p className="drink-error" role="alert">
          This drink is no longer in your log.
        </p>
      ) : stale && !pending ? (
        <div className="drink-form">
          <p className="drink-error" role="alert">
            This drink changed in another window.
          </p>
          <p>
            Saved now · {entry.data.label} · {entry.value} mg · {formatDate(entry.startAt)} at{' '}
            {formatTime(entry.startAt)}
          </p>
          <p className="drink-note">
            Your unsaved draft · {label} · {mg || '—'} mg
            {at !== null && ' · ' + formatDate(at) + ' at ' + formatTime(at)}
          </p>
          <button type="button" className="btn btn--key" onClick={loadLatest}>
            Load saved version
          </button>
        </div>
      ) : (
        <form className="drink-form" onSubmit={(e) => void save(e, 'save')}>
          <div className="drink-description">
            <DrinkIcon
              kind={entry.data.drinkId ? findDrink(entry.data.drinkId)?.kind : undefined}
              id={entry.data.drinkId}
            />
            <p className="drink-note">
              Logged {formatDate(entry.startAt)} at {formatTime(entry.startAt)} · {entry.value} mg
            </p>
          </div>
          <label>
            Drink name
            <input required maxLength={60} value={label} onChange={(e) => setLabel(e.target.value)} />
          </label>
          <ServingChoices base={entry.value} mg={mg} setMg={setMg} editing />
          <label>
            Caffeine (mg)
            <input
              required
              type="number"
              min={1}
              max={1000}
              inputMode="numeric"
              value={mg}
              onChange={(e) => setMg(e.target.value)}
            />
          </label>
          <DrinkTime stamp={stamp} onChange={setStamp} max={Date.now()} />
          {moved && at !== null && (
            <p className="drink-note" role="status">
              This will move the drink to {formatDate(logicalDayStart(at, dayStartMin))}.
            </p>
          )}
          {error && (
            <p className="drink-error" role="alert">
              {error}
            </p>
          )}
          <div className="drink-actions">
            <button type="button" className="drink-delete" disabled={pending} onClick={(e) => void save(e, 'delete')}>
              <Trash2 size={16} /> Delete
            </button>
            <button type="submit" className="btn btn--key" disabled={pending}>
              Save changes
            </button>
          </div>
        </form>
      )}
    </DrinkDialog>
  );
}
