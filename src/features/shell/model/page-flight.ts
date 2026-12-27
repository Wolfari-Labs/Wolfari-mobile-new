/**
 * Geometry of the two page openings: the plus that turns into the close button of "new trip", and
 * the flight through clouds from a trip card to the trip. Pure worklets, in window points. `p` is
 * the clock of the opening, 0 (old page) to 1 (new page); closing runs it back.
 */

export type Point = { x: number; y: number };
export type Box = { x: number; y: number; width: number; height: number };

/** `go`: the old page is covered, so the route can change. `hold`: wait here for the new page. */
export const PLUS = { ms: 720, go: 0.53, hold: 0.66 };
export const CLOUDS = { ms: 1050, go: 0.43, hold: 0.5, backHold: 0.47 };

export function clamp(value: number) {
  "worklet";
  return Math.max(0, Math.min(1, value));
}
export function mix(a: number, b: number, t: number) {
  "worklet";
  return a + (b - a) * t;
}
/** How far `p` is between `a` and `b`, 0 to 1. */
export function part(p: number, a: number, b: number) {
  "worklet";
  return clamp((p - a) / (b - a));
}
export function easeInOut(t: number) {
  "worklet";
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}
export function easeOut(t: number) {
  "worklet";
  return 1 - Math.pow(1 - t, 3);
}
/** Passes its goal by a little, then settles. */
export function easeBack(t: number) {
  "worklet";
  return 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2);
}

type Curve = readonly [Point, Point, Point];

function along([a, b, c]: Curve, t: number): Point {
  "worklet";
  const x = mix(a.x, b.x, t);
  const y = mix(a.y, b.y, t);
  return { x: mix(x, mix(b.x, c.x, t), t), y: mix(y, mix(b.y, c.y, t), t) };
}

/** SVG path of the stretch of a curve between `from` and `to`. */
function stretch(curve: Curve, from: number, to: number) {
  "worklet";
  const [a, b, c] = curve;
  const start = along(curve, from);
  const end = along(curve, to);
  const bendX = mix(mix(a.x, b.x, from), mix(b.x, c.x, from), to);
  const bendY = mix(mix(a.y, b.y, from), mix(b.y, c.y, from), to);
  return `M${start.x} ${start.y}Q${bendX} ${bendY} ${end.x} ${end.y}`;
}

/** Radius of a disc around `from` that covers the whole window. */
export function coverRadius(from: Point, width: number, height: number) {
  "worklet";
  return Math.ceil(Math.hypot(Math.max(from.x, width - from.x), Math.max(from.y, height - from.y))) + 2;
}

/** The plus on its way from the round button to the close button, and the two discs behind it. */
export function plusPose(p: number, from: Point, to: Point) {
  "worklet";
  const t = easeInOut(part(p, 0.03, PLUS.hold));
  const curve: Curve = [from, { x: from.x + 27, y: to.y - 28 }, to];
  const { x, y } = along(curve, t);
  // The trail is the stretch just flown; its tail catches up as the plus lands.
  const tail = Math.min(t, Math.max(0, t - 0.5, easeInOut(part(p, 0.28, 0.68))));
  return {
    x,
    y,
    angle: 405 * t,
    scale: mix(1.17, 0.8, t),
    /** 0: on the green disc, 1: on the new page. */
    ink: part(p, 0.44, 0.53),
    trail: stretch(curve, tail, t),
    trailOpacity: clamp(p * 8) * (1 - part(p, 0.56, PLUS.hold)),
    /** Share of the full size of the green disc and of the page-coloured disc that follows it. */
    green: easeInOut(part(p, 0, 0.52)),
    page: easeInOut(part(p, 0.11, PLUS.hold)),
  };
}

/** The touched photo, growing from its card until it fills the window. */
export function photoBox(p: number, card: Box, radius: number, width: number, height: number) {
  "worklet";
  const t = easeInOut(part(p, 0, 0.5));
  return {
    left: mix(card.x, 0, t),
    top: mix(card.y, 0, t),
    width: mix(card.width, width, t),
    height: mix(card.height, height, t),
    borderRadius: radius * (1 - t),
  };
}

/** Opacity of the plain sky behind the clouds. It is full while the route changes. */
export function hazeOpacity(p: number) {
  "worklet";
  return p < 0.5 ? part(p, 0.26, 0.42) : 1 - part(p, 0.53, 0.76);
}

/** Cloud `index` of six: slides in from its side, then is left behind as the plane flies past. */
export function cloudPose(p: number, index: number) {
  "worklet";
  const side = index % 2 ? 1 : -1;
  const row = (index % 3) * 0.035;
  const come = easeOut(part(p, 0.04 + row, 0.36 + row));
  const leave = part(p, 0.5, 0.94);
  const gone = leave * leave * (1.6 - 0.6 * leave);
  return { x: side * ((1 - come) * 440 + gone * 520), y: (index - 2.5) * 40 * gone, scale: 1 + 0.9 * gone };
}

/** The plane: from the card into the clouds, then out of them towards the top right. */
export function cloudPlane(p: number, from: Point, width: number, height: number) {
  "worklet";
  const middle = { x: width * 0.42, y: height * 0.47 };
  const first = p < 0.46;
  const curve: Curve = first
    ? [from, { x: from.x - 43, y: from.y + (from.y > height * 0.62 ? -260 : 60) }, middle]
    : [middle, { x: width * 0.23, y: height * 0.39 }, { x: width * 1.13, y: height * 0.07 }];
  const raw = first ? part(p, 0.02, 0.46) : part(p, 0.46, 0.84);
  const t = first ? raw * raw * (3 - 2 * raw) : easeInOut(raw);
  const [a, b, c] = curve;
  const dx = mix(b.x - a.x, c.x - b.x, t);
  const dy = mix(b.y - a.y, c.y - b.y, t);
  return {
    ...along(curve, t),
    angle: (Math.atan2(dy, dx) * 180) / Math.PI,
    flip: dx < 0 ? -1 : 1,
    scale: first ? mix(0.5, 1.9, t) : mix(1.9, 1.1, t),
    trail: stretch(curve, 0, t),
    trailOpacity: first ? 1 - part(p, 0.36, 0.46) : 1 - part(p, 0.62, 0.84),
  };
}
