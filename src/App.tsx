import { nativeApp } from './lib/platform';
import { sealUrl } from './lib/prints';
import { Visit } from './components/Visit';
import { RestScore } from './components/RestScore';
import type { Scarf } from './lib/miso';
import { SocialAccess, useSocialAccess } from './components/SocialAccess';
import { Circle, useCircle, forgetCircle, Arrival } from './components/Circle';
import { Roam } from './components/Roam';
import { isNotice, Notice } from './components/Notice';
import { Welcome } from './components/Welcome';
import { Swap } from './components/Study';
import { careRun, restWeek, lastNight } from './rest';
import { Etching, MoonPrint, Seal } from './components/Emblem';
import { life } from './lib/care';
import { ClubMiso } from './components/ClubMiso';
import { useHealth } from './health/useHealth';
import { HealthPage, HealthLink } from './components/Health';
import { restResponse } from './health/model';
import { Visitor, TeaBreak, forgetTea } from './components/TeaBreak';
import { Notebook } from './components/Notebook';
import { notebook } from './lib/miso';
import { DrinkShelf } from './components/DrinkShelf';
import { shelfDrinks } from './lib/shelf';
import { resolveGoalTime } from './lib/goalTime';
import { sameGoal, type Goal } from './goals';
import { DrinkInfo } from './components/DrinkInfo';
import { Plus, Settings2, ShieldCheck, X } from 'lucide-react';
import { GoalBanner, GoalDialog, type GoalMode, type OpenGoal } from './components/Goals';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  backupStatus,
  logCaffeine,
  removeCaffeine,
  undoRemove,
  undoCorrection,
  useAppState,
} from './data/store';
import type { CaffeineEntry } from './metrics/caffeine';
import { rankedPicks } from './lib/picks';
import { deriveDay } from './metrics/caffeine/derive';
import { planningDrink } from './lib/servings';
import { DRINKS, type Drink } from './metrics/caffeine/drinks';
import { advise, profileFor, type Option } from './advice/engine';
import { formatDate, dayStartForKey, logicalDayKey, formatTime } from './lib/time';
import { withArticle } from './lib/format';
import { useNow, useRoute } from './lib/hooks';
import { DayCurve } from './components/DayCurve';
import { Morning } from './components/Rest';
import { Comparison } from './components/Suggestion';

import { AddDrinkSheet } from './components/AddDrinkSheet';
import { EditDrinkDialog, TodayLog } from './components/TodayLog';
import { Archive } from './components/Archive';
import { Calibrate, SettingsLink } from './components/Calibrate';

interface Toast {
  id: number;
  message: string;
  /** Show an Undo button that runs the pending undo action. */
  undoable: boolean;
  /** Entry the "Change time" action opens for editing. */
  editId?: string;
}

/** The one action that Undo (toast button, inline row button or Ctrl/Cmd+Z) reverses. */
export interface UndoAction {
  run: () => Promise<void | string | null>;
  /** Confirmation once undone, e.g. "Removed Espresso". */
  done: string;
  at: number;
}

/** Long enough to read and reach by keyboard; paused while hovered or focused. */
const TOAST_MS = 7_000;
/** Ctrl/Cmd+Z keeps working this long after the toast is gone. */
const UNDO_WINDOW_MS = 5 * 60_000;

const isTyping = (el: EventTarget | null) =>
  el instanceof HTMLElement && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName));

// These bindings are constant for the lifetime of the binary. The offline
// build never installs the network hooks, including on an old invite URL.
const useAccess = nativeApp ? () => null : useSocialAccess;
const useFriends = nativeApp ? () => null : useCircle;
export function App() {
  const state = useAppState();
  return <Tracker key={state.eraseGeneration} state={state} />;
}
function Tracker({ state }: { state: ReturnType<typeof useAppState> }) {
  const [goalDialog, setGoalDialog] = useState<{
    mode: GoalMode;
    key: string;
    seed?: string;
    original?: Goal;
  } | null>(null);
  const [info, setInfo] = useState<Drink | null>(null);
  const [comparing, setComparing] = useState<boolean | string | { id: string; half: boolean }>(false);
  const openGoal: OpenGoal = (date, mode, seed) => {
    const key = logicalDayKey(date, state.settings.dayStartMin);
    setGoalDialog({ mode, seed, key, original: state.goals[key] });
  };
  const route = useRoute();
  const teaRoute = route === 'tea' || route.startsWith('tea/');
  const circleOpen = route === 'friends' || route.startsWith('circle/');
  const social = useAccess();
  const connected = !nativeApp && social?.access === 'adult';
  const circle = useFriends(circleOpen, connected);
  const offlineVisit = connected && route === 'visit';
  const friends = route === 'play' || route.startsWith('play/') || route.startsWith('friends/');
  const onVisit = offlineVisit || (nativeApp && (circleOpen || teaRoute || friends || route === 'visit'));
  const teaInvite = route.slice(route.startsWith('play/') ? 5 : friends ? 8 : 4);
  const openTea = () => {
    openBook(null);
    window.location.hash = nativeApp ? '/friends' : '/tea';
  };
  useEffect(() => {
    if (!nativeApp && !teaRoute && state.status === 'ready') forgetTea();
  }, [teaRoute, state.status]);
  const tick = useNow(30_000);
  const now = useMemo(() => Date.now(), [tick, state.entries]);
  const [toast, setToast] = useState<Toast | null>(null);
  const [toastPaused, setToastPaused] = useState(false);
  const [showBook, openBook] = useState<boolean | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const undoRef = useRef<UndoAction | null>(null);

  const { entries, settings } = state;
  const day = useMemo(() => deriveDay(entries, settings, now), [entries, settings, now]);
  const todayKey = logicalDayKey(day.dayStart, settings.dayStartMin);
  const onHealth = route === 'health' || route.startsWith('health?');
  const health = useHealth(state.health, onHealth && state.status === 'ready', now);
  const reading = health.readings[lastNight(now, 0)];
  const memories = useMemo(
    () => notebook(state.goals, state.rest, todayKey, health.readings, state.care),
    [state.goals, state.rest, todayKey, health.readings, state.care],
  );
  const scarf = settings.misoScarf ?? 'Poppy';
  const [trialScarf, pickScarf] = useState<Scarf>();
  useEffect(() => {
    pickScarf(undefined);
  }, [route, settings.acknowledgedAt]);
  // Returning from a direct sleep import can show the diary before setup.
  const openedFromHealth = useRef(onHealth);
  const onboarding =
    route === 'welcome' ||
    (!route &&
      !openedFromHealth.current &&
      !health.enabled &&
      !settings.acknowledgedAt &&
      !entries.length &&
      !memories.length &&
      !Object.keys(state.freeDays).length);
  // Keep targets still while the picker is open.
  const [openedAt, setOpenedAt] = useState<number | null>(null);
  const rankingTime = sheetOpen && openedAt !== null ? openedAt : now;
  const { picks: usual, favorites } = useMemo(
    () => rankedPicks(entries, state.customDrinks, rankingTime, settings.dayStartMin, settings.fixedPicks),
    [entries, state.customDrinks, rankingTime, settings.dayStartMin, settings.fixedPicks],
  );

  const pins = settings.pinnedDrinks ?? [];
  const drinks = shelfDrinks(pins, usual, state.customDrinks);

  // Menu predictions must never change timing scenarios.
  const options = useMemo<Option[]>(() => {
    const light = ['black-tea', 'green-tea'].map((id) => DRINKS.find((d) => d.id === id)!);
    const list: Option[] = [...favorites, ...light].filter(planningDrink).map((d) => ({
      label: d.label.toLowerCase(),
      mg: d.mg,
      drinkId: d.id,
    }));
    list.push({
      label: `half ${withArticle(day.referenceDose.label)}`,
      mg: Math.round(day.referenceDose.mg / 2),
    });
    return list;
  }, [favorites, day.referenceDose]);
  const currentGoal = state.goals[logicalDayKey(now, settings.dayStartMin)];
  const scheduled =
    currentGoal?.hours &&
    resolveGoalTime(day.dayStart, settings.dayStartMin, settings.bedtimeMin, currentGoal.hours).block;
  const hours = scheduled && currentGoal?.hours;
  const plan = useMemo(
    () => (hours ? { ...settings, focusStartMin: hours.start, focusEndMin: hours.end } : settings),
    [settings, hours],
  );
  const invalidHours = Boolean(currentGoal?.hours && !scheduled);
  const closed = invalidHours || currentGoal?.outcome === 'complete' || currentGoal?.outcome === 'missed';
  const advice = useMemo(
    () => advise(entries, plan, day, closed ? [] : options),
    [entries, plan, day, options, closed],
  );

  const showToast = useCallback((message: string, undo?: Omit<UndoAction, 'at'>, editId?: string) => {
    if (undo) undoRef.current = { ...undo, at: Date.now() };
    else undoRef.current = null;
    setToastPaused(false);
    setToast({ id: Date.now(), message, undoable: Boolean(undo), editId });
  }, []);

  useEffect(() => {
    if (state.eraseGeneration > 0) {
      if (!nativeApp) {
        forgetTea(true);
        forgetCircle();
      }
      showToast(nativeApp ? 'Demi data erased from this iPhone' : 'All data erased from this browser');
    }
  }, [state.eraseGeneration, showToast]);

  const runUndo = useCallback(async () => {
    const u = undoRef.current;
    if (!u) return;
    if (Date.now() - u.at > UNDO_WINDOW_MS) {
      showToast('The undo window has closed.');
      return;
    }
    undoRef.current = null;
    const problem = await u.run().catch(() => 'Couldn’t undo this change.');
    // A newer action might already own the toast while storage was busy.
    if (!undoRef.current) showToast(problem || u.done);
  }, [showToast]);

  // Toast timer, paused while the pointer or focus is on it.
  useEffect(() => {
    if (!toast || toastPaused) return;
    const id = window.setTimeout(() => setToast(null), TOAST_MS);
    return () => window.clearTimeout(id);
  }, [toast, toastPaused]);

  // Keyboard: A opens the drink sheet; Ctrl/Cmd+Z undoes the last log, delete or settings change.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector('.first-run, .notice-page')) return;
      if (isTyping(e.target) || e.repeat || sheetOpen || document.querySelector('dialog[open]')) return;
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === 'z' && undoRef.current) {
        e.preventDefault();
        void runUndo();
      } else if (!e.metaKey && !e.ctrlKey && !e.altKey && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        setOpenedAt(Date.now());
        setSheetOpen(true);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [runUndo, sheetOpen]);

  const onLogged = useCallback(
    (entry: CaffeineEntry) => {
      showToast(
        `Logged ${entry.data.label} · ${entry.value} mg${Math.abs(entry.startAt - Date.now()) > 2 * 60_000 ? ` at ${formatTime(entry.startAt)}` : ''}`,
        { run: () => removeCaffeine(entry, false), done: `Removed ${entry.data.label}` },
        entry.id,
      );
    },
    [showToast],
  );

  const logDrink = useCallback(
    async (label: string, mg: number, at: number, drinkId?: string, saveCustom = false) => {
      const result = await logCaffeine({ label, mg, at, drinkId, saveCustom }).catch(() => ({
        error: 'Couldn’t save. Check available storage.',
        entry: undefined,
      }));
      if (result.entry) onLogged(result.entry);
      else showToast(result.error);
      return result.error ?? null;
    },
    [onLogged, showToast],
  );

  const onPick = useCallback((d: Drink, at: number) => logDrink(d.label, d.mg, at, d.id), [logDrink]);

  const onAddCustom = useCallback(
    (label: string, mg: number, at: number, save: boolean) => logDrink(label, mg, at, undefined, save),
    [logDrink],
  );

  const onUndoLog = useCallback(
    (entry: CaffeineEntry) => {
      void removeCaffeine(entry, false)
        .then((problem) => {
          showToast(problem ?? 'Removed ' + entry.data.label);
        })
        .catch(() => showToast('Couldn’t remove this drink. Check your storage and try again.'));
    },
    [showToast],
  );

  const onRemoved = useCallback(
    (entry: CaffeineEntry) => {
      showToast(`Deleted ${entry.data.label} · ${formatTime(entry.startAt)}`, {
        run: () => undoRemove(entry),
        done: `Restored ${entry.data.label}`,
      });
    },
    [showToast],
  );

  const changeTime = (id: string) => {
    setToast(null);
    setEditingId(id);
  };
  const onSettings = route.startsWith('calibrate');
  const science = route === 'science';
  const hour = new Date(now).getHours();
  const night = hour < 6 || hour >= 19;
  const history = route === 'patterns';
  const week = restWeek(state.rest, now, settings.dayStartMin);
  const manualSleep =
    !health.enabled && !reading && !health.providers.some((source) => health[source].pending);
  // A legacy two-person game can only use explicitly shared manual ratings.
  const diary = careRun(state.rest, now, settings.dayStartMin);
  const care = health.enabled
    ? careRun({ ...state.rest, ...health.readings }, now, reading ? 0 : settings.dayStartMin)
    : diary;
  const companion = useMemo(
    () => life(state.care, { ...state.rest, ...health.readings }, now, settings.dayStartMin),
    [state.care, state.rest, health.readings, now, settings.dayStartMin],
  );
  const wired = day.todayTotal > advice.profile.maxDailyMg;
  const restless = day.activeAtBedtime > settings.bedtimeTargetMg && now < day.bedtime;
  const response = reading
    ? restResponse(reading)
    : health.enabled
      ? 'Cozy'
      : week.days.at(-1)?.rating === 'tired' || care.paused || (week.score ?? 50) < 40
        ? 'Napping'
        : (week.score ?? 50) >= 75
          ? 'Playful'
          : 'Cozy';
  const sleepy = response === 'Napping';
  const mood = wired ? (sleepy ? 'Tired & wired' : 'Wired') : restless && !sleepy ? 'Restless' : response;
  const forecast = { day, settings, advice };
  const log = { now, onRemoved, onLogged, onUndoLog, editingId, onEditingChange: setEditingId };
  const add = () => {
    setOpenedAt(Date.now());
    setSheetOpen(true);
  };
  const backup = backupStatus(state, now) === 'needs-backup';
  useEffect(() => {
    setSheetOpen(false);
    setComparing(false);
    openBook(null);
    setInfo(null);
    setEditingId(null);
    setGoalDialog(null);
  }, [route]);
  const goal = goalDialog ? state.goals[goalDialog.key] : undefined;
  const goalDate = goalDialog ? dayStartForKey(goalDialog.key, settings.dayStartMin) : day.dayStart;
  const outdated =
    (goalDialog?.mode === 'share' || goalDialog?.mode === 'calendar') && !sameGoal(goalDialog.original, goal);
  useEffect(() => {
    if (outdated) {
      setGoalDialog(null);
      showToast('Goal changed. Open it again to see the latest version.');
    }
  }, [outdated, showToast]);
  if (isNotice(route)) return <Notice route={route} />;
  if (state.status === 'loading')
    return (
      <main className="ink-load" role="status" aria-label="Opening Demi">
        <img src={sealUrl} alt="" width="68" />
        Demi
      </main>
    );
  if (onboarding && state.status === 'ready') {
    return (
      <main className="first-run" id="content">
        <Welcome chosen={trialScarf ?? scarf} pick={pickScarf} />
      </main>
    );
  }
  return (
    <div className="shell" data-home={!history && !science && !onSettings && !onHealth}>
      <a
        className="skip"
        href="#content"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById('content')?.focus();
        }}
      >
        Skip to content
      </a>
      <header className="dock">
        <nav aria-label="Main">
          <a
            href="#/"
            aria-current={
              !history && !science && !onSettings && !onHealth && !onVisit && !circleOpen ? 'page' : undefined
            }
          >
            <Etching name="today" />
            Today
          </a>
          <a href="#/science" aria-current={science ? 'page' : undefined}>
            <Etching name="science" />
            Science
          </a>
          <a href="#/patterns" aria-current={history ? 'page' : undefined}>
            <Etching name="patterns" />
            Patterns
          </a>
          <a href="#/friends" aria-label="Friends" aria-current={circleOpen || onVisit ? 'page' : undefined}>
            <Etching name="friends" />
            Friends
            {connected && circle?.notice && <i />}
          </a>
        </nav>
        <button
          className="add-round"
          aria-label="Log drink"
          onClick={add}
          disabled={state.status !== 'ready'}
          aria-keyshortcuts="a"
        >
          <Plus size={24} />
          <span>Log drink</span>
        </button>
      </header>
      <div className="mast" role="navigation" aria-label="Demi">
        <a href="#/" className="brand">
          <span>Demi</span>
          <Seal />
        </a>
        <a
          href="#/calibrate"
          aria-label={backup ? 'Settings, backup recommended' : 'Settings'}
          aria-current={onSettings ? 'page' : undefined}
        >
          <Settings2 size={20} />
          {backup && <i />}
        </a>
      </div>
      <main id="content" tabIndex={-1}>
        {state.status === 'error' ? (
          <div role="alert">
            <h1>Storage unavailable</h1>
            <p>{state.error}</p>
            <button className="btn" onClick={() => window.location.reload()}>
              Reload
            </button>
          </div>
        ) : onVisit ? (
          <Visit scarf={scarf} />
        ) : onHealth ? (
          <HealthPage health={health} now={now} failed={route === 'health?whoop=error'} />
        ) : onSettings ? (
          <Calibrate
            {...forecast}
            override={Boolean(hours)}
            advice={hours ? advise(entries, settings, day, options) : advice}
            entries={entries}
            customDrinks={state.customDrinks}
            persisted={state.persisted}
            section={route.split('/')[1]}
            onToast={showToast}
          />
        ) : history ? (
          <Archive
            health={health}
            entries={entries}
            settings={settings}
            now={now}
            goals={state.goals}
            open={openGoal}
            log={log}
          />
        ) : science ? (
          <div className="atlas">
            <h1>Science</h1>
            <DayCurve
              scheduled={scheduled}
              key={'curve-' + day.dayStart + '-' + day.todayEntries.at(-1)?.id}
              {...forecast}
              onReplay={() => setToast(null)}
              examples={drinks}
              onCompare={(id) => setComparing(id || true)}
            />
            <Swap {...forecast} custom={state.customDrinks} usual={drinks} info={setInfo} />
          </div>
        ) : (
          <>
            <ClubMiso
              visits={
                !friends &&
                !teaRoute &&
                !circleOpen &&
                connected &&
                circle && (
                  <>
                    <Arrival state={circle} />
                    <Visitor scarf={scarf} />
                  </>
                )
              }
              key={route}
              mood={mood}
              care={companion}
              night={night}
              done={currentGoal?.outcome === 'complete'}
              book={openBook}
              scarf={scarf}
              tea={openTea}
            />
            <div className="journal-today">
              <DrinkShelf
                {...forecast}
                compare={(id, half) => setComparing({ id, half })}
                drinks={drinks}
                custom={state.customDrinks}
                onPick={onPick}
                closed={!!closed}
              />
              {day.todayEntries.length > 0 && (
                <section className="panel log-wrap">
                  <TodayLog {...log} entries={day.todayEntries} onAdd={add} />
                </section>
              )}
              <div className="sleep-check">
                <MoonPrint />
                {manualSleep && <Morning entries={entries} settings={settings} now={now} />}
                <HealthLink health={health} night={reading} />
                {manualSleep && <RestScore score={week.score} count={week.count} enabled={false} />}
              </div>
              <GoalBanner
                key={day.dayStart}
                start={day.dayStart}
                now={now}
                goals={state.goals}
                dayStartMin={settings.dayStartMin}
                bedtimeMin={settings.bedtimeMin}
                open={openGoal}
              />
            </div>
          </>
        )}
      </main>
      {state.status === 'ready' && (
        <>
          {(onSettings || (backup && !history && !science && !onHealth && !onVisit)) && (
            <footer>
              <SettingsLink className="inline" to="data">
                <ShieldCheck size={16} />
                {backup ? 'Back up your data' : nativeApp ? 'Saved on this iPhone' : 'Saved in this browser'}
              </SettingsLink>
              {onSettings && (
                <>
                  <SettingsLink to="evidence">Estimates for adults 18+ · How it works</SettingsLink>
                  <a href="#/welcome" aria-label="Watch intro">
                    Watch intro
                  </a>
                </>
              )}
            </footer>
          )}
          <Roam scarf={scarf} sleepy={sleepy} />
          {!nativeApp && social && !connected && (circleOpen || teaRoute || friends || route === 'visit') && (
            <SocialAccess {...social} />
          )}
          {connected && circle && circleOpen && (
            <Circle
              key={route}
              initial={scarf}
              state={circle}
              invite={route.slice(7)}
              close={() => location.replace('#/')}
            />
          )}
          {connected && (teaRoute || friends) && (
            <TeaBreak
              checked={diary.done}
              key={route}
              club={friends}
              score={week.score}
              count={week.count}
              invite={teaInvite}
              scarf={scarf}
              close={() => window.location.replace('#/')}
            />
          )}
          {showBook !== null && (
            <Notebook
              tea={openTea}
              care={companion}
              pages={memories}
              reading={reading}
              mood={mood}
              scarf={scarf}
              night={showBook}
              close={() => openBook(null)}
            />
          )}
          {goalDialog && !outdated && (
            <GoalDialog
              profile={profileFor(entries, settings, { dayStart: goalDate })}
              bedtimeMin={settings.bedtimeMin}
              date={goalDate}
              dayKey={goalDialog.key}
              mode={goalDialog.mode}
              seed={goalDialog.seed}
              goal={goal}
              dayStartMin={settings.dayStartMin}
              close={() => setGoalDialog(null)}
              notify={showToast}
            />
          )}
          {comparing && (
            <Comparison
              onDrinkInfo={setInfo}
              {...forecast}
              explore={() => advise(entries, plan, day, closed ? [] : options, true)}
              closed={closed}
              invalidHours={invalidHours}
              initialDrink={
                typeof comparing === 'object'
                  ? comparing.id
                  : typeof comparing === 'string'
                    ? comparing
                    : undefined
              }
              initialHalf={typeof comparing === 'object' && comparing.half}
              usual={drinks}
              custom={state.customDrinks}
              close={() => setComparing(false)}
            />
          )}
          <EditDrinkDialog
            entries={entries}
            {...log}
            dayStartMin={settings.dayStartMin}
            onSaved={(original, corrected) => {
              const date = logicalDayKey(corrected.startAt, settings.dayStartMin);
              const moved = date !== logicalDayKey(original.startAt, settings.dayStartMin);
              showToast(
                moved
                  ? 'Moved ' +
                      corrected.data.label +
                      ' to ' +
                      formatDate(dayStartForKey(date, settings.dayStartMin))
                  : 'Updated ' + corrected.data.label + ' · ' + corrected.value + ' mg',
                {
                  run: () => undoCorrection(original, corrected),
                  done: 'Restored ' + original.data.label + ' · ' + original.value + ' mg',
                },
              );
            }}
          />
          <AddDrinkSheet
            favorites={{ pins, drinks, custom: state.customDrinks }}
            entries={entries}
            onDrinkInfo={setInfo}
            open={sheetOpen}
            onClose={() => setSheetOpen(false)}
            usual={drinks}
            customDrinks={state.customDrinks}
            {...forecast}
            onPick={onPick}
            onAddCustom={onAddCustom}
          />
          {info && <DrinkInfo settings={settings} drink={info} close={() => setInfo(null)} />}
        </>
      )}
      {toast && (
        <div
          className="snackbar"
          role="status"
          key={toast.id}
          onPointerEnter={() => setToastPaused(true)}
          onPointerLeave={() => setToastPaused(false)}
          onFocus={() => setToastPaused(true)}
          onBlur={() => setToastPaused(false)}
        >
          <span>{toast.message}</span>
          <button className="icon-button" aria-label="Dismiss" onClick={() => setToast(null)}>
            <X size={17} />
          </button>
          {toast.editId && (
            <button className="btn btn--sm" type="button" onClick={() => changeTime(toast.editId!)}>
              Change time
            </button>
          )}
          {toast.undoable && (
            <button
              className="btn btn--sm"
              type="button"
              aria-keyshortcuts="Control+Z Meta+Z"
              onClick={() => {
                void runUndo();
                document.getElementById('today-log-title')?.focus({ preventScroll: true });
              }}
            >
              Undo
            </button>
          )}
        </div>
      )}
    </div>
  );
}
