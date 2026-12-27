/**
 * Pull to refresh: the plane follows the finger along a path with a loop. Past the loop the page
 * refreshes. Drawn in a 390 x 96 box; only `x` stretches on wider screens. Lengths in points.
 */

/** Room above the page while it waits for data. */
export const PULL_ROOM = 96;
/** A finger that has come this far refreshes when it lets go. */
export const PULL_ENOUGH = 150;
/** Share of the path at which the loop is done. */
const LOOP_DONE = 0.63;
const DRAWN_WIDTH = 390;

export const PULL_SPRING = { stiffness: 190, damping: 24, mass: 1 };

type Point = { x: number; y: number };
/** M-20 64 C52 70 118 66 166 58 S… as start and control points of each curve. */
const CURVES: [Point, Point, Point, Point][] = (
  [
    [-20, 64, 52, 70, 118, 66, 166, 58],
    [166, 58, 214, 50, 232, 22, 206, 13],
    [206, 13, 182, 5, 166, 34, 190, 52],
    [190, 52, 214, 70, 300, 62, 410, 18],
  ] as const
).map(([a, b, c, d, e, f, g, h]) => [
  { x: a, y: b },
  { x: c, y: d },
  { x: e, y: f },
  { x: g, y: h },
]);

/** The path cut into `STEPS` pieces of the same length. */
const STEPS = 120;
const POINTS: Point[] = (() => {
  const fine: (Point & { at: number })[] = [];
  let length = 0;
  for (const [p0, p1, p2, p3] of CURVES)
    for (let step = 0; step <= 60; step += 1) {
      const t = step / 60;
      const r = 1 - t;
      const x = r * r * r * p0.x + 3 * r * r * t * p1.x + 3 * r * t * t * p2.x + t * t * t * p3.x;
      const y = r * r * r * p0.y + 3 * r * r * t * p1.y + 3 * r * t * t * p2.y + t * t * t * p3.y;
      const last = fine.at(-1);
      if (last) length += Math.hypot(x - last.x, y - last.y);
      fine.push({ x, y, at: length });
    }
  let index = 0;
  return Array.from({ length: STEPS + 1 }, (_, step) => {
    const goal = (length * step) / STEPS;
    while (index < fine.length - 2 && fine[index + 1].at < goal) index += 1;
    const a = fine[index];
    const b = fine[index + 1];
    const t = b.at > a.at ? Math.max(0, Math.min(1, (goal - a.at) / (b.at - a.at))) : 0;
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
  });
})();

/** The page gets heavier the further it is pulled. */
export function pulledTo(finger: number) {
  "worklet";
  return 150 * (1 - Math.exp(-Math.max(0, finger) / 165));
}

export function pulledShare(finger: number) {
  "worklet";
  return LOOP_DONE * Math.max(0, Math.min(1, finger / PULL_ENOUGH));
}

/** The plane at a share of the path, 0 to 1, for a screen this wide. */
export function pullPlane(at: number, width: number) {
  "worklet";
  const place = Math.max(0, Math.min(1, at)) * STEPS;
  const index = Math.min(STEPS - 1, Math.floor(place));
  const a = POINTS[index];
  const b = POINTS[index + 1];
  const t = place - index;
  return {
    x: ((a.x + (b.x - a.x) * t) * width) / DRAWN_WIDTH,
    y: a.y + (b.y - a.y) * t,
    angle: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI,
  };
}

/** The part of the path between two shares of it, as an SVG path. */
export function pullTrail(from: number, to: number, width: number) {
  "worklet";
  const start = pullPlane(from, width);
  let d = `M${start.x.toFixed(1)} ${start.y.toFixed(1)}`;
  for (let step = Math.floor(from * STEPS) + 1; step < to * STEPS; step += 1) {
    const point = POINTS[step];
    d += `L${((point.x * width) / DRAWN_WIDTH).toFixed(1)} ${point.y.toFixed(1)}`;
  }
  const end = pullPlane(Math.max(from, to), width);
  return `${d}L${end.x.toFixed(1)} ${end.y.toFixed(1)}`;
}
