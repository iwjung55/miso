import { useState } from 'react';
import { GoalCalendar } from './GoalCalendar';
import { resolveGoalTime } from '../lib/goalTime';
import { duration } from '../lib/compare';
import {
  ArrowUpRight,
  CalendarPlus,
  Check,
  CircleCheck,
  Clock3,
  Copy,
  CalendarDays,
  LockKeyhole,
  Pencil,
  Share2,
} from 'lucide-react';
import { sameGoal, GOAL_LIMITS, type Goal, type Outcome } from '../goals';
import { removeGoal, saveGoal } from '../data/store';
import { localMinute } from '../advice/profile';
import {
  MINUTE,
  formatClockMin,
  formatWeekday,
  minToHHMM,
  hhmmToMin,
  formatTime,
  formatDate,
  logicalDayKey,
  shiftLogicalDay,
} from '../lib/time';
import { Dialog } from './Dialog';
import type { Profile } from '../advice/engine';

export const outcomes: Record<Outcome, string> = {
  complete: 'Done',
  partial: 'Made progress',
  missed: 'Didn’t get to it',
};
export type GoalMode = 'plan' | 'reflect' | 'share' | 'calendar';
export type OpenGoal = (date: number, mode: GoalMode, seed?: string) => void;
interface GoalProps {
  goals: Record<string, Goal>;
  start: number;
  dayStartMin: number;
  bedtimeMin: number;
  open: OpenGoal;
}

export function GoalBanner({
  goals,
  start,
  dayStartMin,
  bedtimeMin,
  open,
  now,
}: { now: number } & GoalProps) {
  const tomorrow = shiftLogicalDay(start, 1, dayStartMin);
  const [next, setNext] = useState(false);
  const date = next ? tomorrow : start;
  const beforeReset = logicalDayKey(now, 0) !== logicalDayKey(start, 0);
  const goal = goals[logicalDayKey(date, dayStartMin)];
  const checked = goal?.outcome;
  const bookmark =
    !goal && goals[logicalDayKey(shiftLogicalDay(date, -1, dayStartMin), dayStartMin)]?.nextStep;
  const block = goal?.hours && resolveGoalTime(date, dayStartMin, bedtimeMin, goal.hours).block;
  const startsLater = block && logicalDayKey(block.start, 0) !== goal?.day;
  const endsLater = block && logicalDayKey(block.end, 0) !== logicalDayKey(block.start, 0);
  const live = block && block.end > now && checked !== 'complete' && checked !== 'missed';
  const countdown = (until: number) => duration(Math.ceil((until - now) / MINUTE) * MINUTE);
  const remaining =
    live && !next
      ? block.start > now
        ? 'Starts in ' + countdown(block.start)
        : countdown(block.end) + ' left'
      : null;
  return (
    <section className="intention">
      <div className="day-switch">
        <button aria-pressed={!next} onClick={() => setNext(false)}>
          <CalendarDays size={16} />
          {formatDate(start)}
        </button>
        <button aria-pressed={next} onClick={() => setNext(true)}>
          {beforeReset ? formatDate(tomorrow) : 'Tomorrow'}
        </button>
      </div>
      {goal && <h2>{goal.title}</h2>}
      {goal?.hours && (
        <div className="goal-hours">
          <button className="schedule" onClick={() => open(date, 'plan')}>
            <Clock3 size={16} />
            <span>
              {startsLater && formatWeekday(block.start) + ' '}
              {formatClockMin(goal.hours.start)} – {endsLater && formatWeekday(block.end) + ' '}
              {formatClockMin(goal.hours.end)}
            </span>
          </button>
          {!block ? (
            <button className="schedule repair-hours" onClick={() => open(date, 'plan')}>
              Review hours
            </button>
          ) : (
            remaining && <span className="time-left">{remaining}</span>
          )}
          {live && (
            <button
              className="icon-button calendar-link"
              aria-label="Save focus time to calendar"
              title="Save focus time to calendar"
              onClick={() => open(date, 'calendar')}
            >
              <CalendarPlus size={17} />
            </button>
          )}
        </div>
      )}
      {goal?.motivation && <p className="reason">{goal.motivation}</p>}
      {beforeReset && (
        <p className="sub">
          {next ? formatDate(tomorrow) + ' starts at ' : 'Your next day starts at '}
          {formatTime(tomorrow)}.
        </p>
      )}
      <div className="goal-actions">
        {goal && !next && (
          <button className="btn btn--key" onClick={() => open(start, 'reflect')}>
            <CircleCheck size={17} />
            {checked ? outcomes[checked] : 'Check in'}
          </button>
        )}
        <button
          className={goal && !next ? 'btn btn--quiet' : 'btn btn--key'}
          onClick={() => open(date, 'plan')}
        >
          <Pencil size={15} />
          {goal ? 'Edit goal' : 'Set a goal'}
        </button>
        {goal && (
          <button
            className="icon-button"
            aria-label="Preview goal sharing"
            title="Preview sharing"
            onClick={() => open(date, 'share')}
          >
            <Share2 size={18} />
          </button>
        )}
      </div>
      {bookmark && (
        <button className="bookmark" onClick={() => open(date, 'plan', bookmark)}>
          <span>Pick up where you left off</span>
          <b>
            {bookmark} <ArrowUpRight size={15} />
          </b>
        </button>
      )}
    </section>
  );
}

export function GoalDialog({
  profile,
  dayKey,
  bedtimeMin,
  mode,
  date,
  goal,
  seed,
  dayStartMin,
  close,
  notify,
}: {
  profile: Profile;
  dayKey: string;
  bedtimeMin: number;
  mode: GoalMode;
  date: number;
  goal?: Goal;
  seed?: string;
  dayStartMin: number;
  close: () => void;
  notify: (s: string) => void;
}) {
  const [original, setOriginal] = useState(goal);
  const [title, setTitle] = useState(goal?.title ?? seed ?? '');
  const [why, setWhy] = useState(goal?.motivation ?? '');
  const [outcome, setOutcome] = useState(goal?.outcome);
  const [nextStep, setNextStep] = useState(goal?.nextStep ?? '');
  const [note, setNote] = useState(goal?.reflection ?? '');
  const [custom, setCustom] = useState(!!goal?.hours);
  const [from, setFrom] = useState(minToHHMM(goal?.hours?.start ?? localMinute(profile.focusStart)));
  const [to, setTo] = useState(minToHHMM(goal?.hours?.end ?? localMinute(profile.focusEnd)));
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [remove, setRemove] = useState(false);
  if (mode === 'calendar' && goal?.hours) {
    const { block } = resolveGoalTime(date, dayStartMin, bedtimeMin, goal.hours);
    return block ? (
      <GoalCalendar block={block} title={goal.title} close={close} />
    ) : (
      <Dialog title="Review your hours" onClose={close}>
        <p>Your schedule changed. Edit this goal to choose new focus hours.</p>
      </Dialog>
    );
  }
  if (mode === 'share' && goal) return <ShareGoal goal={goal} close={close} />;
  const plan = mode === 'plan';
  const changed = !pending && !sameGoal(original, goal);
  const review = (loadSaved: boolean) => {
    if (!plan && goal) setTitle(goal.title);
    if (loadSaved && goal) {
      setTitle(goal.title);
      setWhy(goal.motivation);
      setOutcome(goal.outcome);
      setNote(goal.reflection);
      setNextStep(goal.nextStep ?? '');
      setCustom(!!goal.hours);
      setFrom(minToHHMM(goal.hours?.start ?? localMinute(profile.focusStart)));
      setTo(minToHHMM(goal.hours?.end ?? localMinute(profile.focusEnd)));
    }
    setOriginal(goal);
    setRemove(false);
    setError('');
  };
  const start = hhmmToMin(from),
    end = hhmmToMin(to);
  const hours = custom && start !== null && end !== null ? { start, end } : undefined;
  const schedule = hours && resolveGoalTime(date, dayStartMin, bedtimeMin, hours);
  const block = schedule?.block;
  const save = async () => {
    if (pending || changed) return;
    if (!remove && plan && !title.trim()) return setError('Give your goal a name.');
    if (!remove && plan && custom) {
      if (!hours) return setError('Choose a start and end time.');
      if (schedule?.problem) return setError(schedule.problem);
    }
    setPending(true);
    try {
      const problem = remove
        ? await removeGoal(dayKey, original)
        : await saveGoal(
            dayKey,
            plan ? { title, motivation: why, hours } : { outcome, reflection: note, nextStep },
            original ?? null,
          );
      if (problem) return setError(problem);
      close();
      notify(
        remove ? 'Goal and check-in deleted' : plan ? 'Goal saved for ' + formatDate(date) : 'Check-in saved',
      );
    } catch {
      setError('Couldn’t save this change. Check your device storage and try again.');
    } finally {
      setPending(false);
    }
  };
  return (
    <Dialog title={(plan ? 'Goal for ' : 'Check-in for ') + formatDate(date)} onClose={close} busy={pending}>
      {changed && (
        <section className="revision">
          <p role="alert">
            {goal
              ? 'This day changed in another window. Your draft is still here.'
              : 'This goal was deleted in another window. You can still copy your draft.'}
          </p>
          {goal && (
            <>
              <details>
                <summary>See saved version</summary>
                <strong>{goal.title}</strong>
                {goal.motivation && <p>{goal.motivation}</p>}
                {goal.hours && (
                  <p>
                    {formatClockMin(goal.hours.start)} – {formatClockMin(goal.hours.end)}
                  </p>
                )}
                {goal.outcome && <p>{outcomes[goal.outcome]}</p>}
                {goal.reflection && <p>{goal.reflection}</p>}
                {goal.nextStep && <p>Next step · {goal.nextStep}</p>}
              </details>
              <div className="actions">
                <button type="button" className="btn btn--sm" onClick={() => review(true)}>
                  Load saved version
                </button>
                <button type="button" className="btn btn--sm" onClick={() => review(false)}>
                  Keep my draft
                </button>
              </div>
            </>
          )}
        </section>
      )}
      {remove && !changed ? (
        <>
          <p>Delete this goal, your reason and its check-in? This can’t be undone.</p>
          <div className="actions">
            <button className="btn" onClick={() => setRemove(false)}>
              Keep goal
            </button>
            <button disabled={pending} className="btn btn--danger-solid" onClick={save}>
              Delete goal
            </button>
          </div>
        </>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          {plan ? (
            <>
              <label className="field-label">
                One thing to get done
                <input
                  data-initial-focus
                  name="goal"
                  required
                  autoComplete="off"
                  placeholder="Finish the first draft…"
                  value={title}
                  maxLength={GOAL_LIMITS.title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </label>
              <label className="field-label">
                Why it matters (optional)
                <textarea
                  name="reason"
                  rows={2}
                  placeholder="So I can take the evening off"
                  value={why}
                  maxLength={GOAL_LIMITS.motivation}
                  onChange={(e) => setWhy(e.target.value)}
                />
              </label>
              <label className="toggle">
                <input
                  type="checkbox"
                  checked={custom}
                  onChange={() => {
                    setCustom(!custom);
                    setError('');
                  }}
                />
                Set focus hours for this goal
              </label>
              {custom ? (
                <>
                  <div className="hours">
                    <label>
                      Start
                      <input
                        required
                        type="time"
                        value={from}
                        onChange={(e) => {
                          setFrom(e.target.value);
                          setError('');
                        }}
                      />
                    </label>
                    <label>
                      End
                      <input
                        required
                        type="time"
                        value={to}
                        onChange={(e) => {
                          setTo(e.target.value);
                          setError('');
                        }}
                      />
                    </label>
                  </div>
                  {block && (
                    <p className="sub goal-preview">
                      {duration(block.end - block.start)}
                      {logicalDayKey(block.start, 0) !== dayKey
                        ? ' · Starts ' + formatDate(block.start)
                        : logicalDayKey(block.end, 0) !== dayKey
                          ? ' · Ends ' + formatDate(block.end)
                          : ''}
                      {new Date(block.start).getTimezoneOffset() !== new Date(block.end).getTimezoneOffset()
                        ? ' · Includes a clock change'
                        : ''}
                    </p>
                  )}
                </>
              ) : (
                <p className="sub">
                  Using your usual hours of {formatTime(profile.focusStart)} – {formatTime(profile.focusEnd)}.
                </p>
              )}
            </>
          ) : (
            <>
              <p className="quote">{title}</p>
              <fieldset className="outcomes">
                <legend className="sr-only">Progress</legend>
                {(Object.keys(outcomes) as Outcome[]).map((key) => (
                  <button
                    type="button"
                    key={key}
                    className="btn"
                    aria-pressed={key === outcome}
                    onClick={() => setOutcome(outcome === key ? undefined : key)}
                  >
                    {outcomes[key]}
                  </button>
                ))}
              </fieldset>
              <label className="field-label">
                How did it go?
                <textarea
                  name="note"
                  rows={3}
                  value={note}
                  placeholder="A note for yourself (optional)"
                  maxLength={GOAL_LIMITS.reflection}
                  onChange={(e) => setNote(e.target.value)}
                />
              </label>
              <label className="field-label">
                Next step for {formatDate(shiftLogicalDay(date, 1, dayStartMin))}
                <input
                  type="text"
                  name="nextStep"
                  value={nextStep}
                  maxLength={GOAL_LIMITS.nextStep}
                  placeholder="Optional · Start with the last paragraph"
                  onChange={(e) => setNextStep(e.target.value)}
                />
              </label>
            </>
          )}
          <p className="sub inline">
            <LockKeyhole size={15} />
            Saved on this device and in your backups.
          </p>
          <div className="actions">
            {goal && plan && !changed && (
              <button type="button" className="btn btn--quiet btn--danger" onClick={() => setRemove(true)}>
                Delete…
              </button>
            )}
            <button type="submit" className="btn btn--key" disabled={pending || changed}>
              <Check size={17} />
              {plan ? 'Save goal' : 'Save check-in'}
            </button>
          </div>
        </form>
      )}
      {error && !changed && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </Dialog>
  );
}

function ShareGoal({ goal, close }: { goal: Goal; close: () => void }) {
  const [include, setInclude] = useState(false);
  const [invite, setInvite] = useState(true);
  const [status, setStatus] = useState('');
  const subject = include ? '“' + goal.title + '”' : 'my goal';
  const line =
    goal.outcome === 'complete'
      ? 'I finished ' + subject + '.'
      : goal.outcome === 'partial'
        ? 'I made progress on ' + subject + '.'
        : goal.outcome === 'missed'
          ? 'I didn’t get to ' + subject + '. I’ll try again.'
          : include
            ? 'I’m working on ' + subject + '.'
            : 'I set a goal for the day.';
  const text = line + (invite ? '\nWant to check in together? What’s your goal?' : '');
  const send = async (copy: boolean) => {
    try {
      if (copy) {
        await navigator.clipboard.writeText(text);
        setStatus('Copied.');
      } else {
        await navigator.share({ text });
        setStatus('Share sheet closed.');
      }
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError'))
        setStatus('Select the preview text to copy it manually.');
    }
  };
  return (
    <Dialog title="Share a check-in" onClose={close}>
      <p className="sub">
        Only the text below will be shared. Your notes, caffeine log and schedule stay private.
      </p>
      <p className="quote" key={text}>
        {text}
      </p>
      <label className="toggle">
        <input
          type="checkbox"
          checked={include}
          onChange={() => {
            setInclude(!include);
            setStatus('');
          }}
        />
        Include goal title
      </label>
      <label className="toggle">
        <input
          type="checkbox"
          checked={invite}
          onChange={() => {
            setInvite(!invite);
            setStatus('');
          }}
        />
        Invite a friend to check in
      </label>
      <div className="actions">
        <button className="btn" onClick={() => void send(true)}>
          <Copy size={16} />
          Copy text
        </button>
        {typeof navigator.share === 'function' && (
          <button className="btn btn--key" onClick={() => void send(false)}>
            <Share2 size={16} />
            Share…
          </button>
        )}
      </div>
      <p role="status">{status}</p>
    </Dialog>
  );
}
