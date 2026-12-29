const ink = '#142238';
export function paint(d: string, fill: string, width = 0, stroke = ink) {
  return { d, fill, width, stroke: width ? stroke : 'none' };
}
export const line = (d: string, width = 1.3, stroke = ink) => paint(d, 'none', width, stroke);
export function spot(x: number, y: number, r: number, color: string) {
  return paint(
    'M' +
      (x - r) +
      ' ' +
      y +
      'a' +
      r +
      ' ' +
      r +
      ' 0 1 0 ' +
      2 * r +
      ' 0a' +
      r +
      ' ' +
      r +
      ' 0 1 0 ' +
      -2 * r +
      ' 0',
    color,
  );
}
export type Stroke = ReturnType<typeof paint>;
