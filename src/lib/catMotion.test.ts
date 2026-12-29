import { expect, it } from 'vitest';
import { art, joints } from './catArt';
import { direction, skeleton, approach, type Direction } from './catMotion';

const frame = (input: Direction, t = 0) => skeleton(direction(input, t, t), t);

it('poses every pen layer and keeps the face, feet and wearable accessories attached', () => {
  const rest = frame({ pose: 'sitting' });
  const eat = frame({ pose: 'watching', action: 'feed', star: true, crown: true }, 0.78);
  expect(new Set(Object.keys(eat))).toEqual(new Set(joints));
  expect(eat.frontFoot).toEqual(rest.frontFoot);
  expect(eat.backFoot).toEqual(rest.backFoot);
  expect(eat.muzzle[4]).toBeGreaterThan(rest.muzzle[4] + 72);
  expect(eat.muzzle[5]).toBeGreaterThan(rest.muzzle[5] + 58);
  expect(eat.crown[4]).toBeGreaterThan(220);
  expect(eat.star[4]).toBeGreaterThan(190);
  expect(eat.charm[0]).toBe(0);
  expect(eat.tongue[0]).toBeGreaterThan(0);
  expect(rest.tongue[0]).toBe(0);
  expect(art.head.length).toBeGreaterThan(1);
});

it('uses the nearer paw and does not stretch a foreleg past its reach', () => {
  for (const [x, y] of [
    [203, 110],
    [90, 130],
    [168, 162],
    [168, 88],
    [-59, 26],
    [333, 150],
  ] as const) {
    const pose = frame({ pose: 'waving', yarn: { x, y } });
    const hand = x < 147 ? pose.otherPad : pose.pad;
    const foot = x < 147 ? pose.backFoot : pose.frontFoot;
    expect(foot[5]).toBe(226);
    expect(hand[0]).toBeGreaterThan(0);
    expect(Object.values(pose).flat().every(Number.isFinite)).toBe(true);
    if (x >= 90 && x <= 203) {
      expect(hand[4]).toBeCloseTo(x);
      expect(hand[5]).toBeCloseTo(y);
    } else {
      expect(Math.abs(hand[4] - x)).toBeGreaterThan(40);
    }
  }
});

it('closes both eyes to purr, blinks independently of breathing and rests with a lowered chin', () => {
  const sit = frame({ pose: 'sitting' });
  const blink = frame({ pose: 'sitting' }, 0.94);
  expect(blink.leftPupil[0]).toBe(0);
  expect(blink.head).not.toEqual(sit.head);
  const sleep = frame({ pose: 'curled' });
  expect(sleep.muzzle[5]).toBeGreaterThan(sit.muzzle[5] + 65);
  for (const pose of [sleep, frame({ pose: 'sitting', scratch: true })]) {
    expect(pose.leftEye[0]).toBe(0);
    expect(pose.rightEye[0]).toBe(0);
    expect(pose.leftLid[0]).toBeGreaterThan(0);
    expect(pose.rightLid[0]).toBeGreaterThan(0);
  }
});

it('settles at the same position at 30 and 60 frames per second', () => {
  const move = (fps: number) => {
    const state = direction({ pose: 'sitting' }, 0);
    const target = direction({ pose: 'waving', yarn: { x: 193, y: 86 } }, 0);
    for (let i = 0; i < fps / 5; i++) approach(state, target, 1 / fps);
    return state;
  };
  expect(move(30).reach).toBeCloseTo(move(60).reach, 6);
  expect(move(30).x).toBeCloseTo(move(60).x, 6);
});

it('keeps optional accessories finite and lets pupils lead the turn toward a finger', () => {
  const state = direction({ pose: 'sitting' }, 0);
  const moving = direction({ pose: 'sitting', target: { x: 251, y: 100 } }, 0);
  approach(state, moving, 1 / 30);
  expect(state.pupilX).toBeGreaterThan(state.x);
  expect(Object.values(state).every(Number.isFinite)).toBe(true);
  approach(state, direction({ pose: 'sitting', crown: true, star: true }, 0), 1);
  const pose = skeleton(state, 0);
  expect(pose.star[0]).toBeGreaterThan(0);
  expect(pose.crown[0]).toBeGreaterThan(0);
});
