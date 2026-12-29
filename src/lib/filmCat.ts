import { art, colorOf, joints } from './catArt';
import { direction, skeleton, type Direction } from './catMotion';
import type { Stroke } from './pen';
import type { Scarf } from './miso';

const paths = new Map<string, Path2D>();
function trace(d: string) {
  let path = paths.get(d);
  if (!path) {
    path = new Path2D(d);
    paths.set(d, path);
  }
  return path;
}

// No animation clock lives here. Drawing a frame at a given time is repeatable,
// including when scrubbing backwards or exporting a still.
export function filmCat(
  c: CanvasRenderingContext2D,
  input: Direction,
  time: number,
  x: number,
  y: number,
  size: number,
  scarf: Scarf,
  mirror = false,
) {
  const pose = skeleton(direction(input, time, time), time);
  c.save();
  c.translate(x, y);
  c.scale((mirror ? -size : size) / 260, size / 260);
  for (const key of joints) {
    const matrix = pose[key];
    if (!matrix[0] && !matrix[1]) continue;
    c.save();
    c.transform(...matrix);
    drawStrokes(c, art[key], scarf);
    c.restore();
  }
  c.restore();
}

function drawStrokes(c: CanvasRenderingContext2D, strokes: Stroke[], scarf: Scarf) {
  for (const { fill, stroke, width, d } of strokes) {
    const path = trace(d);
    if (fill !== 'none') {
      c.fillStyle = colorOf(fill, scarf);
      c.fill(path);
    }
    if (width) {
      c.lineWidth = width;
      c.strokeStyle = stroke;
      c.stroke(path);
    }
  }
}

export function filmProp(
  c: CanvasRenderingContext2D,
  strokes: Stroke[],
  x: number,
  y: number,
  size: number,
  scarf: Scarf,
) {
  c.save();
  c.translate(x, y);
  c.scale(size / 120, size / 120);
  drawStrokes(c, strokes, scarf);
  c.restore();
}
