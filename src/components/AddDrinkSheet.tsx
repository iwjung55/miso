import { searchDrinks } from '../lib/drinkSearch';
import { recentServings } from '../lib/servings';
import type { CaffeineEntry } from '../metrics/caffeine';
import { LabelCalculator } from './DrinkInfo';
import { useDeferredValue, useId, useLayoutEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Heart, Calculator, Check, ChevronDown, Clock3, Info, Pencil, Plus, Search, X } from 'lucide-react';
import type { Settings } from '../data/types';
import { type Advice, MIN_GAP_MS, tagFor } from '../advice/engine';
import type { CaffeineDay } from '../metrics/caffeine/derive';
import { DRINKS, type Drink, type DrinkKind } from '../metrics/caffeine/drinks';
import { formatDate, formatTime, logicalDayKey, logicalDayStart, MINUTE } from '../lib/time';
import { DrinkIcon } from './DrinkIcon';
import { ServingChoices, DrinkDialog, DrinkTime, localStamp, stampTime } from './TodayLog';
import '../styles/log.css';
import '../styles/picker.css';

import { Favorites, type FavoriteProps } from './Favorites';

interface Props {
  favorites: Omit<FavoriteProps, 'notify'>;
  open: boolean;
  onClose: () => void;
  usual: Drink[];
  entries: readonly CaffeineEntry[];
  customDrinks: Drink[];
  advice: Advice;
  day: CaffeineDay;
  settings: Settings;
  onPick: (drink: Drink, at: number) => void | Promise<string | null | void>;
  onDrinkInfo?: (drink: Drink) => void;
  onAddCustom: (label: string, mg: number, at: number, save: boolean) => Promise<string | null>;
}

const GROUPS: { kind: DrinkKind; title: string }[] = [
  { kind: 'coffee', title: 'Coffee' },
  { kind: 'tea', title: 'Tea' },
  { kind: 'energy', title: 'Energy drinks' },
  { kind: 'soda', title: 'Soda' },
  { kind: 'other', title: 'Other' },
];

const FILTERS = ['All', '≤ 50 mg', ...GROUPS.map((g) => g.title)];

const WHEN = [
  [0, 'Now'],
  [15, '15m ago'],
  [30, '30m ago'],
  [60, '1h ago'],
  ['pick', 'Pick'],
] as const;

export function AddDrinkSheet(props: Props) {
  return props.open ? <Picker {...props} /> : null;
}

function Picker({
  favorites,
  onClose,
  usual,
  entries,
  customDrinks,
  advice,
  day,
  settings,
  onPick,
  onAddCustom,
  onDrinkInfo,
}: Props) {
  const timeId = useId();
  const filterId = useId();
  const timeRef = useRef<HTMLButtonElement>(null);
  const filterRef = useRef<HTMLButtonElement>(null);
  const [expanded, setExpanded] = useState<'time' | 'filters' | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const [calculator, setCalculator] = useState(false);
  const outerPosition = useRef(0);
  const listPosition = useRef(0);
  const formRef = useRef<HTMLFormElement>(null);
  // Show the short list immediately. The rest of the illustrated menu can render in the background.
  const fullMenu = useDeferredValue(true, false);
  const [category, setCategory] = useState('All');
  const [query, setQuery] = useState('');
  const [half, setHalf] = useState(false);
  const q = query.trim();
  const { matches, draft, portion, amountOnly } = useMemo(
    () => searchDrinks(q, customDrinks),
    [q, customDrinks],
  );
  // A total also filters the menu by its exact caffeine count. Neither
  // the typed amount nor those matching menu items should be halved.
  const factor = portion?.factor ?? (!draft && half ? 0.5 : 1);
  const mark = portion?.mark ?? (!draft && half ? '½' : '');
  const servingMg = (d: Drink) => Math.round(d.mg * factor);
  const [opened] = useState(Date.now);
  const recent = useMemo(
    () => recentServings(entries, customDrinks, opened),
    [entries, customDrinks, opened],
  );
  const browse = category === 'Recent' && !recent.length ? 'All' : category;
  const asLogged = !q && browse === 'Recent';
  const [when, setWhen] = useState<(typeof WHEN)[number][0]>(0);
  const [stamp, setStamp] = useState(() => localStamp(Date.now()));
  const [pickedDate, setPickedDate] = useState(false);
  const [choice, setChoice] = useState<Drink | 'custom' | null>(null);
  const unnamed = choice === 'custom' && amountOnly;
  const [saveChoice, setSaveChoice] = useState<boolean>();
  const save = saveChoice ?? !amountOnly;
  const [name, setName] = useState('');
  const [mg, setMg] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const preset = choice && choice !== 'custom' ? choice : null;
  const last = recent.find(({ item, mg }) => (!preset || item.id === preset.id) && item.mg !== mg);
  const repeats = asLogged ? recent : !q && browse === 'All' && !half && last ? [last] : [];
  const portions = factor > 1 ? factor + ' servings' : (factor === 1 ? '1' : mark) + ' serving';
  const categoryTitle = asLogged ? 'Last servings' : browse === 'All' ? 'Suggested' : browse;
  const now = Date.now();
  const at = when === 'pick' ? stampTime(stamp) : now - when * MINUTE;
  const timeError =
    at === null
      ? 'Enter a valid local date and time.'
      : at > now
        ? 'Choose a time that has already passed.'
        : '';
  const canSave = !pending && !timeError;
  const pastBedtime = when === 0 && day.now >= day.bedtime;
  const nearDrink = when === 0 && day.doses.some((drink) => day.now < drink.at + MIN_GAP_MS);
  const priorLog = at !== null && at < day.dayStart ? logicalDayStart(at, settings.dayStartMin) : null;
  const differentDay = at !== null && logicalDayKey(at, 0) !== logicalDayKey(now, 0);

  useLayoutEffect(() => {
    const keyboard = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    if (!choice) {
      resultsRef.current?.scrollTo(0, listPosition.current);
      if (keyboard) searchRef.current?.focus({ preventScroll: true });
      resultsRef.current?.closest('.drink-dialog__inner')?.scrollTo(0, outerPosition.current);
    } else if (choice === 'custom') {
      const form = formRef.current!;
      const label = form.querySelector<HTMLInputElement>('input[type=text]')!;
      const amount = form.querySelector<HTMLInputElement>('input[type=number]')!;
      // Don't cover a completed draft with the phone keyboard.
      if (label.value && amount.value && !keyboard) form.focus({ preventScroll: true });
      else {
        const field = !label.value || unnamed ? label : amount;
        field.focus();
        field.select();
      }
    } else if (keyboard) {
      const dose = formRef.current?.querySelector<HTMLInputElement>('input[type=number]');
      dose?.focus();
      dose?.select();
    } else {
      // Keep the back and close controls in view on short touch screens.
      formRef.current?.focus({ preventScroll: true });
      formRef.current?.closest('.drink-dialog__inner')?.scrollTo(0, 0);
    }
  }, [choice, unnamed]);

  useLayoutEffect(() => {
    if (!expanded) return;
    const trigger = expanded === 'time' ? timeRef.current : filterRef.current;
    const dialog = trigger?.closest('dialog');
    if (!dialog) return;
    // From the keyboard, Tab should reach the open choices before the other tools.
    if (trigger?.matches(':focus-visible')) {
      const panel = dialog.querySelector(expanded === 'time' ? '.picker-clock' : '.picker-filters');
      const selected = panel?.querySelector<HTMLButtonElement>('button[aria-pressed=true]');
      (selected ?? panel?.querySelector('button'))?.focus();
    }
    const dismiss = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.isComposing) return;
      event.preventDefault();
      setExpanded(null);
      trigger?.focus({ preventScroll: true });
    };
    dialog.addEventListener('keydown', dismiss);
    return () => dialog.removeEventListener('keydown', dismiss);
  }, [expanded]);

  const notQuick = (d: Drink) => !usual.some((u) => u.id === d.id);
  const groups = q
    ? [{ title: matches.length === 1 ? '1 result' : `${matches.length} results`, drinks: matches }]
    : browse !== 'All'
      ? [
          {
            title: browse,
            drinks: asLogged
              ? []
              : [...customDrinks, ...DRINKS].filter((d) =>
                  browse === '≤ 50 mg'
                    ? servingMg(d) <= 50
                    : GROUPS.find((g) => g.title === browse)?.kind === d.kind,
                ),
          },
        ]
      : [
          { title: 'Suggested', drinks: usual },
          { title: 'Your drinks', drinks: customDrinks.filter(notQuick) },
          ...GROUPS.map(({ kind, title }) => ({
            title,
            drinks: DRINKS.filter((d) => d.kind === kind && notQuick(d)),
          })),
        ];

  const selectCategory = (title: string) => {
    setCategory(title);
    setExpanded(null);
    resultsRef.current?.scrollTo(0, 0);
  };

  const enterQuery = (text: string) => {
    setQuery(text);
    setSaveChoice(undefined);
    setExpanded(null);
    resultsRef.current?.scrollTo(0, 0);
  };

  const customize = (selected: Drink | 'custom') => {
    setError('');
    setExpanded(null);
    outerPosition.current = resultsRef.current?.closest('.drink-dialog__inner')?.scrollTop ?? 0;
    listPosition.current = resultsRef.current?.scrollTop ?? 0;
    setChoice(selected);
    setName(selected === 'custom' ? (draft?.label ?? q.slice(0, 60)) : selected.label);
    setMg(selected === 'custom' ? (draft ? String(draft.mg) : '') : String(servingMg(selected)));
  };

  const commit = async (drink: Drink | { label: string; mg: number; save: boolean }) => {
    if (!canSave || at === null) return;
    setPending(true);
    setError('');
    try {
      // Relative shortcuts count back from the tap, even when the sheet stayed open.
      const time = when === 'pick' ? at : Date.now() - when * MINUTE;
      const problem =
        'save' in drink
          ? await onAddCustom(drink.label, drink.mg, time, drink.save)
          : await onPick(drink, time);
      if (problem) setError(problem);
      else onClose();
    } catch {
      setError('Couldn’t save the drink. Check your storage and try again.');
    } finally {
      setPending(false);
    }
  };

  const pick = (d: Drink) => commit({ ...d, mg: servingMg(d) });
  const resultButtons = () => [
    ...(resultsRef.current?.querySelectorAll<HTMLButtonElement>(
      '.drink-pick:enabled, .drink-total button:enabled',
    ) ?? []),
  ];
  const focusResult = (index: number, buttons = resultButtons()) => {
    if (!buttons.length) return;
    if (index < 0) searchRef.current?.focus();
    else buttons[Math.min(index, buttons.length - 1)]?.focus();
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setError('Give the drink a name.');
    const amount = Number(mg);
    if (!Number.isInteger(amount) || amount < 1 || amount > 1000)
      return setError('Use a whole number between 1 and 1000 mg.');
    void commit(preset ? { ...preset, mg: amount } : { label: name.trim(), mg: amount, save });
  };

  const note = (amount: number, inList = false) => {
    if (!Number.isInteger(amount) || amount < 1 || amount > 1000) return null;
    // Serving limits still apply when logging a past drink. Timing notes refer to now.
    if (when !== 0 && amount <= advice.profile.maxDoseMg) return null;
    // The shared timing note already covers the bedtime warning.
    if (
      pastBedtime &&
      amount <= advice.profile.maxDoseMg &&
      day.todayTotal + amount <= advice.profile.maxDailyMg
    )
      return null;
    const tag = tagFor(amount, advice, day, settings);
    // The estimate belongs with the serving controls. Keep limits visible before a quick log.
    if (inList && tag.tone === 'neutral') return null;
    return (
      <span className="drink-tag" data-tone={tag.tone}>
        {tag.text}
      </span>
    );
  };

  const [pinNote, setPinNote] = useState<Parameters<FavoriteProps['notify']>>();
  const [editingPins, setEditingPins] = useState(false);
  const title = preset ? 'Adjust serving' : choice ? 'Custom drink' : 'Add a drink';

  const logTime =
    at === null
      ? 'Choose time'
      : !choice && when === 0
        ? 'Now'
        : (choice ? 'Log at ' : '') + formatTime(at) + (differentDay ? ' · ' + formatDate(at) : '');
  const timing = (
    <div className="picker-timing">
      {timeError && (
        <p className="drink-error" role="alert">
          {timeError}
        </p>
      )}
      {priorLog !== null && <p role="status">Counts toward {formatDate(priorLog)} in Patterns.</p>}
      {pastBedtime && (
        <p className="drink-tag" data-tone="warn">
          Past bedtime
        </p>
      )}
      {!choice && !draft && nearDrink && <p>Within 45 min of last drink</p>}
      <div className="picker-tools">
        <button
          type="button"
          ref={timeRef}
          aria-label={'Change log time, ' + logTime}
          aria-description={!choice && when === 0 ? formatTime(now) : undefined}
          aria-expanded={expanded === 'time'}
          aria-controls={expanded === 'time' ? timeId : undefined}
          onClick={() => setExpanded(expanded === 'time' ? null : 'time')}
        >
          <Clock3 size={17} />
          <span aria-live="polite">{logTime}</span>
          <ChevronDown size={14} />
        </button>
        {!choice && (
          <>
            {portion || draft || asLogged ? (
              <span className="drink-portion">
                {asLogged ? 'As logged' : draft ? 'Total entered' : portions}
              </span>
            ) : (
              <button
                type="button"
                role="switch"
                aria-checked={half}
                onClick={() => {
                  setHalf(!half);
                  if (category === 'Recent') setCategory('All');
                  if (category === '≤ 50 mg') resultsRef.current?.scrollTo(0, 0);
                }}
              >
                <span className="picker-switch" aria-hidden="true">
                  {half && <Check size={14} />}
                </span>
                Half servings
              </button>
            )}
            <button type="button" disabled={pending} onClick={() => customize('custom')}>
              <Plus size={17} /> Custom
            </button>
          </>
        )}
      </div>
      {expanded === 'time' && (
        <div id={timeId} className="picker-clock">
          <div className="drink-choices" role="group" aria-label="When">
            {WHEN.map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={when === value}
                onClick={() => {
                  setWhen(value);
                  if (value !== 'pick') {
                    setExpanded(null);
                    timeRef.current?.focus();
                  }
                }}
              >
                {label}
              </button>
            ))}
          </div>
          {when === 'pick' && (
            <DrinkTime
              stamp={stamp}
              max={now}
              onChange={(next) => {
                // A later clock time defaults to yesterday, with the date visible and editable.
                if (next.date !== stamp.date) setPickedDate(true);
                else if (!pickedDate && next.time) {
                  const date = new Date(now);
                  if (next.time > localStamp(now).time) date.setDate(date.getDate() - 1);
                  next.date = logicalDayKey(date.getTime(), 0);
                }
                setStamp(next);
              }}
            />
          )}
        </div>
      )}
    </div>
  );

  return (
    <>
      <DrinkDialog
        title={title}
        pending={pending}
        picker={!choice}
        onClose={onClose}
        onBack={
          choice
            ? () => {
                setChoice(null);
                setExpanded(null);
                setError('');
              }
            : undefined
        }
      >
        {error && (
          <p className="drink-error" role="alert">
            {error}
          </p>
        )}
        {!choice ? (
          <>
            <div className="drink-search">
              <label>
                <Search size={18} />
                <span className="sr-only">Find a drink</span>
                <input
                  ref={searchRef}
                  type="search"
                  placeholder="Search drinks or enter mg"
                  aria-description="Search by drink, portion or total caffeine. Try half a latte or Chai 42 mg."
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  enterKeyHint="search"
                  value={query}
                  maxLength={80}
                  onChange={(e) => enterQuery(e.target.value)}
                  onFocus={() => setExpanded(null)}
                  onKeyDown={(e) => {
                    if (e.nativeEvent.isComposing || pending) return;
                    if (e.key === 'ArrowDown') {
                      e.preventDefault();
                      focusResult(0);
                    }
                    if (e.key !== 'Enter' || !q) return;
                    e.preventDefault();
                    const first = matches[0];
                    if (draft || !first) customize('custom');
                    else if (matches.length > 1) focusResult(0);
                    else if (portion || servingMg(first) < 1 || servingMg(first) > 1000) customize(first);
                    else void pick(first);
                  }}
                />
              </label>
              {query && (
                <button
                  type="button"
                  className="drink-tool"
                  aria-label="Clear search"
                  onClick={() => {
                    enterQuery('');
                    searchRef.current?.focus();
                  }}
                >
                  <X size={17} />
                </button>
              )}
            </div>
            {!q && (
              <>
                <div className="picker-browse">
                  <h3>
                    <button
                      type="button"
                      ref={filterRef}
                      aria-label={'Browse drinks, ' + categoryTitle}
                      aria-expanded={expanded === 'filters'}
                      aria-controls={expanded === 'filters' ? filterId : undefined}
                      onClick={() => setExpanded(expanded === 'filters' ? null : 'filters')}
                    >
                      {categoryTitle}
                      <ChevronDown size={16} />
                    </button>
                  </h3>
                  {!half && recent.length > 0 && (
                    <button type="button" onClick={() => selectCategory(asLogged ? 'All' : 'Recent')}>
                      {asLogged ? 'All drinks' : 'Recent'}
                    </button>
                  )}
                  <button
                    type="button"
                    className="choose-pins"
                    onClick={() => {
                      setExpanded(null);
                      setEditingPins(true);
                    }}
                    disabled={pending}
                  >
                    <Heart size={15} fill={favorites.pins.length ? 'currentColor' : 'none'} /> Favorites
                  </button>
                </div>
                {expanded === 'filters' && (
                  <div className="picker-filters" id={filterId} aria-label="Categories" role="group">
                    {FILTERS.map((title) => (
                      <button
                        key={title}
                        type="button"
                        aria-pressed={browse === title}
                        onClick={() => {
                          selectCategory(title);
                          filterRef.current?.focus();
                        }}
                      >
                        {title}
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
            {/* Keep the controls in the tab order before the long menu. */}
            {timing}
            <div
              className="drink-results"
              ref={resultsRef}
              onKeyDown={(e) => {
                if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
                const buttons = resultButtons();
                const index = buttons.findIndex((b) => b === e.target);
                if (index < 0) return;
                e.preventDefault();
                focusResult(index + (e.key === 'ArrowDown' ? 1 : -1), buttons);
              }}
            >
              <span className="sr-only" role="status">
                {asLogged
                  ? 'Showing your last serving of each drink'
                  : draft
                    ? 'Using the typed total'
                    : mark
                      ? 'Showing ' + portions
                      : 'Showing regular servings'}
              </span>
              <span className="sr-only" role="status">
                {q &&
                  (draft ? 'Review ' + draft.label + ', ' + draft.mg + ' mg' : `${matches.length} results`)}
              </span>
              {asLogged && <p className="drink-note">Past 14 days</p>}
              {repeats.map(({ item, mg, at }) => (
                <button
                  type="button"
                  key={item.id}
                  className="drink-pick drink-repeat"
                  disabled={!canSave}
                  onClick={() => void commit({ ...item, mg })}
                >
                  <DrinkIcon kind={item.kind} id={item.id} />
                  <span className="drink-name">
                    <span className="sr-only">Repeat </span>
                    {item.label}
                    <small>
                      {asLogged ? formatDate(at) + ' · ' + formatTime(at) : 'Last serving'}
                      {note(mg, true)}
                    </small>
                  </span>
                  <span className="drink-mg">
                    {mg} <small>mg</small>
                  </span>
                  <Plus size={17} />
                </button>
              ))}
              {draft && (
                <div className="drink-total">
                  <div className="drink-description">
                    <DrinkIcon />
                    <span className="drink-name">
                      {draft.label}
                      <small>Total caffeine{note(draft.mg)}</small>
                    </span>
                    <span className="drink-mg">
                      {draft.mg} <small>mg</small>
                    </span>
                  </div>
                  <div className="drink-total-actions">
                    <button
                      type="button"
                      className="btn btn--key"
                      disabled={!canSave}
                      onClick={() => void commit({ ...draft, save: false })}
                    >
                      Log once
                    </button>
                    <button
                      type="button"
                      className="btn"
                      disabled={pending}
                      onClick={() => customize('custom')}
                    >
                      Edit or save
                    </button>
                  </div>
                </div>
              )}
              {q && !draft && !matches.length && (
                <div className="drink-no-results">
                  <p>No drinks match “{q}”.</p>
                  <p className="drink-note">Type a total from 1 to 1,000 mg, like “Chai 42 mg”.</p>
                  <button type="button" className="btn" onClick={() => customize('custom')}>
                    Add your own
                  </button>
                </div>
              )}
              {(fullMenu || q || !usual.length ? groups : groups.slice(0, 1)).map(
                ({ title, drinks }) =>
                  drinks.length > 0 && (
                    <section key={title}>
                      {(q || (browse === 'All' && title !== 'Suggested')) && (
                        <div className="drink-results__heading">
                          <h3>{amountOnly ? 'Drinks with ' + draft?.mg + ' mg' : title}</h3>
                          {q && !draft && canSave && (
                            <span className="drink-shortcut">
                              {matches.length > 1 ? (
                                <>
                                  <kbd>↓</kbd> to choose
                                </>
                              ) : (
                                <>
                                  <kbd>Enter</kbd> to {portion ? 'review' : 'log'}
                                </>
                              )}
                            </span>
                          )}
                        </div>
                      )}
                      {title === 'Suggested' && pinNote && (
                        <div className="pin-notice" role="status">
                          {pinNote[0]}
                          {pinNote[1] && (
                            <button
                              type="button"
                              onClick={async () => {
                                const undo = pinNote[1];
                                if (!undo) return;
                                setPinNote(undefined);
                                const problem = await undo.run().catch(() => 'Couldn’t undo this change.');
                                setPinNote([problem || undo.done]);
                              }}
                            >
                              Undo
                            </button>
                          )}
                        </div>
                      )}
                      <ul>
                        {drinks.map((d) => {
                          const amount = servingMg(d);
                          const outside = amount < 1 || amount > 1000;
                          return (
                            <li key={d.id}>
                              <button
                                type="button"
                                className="drink-pick"
                                title={outside ? 'Adjust amount' : 'Log ' + d.label + ' · ' + amount + ' mg'}
                                disabled={!canSave || outside}
                                onClick={() => void pick(d)}
                              >
                                <DrinkIcon kind={d.kind} id={d.id} />
                                <span className="drink-name">
                                  <span className="sr-only">Log </span>
                                  {d.label}
                                  <small>
                                    {mark && d.id === 'espresso' && factor >= 1 ? (
                                      <b>
                                        {factor} {factor === 1 ? 'shot' : 'shots'} × {d.mg} mg
                                      </b>
                                    ) : mark ? (
                                      <>
                                        <b>
                                          {mark} {factor < 1 && 'of '}
                                          {d.mg} mg
                                        </b>
                                        {!d.custom && ' · ' + d.serving}
                                      </>
                                    ) : (
                                      d.serving
                                    )}
                                    {outside ? (
                                      <span className="drink-tag" data-tone="warn">
                                        Adjust amount
                                      </span>
                                    ) : (
                                      note(amount, true)
                                    )}
                                  </small>
                                </span>
                                <span className="drink-mg" data-adjusted={!!mark}>
                                  {amount} <small>mg</small>
                                </span>
                              </button>
                              <button
                                type="button"
                                className="drink-tool"
                                title="Adjust serving"
                                disabled={pending}
                                aria-label={`Adjust serving for ${d.label}`}
                                onClick={() => customize(d)}
                              >
                                <Pencil size={16} />
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    </section>
                  ),
              )}
            </div>
          </>
        ) : (
          <form className="drink-form picker-form" tabIndex={-1} ref={formRef} onSubmit={submit}>
            {preset ? (
              <>
                <div className="drink-description">
                  <DrinkIcon kind={preset.kind} id={preset.id} />
                  <span className="drink-name">
                    {preset.label}
                    <small>
                      {preset.serving} ·{' '}
                      <span className="drink-range">
                        {preset.range ? `${preset.range[0]}–${preset.range[1]} mg` : `${preset.mg} mg`}
                      </span>
                    </small>
                  </span>
                  {onDrinkInfo && !preset.custom && (
                    <button
                      type="button"
                      className="drink-tool"
                      aria-label={`About ${preset.label}`}
                      title="Drink details"
                      onClick={() => onDrinkInfo(preset)}
                    >
                      <Info size={20} />
                    </button>
                  )}
                </div>
                <ServingChoices base={preset.mg} mg={mg} setMg={setMg} />
                {last?.item.id === preset.id && (
                  <button
                    type="button"
                    className="text-btn last-amount"
                    onClick={() => setMg(String(last.mg))}
                  >
                    Use last serving · {last.mg} mg
                  </button>
                )}
              </>
            ) : (
              <label>
                Drink name
                <input
                  required
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    setError('');
                  }}
                  type="text"
                  placeholder="Office coffee"
                  maxLength={60}
                />
              </label>
            )}
            <label>
              Caffeine (mg)
              <input
                required
                type="number"
                inputMode="numeric"
                placeholder="Check the label"
                min={1}
                max={1000}
                value={mg}
                onChange={(e) => setMg(e.target.value)}
              />
            </label>
            {note(Number(mg))}
            <button type="button" className="text-link" onClick={() => setCalculator(true)}>
              <Calculator size={16} /> Calculate from label
            </button>
            {!preset && (
              <label className="drink-save">
                <input
                  type="checkbox"
                  checked={save}
                  onChange={(e) => setSaveChoice(e.target.checked)}
                  disabled={pending}
                />
                Keep in my menu for next time
              </label>
            )}
            {timing}
            <button type="submit" disabled={!canSave} className="btn btn--key">
              {preset ? 'Log drink' : save ? 'Save and log' : 'Log once'}
            </button>
          </form>
        )}
      </DrinkDialog>
      {editingPins && (
        <Favorites
          {...favorites}
          notify={(...note) => {
            selectCategory('All');
            setPinNote(note);
          }}
          close={() => setEditingPins(false)}
        />
      )}
      {calculator && <LabelCalculator apply={setMg} close={() => setCalculator(false)} />}
    </>
  );
}
