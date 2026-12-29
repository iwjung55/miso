import { doseActiveAfter } from '../metrics/caffeine/model';
import { filmCat, filmProp } from './filmCat';
import type { Scarf } from './miso';
import { plant, cup } from './garden';
export const duration = 14;
const active = (hours: number) => doseActiveAfter(64, hours * 3600000, { halfLifeHours: 5 });
export const beats = [
  {
    at: 0,
    title: 'Meet Miso.',
    caption: 'Keep track of coffee and sleep with a cat who loves a game of yarn.',
  },
  {
    at: 2.45,
    title: 'In bloom.',
    caption: 'Feed him, pet him or play each day to fill his hearts and grow his garden.',
  },
  {
    at: 5.4,
    title: 'A late coffee.',
    caption: 'How much of a 64 mg espresso at 3 pm might still be active at bedtime?',
  },
  {
    at: 8.25,
    title: 'By bedtime.',
    caption:
      'About ' + Math.round(active(8)) + ' mg at 11 pm in this example. Your sleep shapes Miso’s mood.',
  },
  {
    at: 11.05,
    title: 'Send him over.',
    caption: 'Let your cats visit or send a picture. Your diary stays private.',
  },
] as const;
export function beatAt(t: number) {
  return beats.reduce<number>((index, beat, i) => (t >= beat.at ? i : index), 0);
}

export async function loadFilm() {
  await Promise.allSettled([
    document.fonts.load('italic 480 45px "Newsreader Variable"'),
    document.fonts.load('500 29px "DM Sans Variable"'),
  ]);
}

const paper = '#fff3d9',
  indigo = '#122c49',
  vermilion = '#ae322a';
const tau = Math.PI * 2;
const clamp = (n: number) => Math.min(1, Math.max(0, n));
const ease = (n: number) => 1 - Math.pow(1 - clamp(n), 3);
const sweep = (n: number) => (1 - Math.cos(Math.PI * clamp(n))) / 2;

// One timebase for drawing, playback and seeking. All measurements use a 720 × 600 artboard.
export function drawFilm(c: CanvasRenderingContext2D, t: number, scarf: Scarf = 'Poppy') {
  const beat = beatAt(t);
  const ink = beat === 2 || beat === 3 ? paper : indigo;
  const cherry = beat === 2 || beat === 3 ? '#ffd08c' : vermilion;
  c.save();
  c.scale(c.canvas.width / 720, c.canvas.height / 600);
  c.clearRect(0, 0, 720, 600);
  c.lineCap = c.lineJoin = 'round';
  c.textAlign = 'center';
  function stroke(points: [number, number][], color = ink, width = 2) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.beginPath();
    for (const [x, y] of points) c.lineTo(x, y);
    c.stroke();
  }
  function dot(x: number, y: number, r: number, color: string) {
    c.fillStyle = color;
    c.beginPath();
    c.arc(x, y, r, 0, tau);
    c.fill();
  }
  function label(text: string, x: number, y: number, size: number, accent = false) {
    c.fillStyle = accent ? cherry : ink;
    c.font = accent
      ? 'italic 480 ' + size + 'px "Newsreader Variable", Georgia, serif'
      : '500 ' + size + 'px "DM Sans Variable", sans-serif';
    c.fillText(text, x, y);
  }
  function spark(x: number, y: number, size: number, phase: number, color = cherry) {
    const r = size * (0.58 + 0.42 * Math.cos(phase + t * 5.2));
    stroke(
      [
        [x - r * 0.64, y],
        [x + r * 0.64, y],
      ],
      color,
      2.6,
    );
    stroke(
      [
        [x - 1, y - r],
        [x + 1, y + r],
      ],
      color,
      2.9,
    );
    dot(x, y, r * 0.22, color);
  }
  function steam(x: number, y: number, size: number) {
    c.save();
    c.translate(x, y);
    c.scale(size, size);
    for (let i = 0; i < 3; i++) {
      const offset = (t * 0.65 + i / 3) % 1;
      const line: [number, number][] = [];
      c.globalAlpha = Math.sin(Math.PI * offset) * 0.62;
      for (let j = 0; j < 50; j++) {
        const height = j * 0.94 + offset * 90;
        line.push([Math.sin(0.061 * height - t * 3 + i * 0.65) * (0.15 * height + 4) + i * 13 - 12, -height]);
      }
      stroke(line, paper, 2.4);
    }
    c.restore();
  }
  function clock(x: number, y: number, r: number, minutes: number, p: number) {
    c.save();
    c.translate(x, y);
    const hand = (angle: number, start: number, end: number, w: number, color: string) => {
      const dx = Math.sin(angle),
        dy = -Math.cos(angle);
      stroke(
        [
          [dx * start, dy * start],
          [dx * end, dy * end],
        ],
        color,
        w,
      );
    };
    for (let i = 0; i < 60 * clamp(p); i++)
      hand((i * tau) / 60, r - (i % 5 ? 6 : 15), r, i % 5 ? 1.35 : 3, ink);
    hand((tau * minutes) / 720, -9, r * 0.53, 6, ink);
    hand((tau * minutes) / 60, -11, r * 0.78, 3.4, cherry);
    dot(0, 0, 6, cherry);
    dot(0, 0, 2, 'white');
    c.restore();
  }
  const u = t - beats[beat]!.at;
  // A wipe travels along the grain, with each pen line arriving a fraction later.
  function reveal(progress: number, fromRight = false) {
    if (progress >= 1) return;
    const limit = -120 + 960 * clamp(progress);
    const dir = fromRight ? -1 : 1;
    const origin = fromRight ? 720 : 0;
    c.beginPath();
    c.moveTo(origin, 0);
    for (let i = 0; i <= 100; i++)
      c.lineTo(origin + dir * (limit + (i - 50) * 1.6 + Math.sin(i * 7.1) * 11), i * 6);
    c.lineTo(origin, 600);
    c.closePath();
    c.clip();
  }

  if (beat === 0) {
    // The ball meets the paw on both swats, then falls onto the wooden sill.
    const arc = (u - 0.32) / 0.74;
    const drop = clamp((u - 1.06) / 0.9);
    const x = 581 + (u < 1.06 ? 75 * Math.sin(arc * Math.PI) ** 2 : 58 * sweep(drop));
    const y =
      293 -
      (u < 1.06 ? 72 * Math.abs(Math.sin(arc * Math.PI)) : 88 * Math.sin(drop * Math.PI)) +
      206 * drop ** 2 -
      20 * Math.max(0, Math.sin(clamp((u - 1.96) / 0.31) * Math.PI));
    filmCat(
      c,
      {
        pose: 'waving',
        action: 'play',
        target: { x: ((x - 140) * 260) / 422, y: ((y - 146) * 260) / 422 },
      },
      u,
      140,
      146,
      422,
      scarf,
    );
    c.beginPath();
    c.moveTo(x, y);
    c.bezierCurveTo(x + 64, y + 39, 539, 524, 621, 535);
    c.bezierCurveTo(660, 542, 701, 527, 692, 537);
    c.strokeStyle = cherry;
    c.lineWidth = 4;
    c.stroke();
    dot(x, y, 38, indigo);
    dot(x, y, 35.5, cherry);
    c.save();
    c.translate(x, y);
    c.rotate(u * 3.5);
    c.strokeStyle = paper;
    c.lineWidth = 2.2;
    c.stroke(
      new Path2D(
        'M-27 -16Q-4 10 25 19M-20 -24Q2 4 30 10M-31 -6Q-8 19 16 26M-11 -29Q5 -7 30 1M3 -30Q17 -14 27 -11M-24 6L-28 14M-15 14L-20 23M-7 20L-11 29',
      ),
    );
    c.restore();
    for (let i = 0; i < 3; i++) {
      const q = clamp((t - i * 0.65 - 0.28) / 0.98);
      if (q === 0 || q === 1) continue;
      c.save();
      c.globalAlpha = Math.sin(q * Math.PI);
      c.translate(146 - q * 54, 298 - q * 157);
      c.rotate(-0.32 + 0.38 * q);
      const size = 1 + 0.68 * ease(q / 0.34);
      c.scale(size, size);
      const heart = new Path2D('M0 14C-6 9-21 0-15-10Q-9-18 0-8Q9-18 15-10C21-1 6 10 0 14Z');
      c.strokeStyle = paper;
      c.lineWidth = 2.8;
      c.stroke(heart);
      c.fillStyle = cherry;
      c.fill(heart);
      c.restore();
    }
  } else if (beat === 1) {
    const gardenDay = u < 0.94 ? 1 : u < 1.84 ? 3 : 7;
    c.save();
    reveal(ease(u / 0.5));
    filmProp(c, plant(gardenDay), 64, 310, 240, scarf);
    filmCat(
      c,
      { pose: gardenDay === 7 ? 'purring' : 'sitting', target: { x: 0, y: gardenDay === 1 ? 194 : 99 } },
      u + 2.45,
      234,
      149,
      422,
      scarf,
    );
    c.restore();
    const phase = u - (gardenDay === 1 ? 0 : gardenDay === 3 ? 0.94 : 1.84);
    c.save();
    c.globalAlpha = ease(phase / 0.22);
    c.beginPath();
    c.ellipse(172, 135, 103, 49, -0.07, 0, tau);
    c.fillStyle = paper;
    c.fill();
    label('Day ' + gardenDay, 169, 154, 57, true);
    c.beginPath();
    c.ellipse(172, 135, 109, 53, -0.1, -0.18, -0.18 + tau * ease(phase / 0.54));
    c.strokeStyle = cherry;
    c.lineWidth = 2.4;
    c.stroke();
    c.restore();
    spark(318, 193, 19, 2.1);
    spark(632, 96, 14, 4.9, ink);
    if (gardenDay === 7) {
      spark(57, 232, 16, 1);
      spark(99, 209, 10, 3, ink);
    }
  } else if (beat === 2) {
    // Advance the hands and the marker against the same absorption model as Today.
    const f = sweep((u - 0.06) / 2.38);
    const time = 8 * f;
    const minutes = Math.round(time * 60);
    const yAt = (n: number) => 490 - active(8 * n) * 3.6;
    const pts: [number, number][] = [];
    const start = 84,
      range = 552;
    const x = start + range * f,
      y = yAt(f);
    clock(136, 133, 96, 180 + minutes, 1);
    label(3 + Math.floor(minutes / 60) + ':' + String(minutes % 60).padStart(2, '0') + ' pm', 465, 98, 33);
    label('≈ ' + Math.round(active(time)) + ' mg', 465, 195, 86, true);
    stroke(
      [
        [start, 490],
        [636, 490],
      ],
      '#fff3d9ad',
      1.5,
    );
    for (let i = 0; i <= 8; i++) {
      const tx = start + (range * i) / 8;
      stroke(
        [
          [tx, 494],
          [tx, i % 4 ? 502 : 511],
        ],
        ink,
        2,
      );
      if (i % 4 === 0) label(String(i + 3) + ' pm', tx, 554, 27);
    }
    for (let i = 0; i <= 260 * f; i++) {
      const px = start + (range * i) / 260,
        py = yAt(i / 260);
      pts.push([px, py]);
      if (i % 4 === 0)
        stroke(
          [
            [px, py + 2],
            [px, 490],
          ],
          '#fff3d94d',
          2,
        );
    }
    pts.push([x, y]);
    stroke(pts, ink, 4);
    c.setLineDash([3, 6]);
    stroke(
      [
        [x, y],
        [x, 490],
      ],
      cherry,
      2,
    );
    c.setLineDash([]);
    dot(x, y, 18 + 4 * Math.sin(u * 6), '#ffd08c44');
    dot(x, y, 11, cherry);
    dot(x, y, 4, indigo);
  } else if (beat === 3) {
    c.save();
    reveal(ease(u / 0.63), true);
    const cushion = new Path2D('M90 472Q57 492 92 540Q353 588 631 535Q664 507 629 470Q399 427 90 472Z');
    c.fillStyle = '#eee5d5';
    c.fill(cushion);
    c.strokeStyle = indigo;
    c.lineWidth = 3;
    c.stroke(cushion);
    c.strokeStyle = vermilion;
    c.stroke(new Path2D('M85 491Q332 539 631 485M85 505Q333 555 635 501M88 520Q337 568 632 516'));
    filmCat(c, { pose: 'curled' }, t, 129, -2, 541, scarf);
    c.restore();
    for (let i = 0; i < 13; i++) {
      const x = 21 + ((i * 139) % 678);
      if (x > 494 && x < 634 && i % 4 < 2) continue;
      spark(x, 32 + Math.sin(i * 17) * 19 + (i % 4) * 44, 9 + (i % 3) * 3, i, i % 4 === 0 ? cherry : ink);
    }
    for (let i = 0; i < 3; i++) {
      const p = (u * 0.44 + i / 3) % 1;
      c.save();
      c.globalAlpha = Math.sin(Math.PI * p) * 0.83;
      label('z', 111 - 62 * p, 341 - 102 * p, 23 + 20 * p, true);
      c.restore();
    }
  } else {
    c.save();
    reveal(ease(u / 0.58));
    c.translate(0, 40);
    const nuzzle = sweep((u - 0.38) / 0.84) * (1 - sweep((u - 2.22) / 0.69));
    const friend = scarf === 'Blueberry' ? 'Honey' : 'Blueberry';
    const target = { x: 260, y: 109 };
    filmCat(c, { pose: nuzzle > 0.8 ? 'purring' : 'sitting', target }, t, 14 + 37 * nuzzle, 160, 362, scarf);
    filmCat(
      c,
      { pose: nuzzle > 0.58 ? 'purring' : 'sitting', target },
      t + 2.4,
      706 - 37 * nuzzle,
      160,
      362,
      friend,
      true,
    );
    filmProp(c, cup, 234, 406, 111, scarf);
    filmProp(c, cup, 368, 406, 111, friend);
    c.restore();
    if (u > 0.4) {
      steam(284, 482, 0.69);
      steam(418, 482, 0.69);
      for (let i = 0; i < 3; i++) {
        const p = (u - 0.4 - i * 0.28) / 1.5;
        if (p <= 0 || p >= 1) continue;
        c.save();
        c.globalAlpha = Math.sin(p * Math.PI);
        c.translate(364 + Math.sin(i * 4) * 50 * p, 157 - 128 * p);
        const scale = 0.73 + Math.sin(p * Math.PI) * 0.48;
        c.scale(scale, scale);
        c.fillStyle = cherry;
        c.fill(new Path2D('M0 13 C-5 7 -20 -3 -14 -11 Q-7 -19 0 -10 Q8 -19 14 -11 C19 -2 6 9 0 13'));
        c.restore();
      }
    }
  }
  c.restore();
}
