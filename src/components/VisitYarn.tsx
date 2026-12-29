import { useLayoutEffect, useImperativeHandle, useRef, type PointerEvent, type Ref } from 'react';

export function YarnIcon() {
  return (
    <svg
      width="19"
      height="19"
      viewBox="-12 -12 24 24"
      aria-hidden="true"
      stroke="currentColor"
      fill="none"
      strokeWidth="1.7"
      strokeLinecap="round"
    >
      <circle r="10" />
      <path d="M-9-3Q0-1 4 9M-7-7Q3-4 7 6M-4 9l2-4M1-4l5-3M6 0l3-2M-9 3l5-2" />
    </svg>
  );
}

export type Turn = 'miso' | 'guest' | 'caught' | null;
type Drag = { id: number; origin: number; start: number; width: number; moved: boolean };
// Positions are fractions of the whole painting. The two paws sit at 27% and 73%.
const left = 0.27;
const right = 1 - left;

export function VisitYarn({
  name,
  roll,
  onTurn,
  active,
}: {
  name: string;
  active: boolean;
  roll: Ref<() => void>;
  onTurn: (turn: Turn) => void;
}) {
  const ball = useRef<HTMLButtonElement>(null);
  const drag = useRef<Drag | null>(null);
  const frame = useRef(0);
  const x = useRef(left);
  const speed = useRef(0);
  function place(position: number) {
    x.current = position;
    const style = ball.current!.style;
    style.setProperty('--roll', position * 100 + 'cqw');
    style.setProperty('--spin', (position - left) * 22 + 'rad');
  }
  useLayoutEffect(() => {
    if (!active) {
      cancelAnimationFrame(frame.current);
      place(left);
      speed.current = 0;
    }
  }, [active]);
  useLayoutEffect(() => () => cancelAnimationFrame(frame.current), []);
  function pass() {
    if (drag.current) return;
    cancelAnimationFrame(frame.current);
    onTurn('miso');
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    let returning = false;
    let last = performance.now();
    // A new tap can reverse the ball from wherever it is. The guest's paw
    // catches it at the far edge. Keep the contact brief before the return.
    function tick(now: number) {
      const dt = Math.max(0, Math.min(0.04, (now - last) / 1000));
      last = now;
      const goal = returning ? left : right;
      const dx = x.current - goal;
      const impulse = speed.current + 10 * dx;
      const decay = Math.exp(-10 * dt);
      speed.current = (speed.current - 10 * impulse * dt) * decay;
      if (reduce.matches || Math.abs(dx) < 0.009) {
        place(reduce.matches ? left : goal);
        speed.current = 0;
        if (returning || reduce.matches) {
          onTurn('caught');
          return;
        }
        returning = true;
        onTurn('guest');
      } else {
        place(goal + (dx + impulse * dt) * decay);
      }
      frame.current = requestAnimationFrame(tick);
    }
    frame.current = requestAnimationFrame(tick);
  }
  useImperativeHandle(roll, () => pass);
  function start(event: PointerEvent<HTMLButtonElement>) {
    if (!event.isPrimary || event.button !== 0 || drag.current) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    cancelAnimationFrame(frame.current);
    speed.current = 0;
    drag.current = {
      id: event.pointerId,
      start: event.clientX,
      origin: x.current,
      width: event.currentTarget.parentElement!.getBoundingClientRect().width,
      moved: false,
    };
  }
  function move(event: PointerEvent<HTMLButtonElement>) {
    const d = drag.current;
    if (!d || event.pointerId !== d.id) return;
    const delta = event.clientX - d.start;
    if (!d.moved && Math.abs(delta) < 4) return;
    d.moved = true;
    place(Math.min(right, Math.max(left, d.origin + delta / d.width)));
  }
  function finish(event: PointerEvent<HTMLButtonElement>) {
    if (drag.current?.id !== event.pointerId) return;
    drag.current = null;
    if (event.type === 'pointerup') pass();
    else {
      place(left);
      onTurn(null);
    }
  }
  return (
    <button
      ref={ball}
      type="button"
      aria-label={'Roll the yarn to ' + name}
      className="visit-yarn"
      onPointerDown={start}
      onPointerMove={move}
      onPointerUp={finish}
      onLostPointerCapture={finish}
      onPointerCancel={finish}
      onClick={(event) => {
        if (event.detail === 0) pass();
      }}
    >
      <svg viewBox="-22 -22 44 44" aria-hidden="true" stroke="#192942" strokeLinecap="round">
        <circle r="20" fill="#ae322a" strokeWidth="2.8" />
        <path
          d="M-18-6q16 1 26 23M-14-13Q5-9 14 13M-11 15q3-9 8-10M2-6l13-7M9 0l9-6M-18 4q6-1 9-5"
          fill="none"
          stroke="#fff6df"
          strokeWidth="2"
        />
      </svg>
    </button>
  );
}
