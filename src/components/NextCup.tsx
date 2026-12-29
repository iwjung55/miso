import { ChevronRight, Coffee, MoonStar, Timer } from 'lucide-react';
import { nextCup, type CupPlan } from '../advice/nextCup';
import { formatTime } from '../lib/time';
import type { Drink } from '../metrics/caffeine/drinks';
import { latestDoseTime, timeToPeakMs } from '../metrics/caffeine/model';
import type { Forecast } from './RecorderChart';
import { referencePreviewId } from './Suggestion';
import './next-cup.css';

// The hands mirror the local time in the text, including half-hour offsets.
function CutoffClock({ at }: { at: number }) {
  const date = new Date(at);
  const minutes = date.getMinutes();
  const hour = (date.getHours() % 12) * 30 + minutes / 2;
  return (
    <svg aria-hidden="true" viewBox="0 0 36 36" fill="none" stroke="currentColor" strokeLinecap="round">
      <circle cx="18" cy="18" r="15" opacity=".24" strokeWidth="2" />
      <circle cx="18" cy="18" r="15" pathLength="60" strokeDasharray=".2 4.8" strokeWidth="2" />
      <path d="M18 18V11" strokeWidth="2.5" transform={`rotate(${hour} 18 18)`} />
      <path d="M18 18V7" strokeWidth="1.6" transform={`rotate(${minutes * 6} 18 18)`} />
      <circle cx="18" cy="18" r="1.5" fill="currentColor" />
    </svg>
  );
}

function coaching(plan: CupPlan, { day, settings, advice }: Forecast) {
  const { mg } = day.referenceDose;
  switch (plan.kind) {
    case 'open':
      return {
        icon: <CutoffClock at={plan.latestAt} />,
        title: (
          <>
            Estimated cutoff <em>{formatTime(plan.latestAt)}</em>
          </>
        ),
        detail: `With ${mg} mg now, ≈${Math.round(plan.ifNowAtBedtime)} mg at bedtime`,
      };
    case 'wait': {
      const why = {
        rising: 'Caffeine still rising',
        gap: 'Recent drink',
        jitters: 'High projected peak',
      }[plan.reason];
      return {
        icon: <Timer />,
        title: 'Go caffeine-free for now',
        detail: `${why} · Recheck at ${formatTime(plan.readyAt)}`,
      };
    }
    case 'closed':
      return { icon: <MoonStar />, title: 'Cup planning paused', detail: 'Review today’s caffeine curve' };
    case 'past-bedtime':
      return {
        icon: <MoonStar />,
        title: 'Keep it caffeine-free',
        detail: `Your planned bedtime was ${formatTime(day.bedtime)}`,
      };
    case 'blocked': {
      const { maxDoseMg, maxDailyMg } = advice.profile;
      const pause = { icon: <MoonStar />, title: 'Keep it caffeine-free' };
      // A smaller serving won't resolve an exhausted daily budget or a
      // post-bedtime peak, even if the serving limit was checked first.
      if (day.todayTotal >= maxDailyMg) {
        const detail =
          maxDailyMg === 0
            ? 'Your daily limit is set to 0 mg'
            : `Daily limit reached · ${day.todayTotal} of ${maxDailyMg} mg`;
        return { ...pause, detail };
      }
      if (day.now + timeToPeakMs(day.params) > day.bedtime)
        return { ...pause, detail: 'Another dose would peak after bedtime' };
      if (settings.bedtimeTargetMg === 0) return { ...pause, detail: 'Your bedtime target is set to 0 mg' };
      if (day.activeAtBedtime >= settings.bedtimeTargetMg)
        return { ...pause, detail: `Already at or above your ${settings.bedtimeTargetMg} mg bedtime target` };
      if (plan.reason === 'dose') {
        return {
          icon: <Coffee />,
          title: 'Compare a smaller serving',
          detail: `${mg} mg exceeds the ${maxDoseMg} mg serving limit`,
        };
      }
      const detail = {
        sleep:
          plan.ifNowAtBedtime > settings.bedtimeTargetMg
            ? `${mg} mg would exceed your ${settings.bedtimeTargetMg} mg bedtime target`
            : `Too little time for another ${mg} mg before bed`,
        daily: `${mg} mg would exceed your ${maxDailyMg} mg daily limit`,
        jitters: `${mg} mg would peak above your modeled range`,
        gap: 'Too soon after your last drink',
      }[plan.reason];
      return { ...pause, detail };
    }
  }
}

export function NextCup(
  props: { usual: Drink[]; serving?: Drink; preview: (id: string) => void; closed: boolean } & Forecast,
) {
  const { advice, settings, closed, usual, preview, serving } = props;
  const current = props.day;
  // An explicit serving preview temporarily replaces the usual cup.
  const day = serving
    ? {
        ...current,
        referenceDose: serving,
        cutoff: latestDoseTime(
          current.doses,
          current.now,
          current.bedtime,
          serving.mg,
          settings.bedtimeTargetMg,
          current.params,
        ),
      }
    : current;
  const plan = nextCup(day, advice, settings, closed);
  const { icon, title, detail } = coaching(plan, { day, settings, advice });
  const review = plan.kind === 'closed' || plan.kind === 'past-bedtime';
  const content = (
    <>
      <span className="plan-icon" aria-hidden="true">
        {icon}
      </span>
      <span className="plan-copy">
        <b>{title}</b>
        <small>{detail}</small>
      </span>
      <span className="plan-action">{review ? 'Forecast' : 'Compare'}</span>
      <ChevronRight aria-hidden="true" />
    </>
  );
  if (review)
    return (
      <a className="next-cup cup-plan" href="#/science">
        {content}
      </a>
    );
  return (
    <button
      type="button"
      className="next-cup cup-plan"
      aria-haspopup="dialog"
      onClick={() => preview(serving?.id ?? referencePreviewId(day.referenceDose, usual))}
    >
      {content}
    </button>
  );
}
