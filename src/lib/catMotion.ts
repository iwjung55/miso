import type { Joint } from './catArt';
import type { CareAction } from './care';

export type Pose = 'sitting' | 'waving' | 'dozing' | 'startled' | 'watching' | 'purring' | 'curled';
export type Point = { x: number; y: number };
export interface Direction {
  pose: Pose;
  crown?: boolean;
  star?: boolean;
  target?: Point;
  yarn?: Point;
  scratch?: boolean;
  action?: CareAction;
  started?: number;
}

type Matrix = [number, number, number, number, number, number];
const radians = Math.PI / 180;
const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const smooth = (v: number) => clamp(v) ** 2 * (3 - 2 * clamp(v));
const bump = (t: number, a: number, b: number, c: number, d: number) =>
  smooth((t - a) / (b - a)) * (1 - smooth((t - c) / (d - c)));
function at(x = 0, y = 0, deg = 0, sx = 1, sy = sx): Matrix {
  const cos = Math.cos(deg * radians),
    sin = Math.sin(deg * radians);
  return [cos * sx, sin * sx, -sin * sy, cos * sy, x, y];
}
function join([a, b, c, d, x, y]: Matrix, [e, f, g, h, i, j]: Matrix): Matrix {
  return [a * e + c * f, b * e + d * f, a * g + c * h, b * g + d * h, x + a * i + c * j, y + b * i + d * j];
}
function pivot(x: number, y: number, angle: number, sx = 1, sy = sx) {
  return join(at(x, y, angle, sx, sy), at(-x, -y));
}
const hide = at(0, 0, 0, 0);
export function direction(input: Direction, t: number, elapsed = 0) {
  const { pose, action, yarn, target, scratch } = input;
  const sleep = Number(pose === 'curled' || pose === 'dozing');
  const wired = Number(pose === 'startled');
  const purr = Number(!!scratch || pose === 'purring');
  const wave = Number(pose === 'waving');
  const food = action === 'feed' && !yarn && !scratch ? bump(elapsed, 0.05, 0.61, 1.18, 1.7) : 0;
  const bite = food * Math.sin(elapsed * 23);
  const playing = action === 'play' && !yarn && !scratch;
  const swat = playing ? bump(elapsed, 0.04, 0.29, 0.4, 0.74) + bump(elapsed, 0.81, 1.02, 1.13, 1.57) : 0;
  const reach = yarn
    ? 1
    : wave
      ? playing
        ? 0.64 * smooth(elapsed / 0.21) + 0.36 * swat
        : 0.85 + 0.05 * Math.sin(t * 3.4)
      : 0;
  const attention = yarn ?? target ?? (playing ? { x: 260, y: 90 } : undefined);
  const glance = bump(t % 8, 1.3, 1.49, 2.76, 3.12) - 0.55 * bump(t % 8, 5.7, 5.95, 6.5, 6.82);
  const gaze =
    attention && !sleep
      ? { x: clamp((attention.x - 139) / 96, -1, 1), y: clamp((attention.y - 94) / 108, -1, 1) }
      : {
          x: pose === 'watching' || wave ? 1 : glance,
          y: pose === 'watching' ? 0.7 : wave ? -0.45 : -0.5 * glance,
        };
  const blink =
    bump(t % 7.7, 0.83, 0.91, 0.96, 1.12) +
    bump(t % 7.7, 4.14, 4.24, 4.33, 4.51) +
    bump(t % 7.7, 4.55, 4.63, 4.65, 4.77);
  return {
    pupilX: gaze.x,
    pupilY: gaze.y,
    x: gaze.x,
    y: gaze.y,
    sleep,
    wired,
    purr,
    food,
    bite,
    reach,
    swat,
    wink: Math.max(purr, sleep, food, blink),
    side: Number(!!yarn && yarn.x < 147),
    handX: yarn?.x ?? 252 - 9 * swat,
    handY: yarn?.y ?? 99 - 4 * swat,
    flutter: Math.sin(t * 2.3 - 0.8) + purr * 1.5 + reach * 1.4,
    rub: scratch ? gaze.x * 15 : purr * (5 + 3 * Math.sin(t * 4.2)),
    knead: scratch || action === 'pet' ? (1 - Math.cos(12 * t)) * 0.5 : 0,
    star: Number(!!input.star),
    crown: Number(!!input.crown),
  };
}
export type Motion = ReturnType<typeof direction>;

// Eyes acquire a point almost immediately. The head, wrist and scarf catch up
// in that order. Use elapsed wall time so a slow display doesn't slow the cat.
export function approach(state: Motion, goal: Motion, dt: number) {
  for (const key of Object.keys(goal) as (keyof Motion)[]) {
    const speed =
      key === 'wink' || key === 'bite'
        ? 48
        : key === 'pupilX' || key === 'pupilY' || key === 'handX' || key === 'handY'
          ? 24
          : key === 'sleep' || key === 'flutter'
            ? 6
            : 13;
    state[key] += (goal[key] - state[key]) * (1 - Math.exp(-dt * speed));
  }
}

// All contact points are in the same space as the pen drawing. The two forelegs
// are solved from shoulder to wrist, keeping the paws planted through a bow.
function leg(x: number, y: number, u: number, v: number): Matrix {
  const length = Math.hypot(u - x, v - y);
  return at(x, y, -Math.atan2(u - x, v - y) / radians, 1, Math.max(0.2, length / 65));
}
export function skeleton(m: Motion, t: number): Record<Joint, Matrix> {
  const { sleep, purr, wired, food, bite, x, y, reach, swat, rub } = m;
  const breath = Math.sin(t * 2.15 - 0.2) + 0.16 * Math.sin(t * 4.3);
  const twitch = bump(t % 5.7, 2.2, 2.31, 2.33, 2.55) + 0.4 * bump(t % 5.7, 2.57, 2.65, 2.68, 2.84);
  const bob = breath * (1.5 + sleep) + purr * Math.sin(t * 9) - swat * 4;
  const nod = bob + y * 3 - purr * 5 + sleep * 79 + food * 80 + bite * 3 - wired * 4;
  const turn = x * (10 - 5 * food) + sleep * 6 + food * 98 + rub * 0.55 + swat * 7;
  const tilt = -2.9 * x + 1.6 * Math.sin(t * 1.27) + rub + sleep * 13 + food * 25 + bite * 2 + swat * 6;
  const head = join(at(136 + turn, 91 + nod, tilt), at(-136, -91));
  const neckX = food * 68 + sleep * 3 + x * 3,
    neckY = bob * 0.6 + food * 36 + sleep * 64;
  const neck = join(at(135 + neckX, 139 + neckY, food * 26 + purr * 3 + sleep * 6), at(-135, -139));
  const body: Matrix = [
    1 + sleep * 0.35 + food * 0.42,
    0,
    -neckX / 130,
    1 - neckY / 125,
    (236 * neckX) / 130 - sleep * 47 - food * 60,
    (236 * neckY) / 125,
  ];
  function paw(left: boolean) {
    const lift = reach * (left ? m.side : 1 - m.side);
    const shoulderX = left ? 128 + neckX * 0.49 - lift * 9 : 168 + neckX * 0.57 + lift * 6;
    const shoulderY = 162 + neckY * 0.7 - lift * 7;
    const dx = m.handX - shoulderX,
      dy = m.handY - shoulderY;
    const scale = Math.min(1, (95 + swat * 12) / Math.max(1, Math.hypot(dx, dy)));
    const startX = left ? 127 + sleep * 9 : 171 + sleep * 11;
    const wx = startX + lift * (shoulderX + dx * scale - startX);
    const wy =
      226 - 7 * (left ? m.knead : 0) + lift * (shoulderY + dy * scale - 226) - 13 * Math.sin(lift * Math.PI);
    const raised = lift > 0.4;
    return {
      arm: leg(shoulderX, shoulderY, wx, wy),
      boot: raised ? hide : at(wx, wy, -lift * 35),
      pad: raised ? at(wx, wy, 8 + Math.sin(t * 5) * 12 + dx * 0.14) : hide,
      high: raised && wy < 148 && wx < 211,
    };
  }
  const near = paw(true),
    far = paw(false);
  const open = 1 - smooth((m.wink - 0.29) / 0.3);
  const lookX = (1 - m.wink) * x;
  const eyeLine = 89 + 2 * y;
  const eyeScale = 1 + 0.1 * wired;
  const left = join(head, at(114 + lookX * 3, eyeLine, -5, eyeScale, eyeScale));
  const right = join(head, at(180 + lookX * 2.2, eyeLine - 2, 4, eyeScale * 0.87, eyeScale * 0.94));
  function eye(parent: Matrix, iris = false) {
    if (open < 0.46) return hide;
    return join(
      parent,
      iris ? at(m.pupilX * 3.7, open * m.pupilY * 2.55, 0, 1 + wired * 0.22, open) : at(0, 0, 0, 1, open),
    );
  }
  const lid = (parent: Matrix) =>
    open >= 0.46 ? hide : join(parent, at(0, 3, 0, 1, sleep > 0.5 || food > 0.5 ? -1 : 1));
  const mouth = join(head, at(150 + x * 4, 107 + y * 1.6));
  const tailSwing =
    (1 + Math.sin(t * 1.93) + 0.24 * Math.sin(t * 3.86)) *
    (5 + reach * 3 + purr * 3 + 3 * wired) *
    (1 - sleep);
  return {
    ground: at(),
    tail: pivot(92, 234, tailSwing, 1 - reach * 0.08, 1 + reach * 0.08),
    body,
    haunch: join(at(-sleep * 18, 0), pivot(90, 234, -sleep * 8, 1 + sleep * 0.65, 1 + sleep * 0.22)),
    backLeg: far.high ? hide : far.arm,
    backFoot: far.boot,
    frontLeg: near.high ? hide : near.arm,
    frontFoot: near.boot,
    highSleeve: near.high ? near.arm : far.high ? far.arm : hide,
    pad: far.pad,
    otherPad: near.pad,
    scarfEnds: join(neck, pivot(95, 140, 6 * m.flutter)),
    scarf: neck,
    charm: m.star > 0.5 ? hide : join(neck, at(151, 149, 5 * Math.sin(t * 2.2) + rub * 0.65)),
    star: m.star > 0.5 ? join(neck, at(151, 148, rub * 0.65)) : hide,
    leftEar: join(head, at(78, 76, -7 - 16 * twitch - 15 * sleep - 9 * purr + 3 * x)),
    rightEar: join(head, at(198, 72, 5 + 11 * twitch + 12 * sleep + 14 * purr + 4 * x, -0.92, 0.98)),
    head,
    leftEye: eye(left),
    rightEye: eye(right),
    leftPupil: eye(left, true),
    rightPupil: eye(right, true),
    leftLid: lid(left),
    rightLid: lid(right),
    muzzle: mouth,
    tongue: food > 0.5 ? join(mouth, at(0, 10, 0, 1, food * 0.72 + bite * 0.27)) : hide,
    crown: m.crown > 0.01 ? join(head, at(139, 39, -5, m.crown)) : hide,
  };
}
