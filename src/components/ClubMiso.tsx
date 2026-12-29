import { BookOpen, ChevronRight, Send, Share, Hand } from 'lucide-react';
import { Etching } from './Emblem';
import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import type { Point, Pose } from '../lib/catMotion';
import { chapter, type Scarf } from '../lib/miso';
import { type CareAction, type life } from '../lib/care';
import { tendMiso } from '../data/store';
import { CompanionScene, heart } from './CompanionScene';
import { Dialog } from './Dialog';
import { Postcard } from './Postcard';

const words = {
  feed: ['Feed Miso', 'His bowl is empty. Tap it to feed him.', 'Miso saved a bite for later.'],
  pet: ['Give him a scratch', 'He likes a scratch just behind the ears.', 'Miso purrs.'],
  play: ['Play with yarn', 'Drag the yarn just past his paws.', 'Miso caught the yarn!'],
} as const;

function position(event: PointerEvent) {
  const rect = event.currentTarget.closest('.pet-stage')!.getBoundingClientRect();
  return {
    x: Math.max(26, Math.min(434, (460 * (event.clientX - rect.left)) / rect.width)),
    y: Math.max(25, Math.min(251, (283 * (event.clientY - rect.top)) / rect.height)),
  };
}

export function ClubMiso({
  mood,
  care,
  done,
  book,
  scarf,
  night,
  tea,
  visits,
}: {
  visits?: ReactNode;
  mood: string;
  care: ReturnType<typeof life>;
  done: boolean;
  book: () => void;
  scarf: Scarf;
  night: boolean;
  tea: () => void;
}) {
  // Changing the artwork is local to this visit. Actual sleep and care
  // still follow the diary, even if someone taps the moon at midnight.
  const [alternate, setAlternate] = useState(false);
  useEffect(() => setAlternate(false), [night]);
  const moon = night !== alternate;
  const [yarn, setYarn] = useState<Point>();
  const [target, look] = useState<Point>();
  const [scratch, rub] = useState(false);
  const [sharing, share] = useState(false);
  const [reaction, react] = useState<{ action: CareAction; id: number }>();
  const [problem, setProblem] = useState('');
  // A double tap on the bowl cannot cancel an ear scratch while the feed saves.
  const pending = useRef(new Set<CareAction>());
  const { streak, days, today, hearts, next } = care;
  const asleep = !yarn && (mood === 'Napping' || mood === 'Tired & wired' || hearts === 0 || (night && !next));
  const wired = mood.toLowerCase().includes('wired') || mood === 'Restless';
  const action = reaction?.action;
  function currentPose(): Pose {
    if (scratch) return 'purring';
    if (yarn) return 'waving';
    if (action === 'pet') return 'purring';
    if (action === 'play') return 'waving';
    if (action === 'feed') return 'watching';
    if (asleep) return 'dozing';
    if (wired) return 'startled';
    return mood === 'Playful' || next === 'play' ? 'waving' : 'sitting';
  }
  useEffect(() => {
    if (!reaction) return;
    const timeout = setTimeout(() => react(undefined), 1800);
    return () => clearTimeout(timeout);
  }, [reaction]);
  async function tend(which: CareAction) {
    if (pending.current.has(which)) return;
    pending.current.add(which);
    setProblem('');
    try {
      if (!today[which]) await tendMiso(which);
      react({ action: which, id: performance.now() });
    } catch {
      setProblem('Couldn’t save that. Try again.');
    } finally {
      pending.current.delete(which);
    }
  }
  // A touch drag can finish without a click. Commit only the captured pointer
  // on release. detail === 0 keeps keyboard and assistive activations working.
  function release(event: PointerEvent<HTMLButtonElement>, action: CareAction) {
    if (!event.isPrimary || event.button !== 0 || !event.currentTarget.hasPointerCapture(event.pointerId))
      return;
    if (action === 'pet') rub(false);
    else setYarn(undefined);
    void tend(action);
  }
  const hint = !hearts
    ? 'Wake Miso up.'
    : wired
      ? 'Miso’s still feeling the caffeine.'
      : asleep
        ? 'Miso’s ready for a quiet night.'
        : next
          ? words[next][1]
          : 'All cared for. Who should he visit today?';
  return (
    <section
      className="pet-home club-miso"
      data-mood={mood}
      data-night={night}
      data-moon={moon}
      aria-label="Care for Miso"
    >
      <div className="woodblock">
        <button
          className="change-light"
          aria-label={moon ? 'Show the sun over the waves' : 'Show the moon over the waves'}
          title={moon ? 'Sunrise' : 'Moonrise'}
          onClick={() => setAlternate((value) => !value)}
        />

        <div
          className="pet-stage"
          data-action={action}
          onPointerMove={(event) => {
            if (!event.isPrimary || yarn) return;
            look(position(event));
          }}
          onPointerLeave={() => look(undefined)}
          onPointerCancel={() => look(undefined)}
          onPointerUp={(event) => {
            if (event.pointerType !== 'mouse') look(undefined);
          }}
        >
          <CompanionScene
            started={reaction?.id}
            target={action === 'play' ? undefined : target}
            scratch={scratch}
            days={days}
            fed={!!today.feed}
            pose={currentPose()}
            scarf={scarf}
            yarn={yarn}
            done={done}
            asleep={asleep}
            wired={wired}
            action={action}
          />
          <button
            className="pet-touch"
            aria-label="Pet Miso the cat"
            onPointerDown={(e) => {
              if (e.isPrimary && e.button === 0) {
                e.currentTarget.setPointerCapture(e.pointerId);
                look(position(e));
                rub(true);
              }
            }}
            onPointerUp={(event) => release(event, 'pet')}
            onPointerCancel={() => rub(false)}
            onLostPointerCapture={() => rub(false)}
            onClick={(event) => {
              if (event.detail === 0) void tend('pet');
            }}
          />
          <button
            className="bowl-touch"
            aria-label={today.feed ? 'Check Miso’s bowl' : 'Fill Miso’s bowl'}
            onClick={() => void tend('feed')}
          />
          {(!asleep || action) && (
            <button
              className="yarn-touch"
              aria-label="Bat the yarn with Miso"
              onPointerDown={(event) => {
                if (!event.isPrimary || event.button !== 0) return;
                event.currentTarget.setPointerCapture(event.pointerId);
                setYarn(position(event));
              }}
              onPointerMove={(event) => {
                if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
                setYarn(position(event));
              }}
              onPointerUp={(event) => release(event, 'play')}
              onPointerCancel={() => setYarn(undefined)}
              onLostPointerCapture={() => setYarn(undefined)}
              onClick={(event) => {
                if (event.detail === 0) void tend('play');
              }}
            />
          )}
        </div>
      </div>
      <div className="pet-story">
        {visits}
        <div className="care">
          <h1>Miso</h1>
          <span className="life-meter" role="img" aria-label={hearts + ' of 3 hearts'}>
            {[0, 1, 2].map((i) => (
              <svg key={i} viewBox="-19 -18 38 36" aria-hidden="true" data-filled={i < hearts}>
                <path d={heart} />
              </svg>
            ))}
          </span>
          <div className="read-book">
            <span id="miso-progress">{streak ? streak + '-day streak' : chapter(days).name}</span>
            <button
              aria-label="Miso’s notebook"
              aria-describedby="miso-progress"
              title="Miso’s notebook"
              onClick={book}
            >
              <BookOpen size={19} />
            </button>
          </div>
        </div>
        <p aria-live="polite">{problem || (action ? words[action][2] : hint)}</p>
        <div className="pet-buttons">
          {next ? (
            <button className="btn btn--key" onClick={() => void tend(next)}>
              {next === 'pet' ? (
                <Hand size={18} />
              ) : (
                <Etching name={next === 'play' ? 'yarn' : 'bowl'} size={21} />
              )}
              {words[next][0]}
            </button>
          ) : (
            <a className="btn btn--key" href="#/friends">
              <Send size={17} />
              Send a visit
            </a>
          )}
          <button className="btn" onClick={() => share(true)}>
            <Share size={18} />
            Share Miso
          </button>
        </div>
      </div>
      {sharing && (
        <Dialog title="Share Miso" onClose={() => share(false)}>
          <div className="send-cat">
            <a href="#/friends" onClick={() => share(false)}>
              <Send size={18} />
              Send a visit
              <ChevronRight size={16} />
            </a>
            <button
              onClick={() => {
                share(false);
                tea();
              }}
            >
              Start a tea break
            </button>
          </div>
          <Postcard moon={moon} scarf={scarf} pet={{ days, fed: !!today.feed }} />
        </Dialog>
      )}
    </section>
  );
}
