import { useState, useRef } from 'react';
import { ArrowRight, Check, ChevronDown, ChevronLeft, ChevronRight, Play, UsersRound } from 'lucide-react';
import { scarves, type Scarf } from '../lib/miso';
import { updateSettings } from '../data/store';
import { nativeApp } from '../lib/platform';
import { printUrl } from '../lib/prints';
import { NoticeLinks } from './Notice';
import { Seal } from './Emblem';
import { StoryArt } from './StoryArt';
import { IntroCaption, IntroFilm } from './IntroFilm';

const script = [
  {
    title: 'Meet Miso.',
    caption: 'Care for Miso as you track your coffee and sleep. A good night puts a spring in his step.',
    alt: 'Miso reaches a curious paw toward a cup of espresso',
  },
  {
    title: 'What changed overnight?',
    caption: 'See how much caffeine may linger at bedtime. Compare it with sleep from Apple Health.',
    alt: 'Miso asleep on a striped cushion beneath the moon',
  },
  {
    title: 'Tea for two.',
    caption: nativeApp
      ? 'Share a six-digit code to invite a friend for tea. Your diary stays private.'
      : 'Invite a friend for tea and let your cats visit. Your sleep and drink log stay private.',
    alt: 'Miso and a friend share a cup of tea',
  },
];

export function Welcome({ chosen, pick }: { chosen: Scarf; pick: (color: Scarf) => void }) {
  const [dressing, dress] = useState(false);
  const [busy, wait] = useState(false);
  const [error, warn] = useState(false);
  const [scene, choose] = useState(0);
  const [showFilm, setShowFilm] = useState(
    () => !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  const [unavailable, setUnavailable] = useState(false);
  const touch = useRef<React.Touch | null>(null);
  const { title, caption } = script[scene]!;
  function jump(n: number) {
    choose((n + script.length) % script.length);
    setShowFilm(false);
    dress(false);
  }
  async function start(pair = false) {
    if (busy) return;
    wait(true);
    try {
      await updateSettings({ misoScarf: chosen, acknowledgedAt: Date.now() });
      if (pair || location.hash === '#/welcome') location.replace(pair ? '#/friends' : '#/');
      window.scrollTo(0, 0);
      document.getElementById('content')?.focus({ preventScroll: true });
    } catch {
      warn(true);
      wait(false);
    }
  }
  return (
    <section className="intro" data-scene={scene} aria-label="Welcome" data-playing={showFilm}>
      <div className="intro-shore">
        <img src={printUrl(false)} alt="" fetchPriority="high" />
        <img className="intro-moon" src={printUrl(true)} alt="" />
      </div>
      <div className="intro-top">
        <span className="intro-brand">
          Demi
          <Seal />
        </span>
        {showFilm ? (
          <button className="skip-film" onClick={() => jump(0)}>
            Skip intro <ChevronRight size={16} />
          </button>
        ) : (
          !unavailable && (
            <button
              className="replay-film"
              aria-label="Play introduction"
              onClick={() => {
                dress(false);
                setShowFilm(true);
              }}
            >
              <Play size={12} fill="currentColor" /> Play <span>introduction</span>
            </button>
          )
        )}
      </div>
      {showFilm ? (
        <IntroFilm
          scarf={chosen}
          finish={() => jump(0)}
          failed={() => {
            setUnavailable(true);
            jump(0);
          }}
        />
      ) : (
        <>
          <div
            className="stage"
            onTouchStart={(event) => {
              touch.current = event.touches.length === 1 ? event.touches[0]! : null;
            }}
            onTouchEnd={(event) => {
              if (!touch.current) return;
              const end = event.changedTouches[0]!;
              const dx = touch.current.clientX - end.clientX;
              const dy = touch.current.clientY - end.clientY;
              touch.current = null;
              if (Math.abs(dx) > Math.max(48, Math.abs(dy))) jump(scene + Math.sign(dx));
            }}
          >
            <div className="frame-art" data-scene={scene}>
              <StoryArt key={scene} scene={scene} scarf={chosen} label={script[scene]!.alt} />
            </div>
            <IntroCaption title={title} caption={caption} />
          </div>
          <div className="intro-options">
            {scene === 2 ? (
              <button className="with-friend" disabled={busy} onClick={() => void start(true)}>
                <UsersRound size={17} />
                Start with a friend
              </button>
            ) : (
              <button
                className="dress-miso"
                aria-expanded={dressing}
                aria-controls="intro-scarves"
                onClick={() => dress(!dressing)}
              >
                <i style={{ background: scarves[chosen] }} aria-hidden="true" />
                Choose scarf
                <ChevronDown size={15} aria-hidden="true" />
              </button>
            )}
            <div className="reel-track" role="group" aria-label="Introduction scenes">
              <button aria-label="Previous scene" onClick={() => jump(scene - 1)}>
                <ChevronLeft size={17} />
              </button>
              {script.map(({ title: name }, i) => (
                <button
                  key={name}
                  aria-current={i === scene ? 'step' : undefined}
                  aria-label={'Scene ' + (i + 1) + ' · ' + name}
                  onClick={() => jump(i)}
                >
                  <i />
                </button>
              ))}
              <button aria-label="Next scene" onClick={() => jump(scene + 1)}>
                <ChevronRight size={17} />
              </button>
            </div>
          </div>
        </>
      )}
      <div className="intro-bottom">
        {!showFilm && scene !== 2 && (
          <div
            id="intro-scarves"
            className="swatches"
            role="group"
            aria-label="Choose a scarf"
            hidden={!dressing}
          >
            <span>{chosen}</span>
            {(Object.keys(scarves) as Scarf[]).map((color) => (
              <button
                key={color}
                title={color}
                aria-label={color + ' scarf'}
                aria-pressed={chosen === color}
                onClick={() => pick(color)}
              >
                <span style={{ background: scarves[color] }}>{chosen === color && <Check size={15} />}</span>
              </button>
            ))}
          </div>
        )}
        <button className="begin" disabled={busy} onClick={() => void start()}>
          Start my day
          <ArrowRight size={20} />
        </button>
        {error && <p role="alert">Couldn’t save. Check your storage and try again.</p>}
        <div className="intro-legal">
          For adults 18+ · <NoticeLinks />
        </div>
      </div>
    </section>
  );
}
