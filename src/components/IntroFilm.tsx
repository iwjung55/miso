import { useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { beatAt, beats, drawFilm, duration, loadFilm } from '../lib/introFilm';
import type { Scarf } from '../lib/miso';
import { InkCat } from './Ink';

interface Props {
  scarf: Scarf;
  finish: () => void;
  failed: () => void;
}

export function IntroCaption({ title, caption }: { title: string; caption: string }) {
  const emphasis = title.lastIndexOf(' ') + 1;
  return (
    <div className="film-copy">
      <div className="intro-kicker">Caffeine &amp; sleep</div>
      <div key={title} className="intro-words">
        <h1>
          {title.slice(0, emphasis)}
          <em>{title.slice(emphasis)}</em>
        </h1>
        <p>{caption}</p>
      </div>
    </div>
  );
}

// Keep per-frame drawing outside React. The page only re-renders at a cut or user action.
export function IntroFilm({ finish, failed, scarf }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const seek = useRef<HTMLInputElement>(null);
  const elapsed = useRef<HTMLOutputElement>(null);
  const position = useRef(0);
  const actions = useRef({ finish, failed });
  const playing = useRef(true);
  const [paused, setPaused] = useState(false);
  const [ready, setReady] = useState(false);
  const [beat, setBeat] = useState(0);
  const redraw = useRef<() => void>(() => {});
  const current = beats[beat]!;
  useEffect(() => {
    actions.current = { finish, failed };
  }, [finish, failed]);

  useEffect(() => {
    const ctx = canvas.current?.getContext('2d');
    if (!ctx) {
      actions.current.failed();
      return;
    }
    let stop = false;
    let frame = 0;
    let previous: number | undefined;
    function resetClock() {
      previous = undefined;
    }
    document.addEventListener('visibilitychange', resetClock);
    loadFilm()
      .then(() => {
        if (stop) return;
        const paint = () => {
          const t = position.current;
          drawFilm(ctx, t, scarf);
          setBeat(beatAt(t));
          if (seek.current) {
            seek.current.value = String(t);
            seek.current.style.setProperty('--played', (t / duration) * 100 + '%');
          }
          if (elapsed.current)
            elapsed.current.value = '0:' + String(Math.floor(t)).padStart(2, '0') + ' / 0:' + duration;
        };
        const tick = (now: number) => {
          if (stop) return;
          if (playing.current && !document.hidden) {
            if (previous !== undefined)
              position.current = Math.min(duration, position.current + (now - previous) / 1000);
            previous = now;
            if (position.current >= duration) {
              actions.current.finish();
              return;
            }
            paint();
            frame = requestAnimationFrame(tick);
          } else resetClock();
        };
        redraw.current = () => {
          cancelAnimationFrame(frame);
          resetClock();
          paint();
          if (playing.current && !document.hidden) frame = requestAnimationFrame(tick);
        };
        document.addEventListener('visibilitychange', redraw.current);
        redraw.current();
        setReady(true);
      })
      .catch(() => {
        if (!stop) actions.current.failed();
      });
    return () => {
      stop = true;
      document.removeEventListener('visibilitychange', resetClock);
      document.removeEventListener('visibilitychange', redraw.current);
      cancelAnimationFrame(frame);
    };
  }, [scarf]);
  function pause(value: boolean) {
    playing.current = !value;
    setPaused(value);
    redraw.current();
  }
  return (
    <>
      <div className="frame-art film-screen" data-beat={beat}>
        {!ready && (
          <svg aria-hidden="true" viewBox="0 0 720 600">
            <InkCat pose="sitting" size={422} x={140} y={146} scarf={scarf} still />
          </svg>
        )}
        <canvas aria-hidden="true" ref={canvas} width="1080" height="900" />
      </div>
      <IntroCaption title={current.title} caption={current.caption} />
      <div className="transport" role="group" aria-label="Introduction playback">
        <button
          aria-label={paused ? 'Play introduction' : 'Pause introduction'}
          onClick={() => {
            if (paused && position.current >= duration) position.current = 0;
            pause(!paused);
          }}
        >
          {paused ? <Play size={16} fill="currentColor" /> : <Pause size={16} fill="currentColor" />}
        </button>
        <input
          ref={seek}
          type="range"
          min={0}
          max={duration}
          defaultValue={0}
          step={0.01}
          aria-label="Introduction position in seconds"
          onChange={(event) => {
            position.current = event.currentTarget.valueAsNumber;
            pause(true);
          }}
          onKeyDown={(event) => {
            if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
              event.preventDefault();
              position.current = Math.max(
                0,
                Math.min(duration, position.current + (event.key === 'ArrowRight' ? 1 : -1)),
              );
              pause(true);
            }
          }}
        />
        <output ref={elapsed} aria-live="off">
          0:00 / 0:{duration}
        </output>
      </div>
    </>
  );
}
