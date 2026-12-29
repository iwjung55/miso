import type { life } from '../lib/care';
import { RoamSwitch } from './Roam';
import { useState, useRef, useEffect } from 'react';
import { BookOpen, Coffee, Check, ChevronLeft, ChevronRight, Mail } from 'lucide-react';
import { updateSettings } from '../data/store';
import { chapter, nextChapter, scarves, type Memory, type Scarf } from '../lib/miso';
import { Miso } from './Miso';
import { Postcard } from './Postcard';
import { Dialog } from './Dialog';
import { duration, names, restResponse, type Reading } from '../health/model';

const date = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
const nights = { rested: 'Rested', tired: 'Tired', 'so-so': 'So-so' };
const outcomes = { complete: 'Finished', partial: 'Made progress', missed: 'Set aside' };

export function Notebook({
  care,
  tea,
  pages,
  reading,
  mood,
  scarf,
  night,
  close,
}: {
  care: ReturnType<typeof life>;
  tea: () => void;
  pages: Memory[];
  reading?: Reading;
  mood: string;
  scarf: Scarf;
  night: boolean;
  close: () => void;
}) {
  const [card, setCard] = useState(false);
  const back = useRef<HTMLButtonElement>(null);
  const compose = useRef<HTMLButtonElement>(null);
  const viewed = useRef(false);
  useEffect(() => {
    if (card) {
      back.current?.focus();
      viewed.current = true;
    } else if (viewed.current) compose.current?.focus({ preventScroll: true });
  }, [card]);
  const [saving, busy] = useState(false);
  const [error, warn] = useState('');
  const [selected, select] = useState<string>();
  const days = pages.length;
  const index = selected ? pages.findIndex((p) => p.day === selected) : -1;
  const position = index < 0 ? days - 1 : index;
  const page = pages[position];
  const gardenDays = pages.slice(0, position + 1).filter((p) => p.care).length;
  const stage = chapter(gardenDays);
  const moments = [
    page?.care?.feed && 'Fed Miso',
    page?.care?.pet && 'Ear scratches',
    page?.care?.play && 'Played with yarn',
  ].filter(Boolean);
  const milestone = nextChapter(care.days);
  const current = page?.reading;
  const reaction = current && current !== reading ? restResponse(current) : mood;
  const resting = reaction === 'Napping' || reaction === 'Tired & wired';
  const playful = reaction === 'Playful';
  const synced = pages.some((p) => p.reading);
  const dress = async (color: Scarf) => {
    busy(true);
    warn('');
    try {
      await updateSettings({ misoScarf: color });
    } catch {
      warn('Couldn’t save this scarf. Please try again.');
    } finally {
      busy(false);
    }
  };
  return (
    <Dialog title={card ? 'A postcard for a friend' : 'Miso’s notebook'} onClose={close}>
      {card ? (
        <>
          <button className="back-book text-btn" ref={back} onClick={() => setCard(false)}>
            <ChevronLeft size={16} />
            Notebook
          </button>
          <Postcard moon={night} scarf={scarf} pet={{ days: care.days, fed: !!care.today.feed }} />
        </>
      ) : (
        <div className="notebook">
          <div className="miso-land" data-night={night}>
            <Miso
              days={gardenDays}
              scarf={scarf}
              done={page?.goal?.outcome === 'complete'}
              night={night}
              energy={current ? (resting ? 'resting' : playful ? 'playful' : 'calm') : undefined}
              wired={!!current && reaction === 'Wired'}
              restless={!!current && reaction === 'Restless'}
            />
          </div>
          {current && (
            <div className="book-sleep">
              <b>
                {resting
                  ? 'Miso is taking it slow.'
                  : playful
                    ? 'Miso is ready for a game.'
                    : reaction === 'Cozy'
                      ? 'Miso is keeping you company.'
                      : 'Miso is a little restless.'}
              </b>
              <span>
                {names[current.source]} · {duration(current.asleepMin)} asleep · {current.score}/100
              </span>
            </div>
          )}
          <div className="scarf-row" role="group" aria-label="Choose Miso’s scarf">
            <span>Scarf</span>
            {(Object.keys(scarves) as Scarf[]).map((color) => (
              <button
                key={color}
                disabled={saving}
                title={color}
                aria-label={color + ' scarf'}
                aria-pressed={scarf === color}
                onClick={() => dress(color)}
              >
                <span style={{ background: scarves[color] }}>
                  {scarf === color && <Check size={16} strokeWidth={3} />}
                </span>
              </button>
            ))}
          </div>
          {error && <p role="alert">{error}</p>}
          <div className="care-record">
            <b>
              {care.hearts} of 3 hearts · {care.days} {care.days === 1 ? 'day' : 'days'} of care
            </b>
            <p>
              Feed, pet and play for one heart each per day. A sleep check-in counts too, however you slept.
              One heart fades each morning. If he runs out, give Miso a little care to wake him up.
            </p>
            <p>
              {milestone
                ? 'On day ' + milestone.days + ', Miso gets ' + chapter(care.days).change + '.'
                : 'A little bird has made your garden home.'}
            </p>
          </div>
          <RoamSwitch />
          <div className="book-page">
            {page ? (
              <div className="turn-page">
                <button
                  aria-label="Earlier memory"
                  disabled={!position}
                  onClick={() => select(pages[position - 1]!.day)}
                >
                  <ChevronLeft size={19} />
                </button>
                <b>{date.format(new Date(page.day + 'T12:00:00'))}</b>
                <button
                  aria-label="Later memory"
                  disabled={position === days - 1}
                  onClick={() => select(pages[position + 1]!.day)}
                >
                  <ChevronRight size={19} />
                </button>
              </div>
            ) : null}
            <div aria-live="polite">
              <h3>
                {page
                  ? page.goal
                    ? page.goal.title || 'Goal check-in'
                    : current
                      ? 'A night with Miso'
                      : page.rest
                        ? 'A sleep check-in'
                        : 'A day with Miso'
                  : 'A new kitten'}
              </h3>
              {(page?.goal || page?.rest || page?.care) && (
                <p>
                  {[
                    page.goal?.outcome ? outcomes[page.goal.outcome] : page.goal ? 'Goal set' : '',
                    page.rest ? 'Next morning: ' + nights[page.rest.rating] : '',
                    ...moments,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              )}
              <p className="page-caption">
                <BookOpen size={16} />
                {page ? 'Day ' + (position + 1) + ' together · ' + stage.name : 'Our first page is blank'}
              </p>
            </div>
          </div>
          <p className="sub">
            {synced
              ? 'Imported nights appear only while connected. Your days with Miso stay on this device.'
              : !days
                ? 'Feed Miso, scratch his ears or play to make your first memory.'
                : 'One page for each day with Miso, a goal or a sleep record.'}
          </p>
          <div className="book-invites">
            <button className="btn btn--key" onClick={tea}>
              <Coffee size={17} />
              Tea for two
            </button>
            <button ref={compose} className="btn" onClick={() => setCard(true)}>
              <Mail size={18} />
              Make a postcard
            </button>
          </div>
        </div>
      )}
    </Dialog>
  );
}
