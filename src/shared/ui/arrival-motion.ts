/** Length of one arrival, from the tab change until the last block has settled. */
export const ARRIVAL_MS = 540;

/** Distance in points between two blocks that leave one beat apart. */
const BEAT_HEIGHT = 110;
const START = 0.1;
const BEAT = 0.065;
const TRAVEL = 0.57;

/**
 * Where a block of the page is, as a share of the screen width: 1 is just outside, 0 is in place.
 * `y` is its distance from the top of the visible page, so blocks follow one another downwards.
 */
export function arrivalOffset(clock: number, y: number) {
  "worklet";
  const beat = Math.max(0, Math.min(5, y / BEAT_HEIGHT));
  const p = (clock - START - beat * BEAT) / TRAVEL;
  if (p <= 0) return 1;
  if (p >= 1) return 0;
  // A fast start that passes its place by a few points, then settles.
  return -(2.1 * Math.pow(p - 1, 3) + 1.1 * Math.pow(p - 1, 2));
}

/** 1 when the new tab is to the right of the old one, -1 to the left, 0 when there is no change. */
export function arrivalDirection(from: number | undefined, to: number) {
  return from === undefined ? 0 : Math.sign(to - from);
}

/** How far a block has come up, 0 to 1, when its top is `inside` points above the screen's bottom. */
export function riseShare(inside: number) {
  "worklet";
  const t = Math.max(0, Math.min(1, (inside - 30) / 150));
  return t * t * (3 - 2 * t);
}
