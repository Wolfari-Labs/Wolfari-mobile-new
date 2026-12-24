/**
 * The month pages of the trip calendar as a pad of paper: dragging up turns the page over its top
 * edge to show the next month, dragging down brings the previous one back. Pure worklets.
 * `pos` is the month shown, as year * 12 + month, and moves smoothly between whole months.
 */

export const monthIndex = (year: number, month: number) => year * 12 + month;
export const fromIndex = (index: number) => ({ year: Math.floor(index / 12), month: ((index % 12) + 12) % 12 });

/** How far a drag of `dy` points on a page `height` tall turns the pages. */
export const TURN = 1.35;
/** The spring of the pages: firm, settles without a bounce past the edge. */
export const PAGE_SPRING = { stiffness: 110, damping: 19, mass: 1 };
/** Seconds: when the trip band of row `k` starts to grow, and how long it grows. */
export const BAND = { start: 0.06, row: 0.28, grow: 0.4 };

/** Where page `index` is for `pos`: turned over (`p`), or still under the pages before it (`deep`). */
export function pagePose(pos: number, index: number) {
  "worklet";
  const p = Math.max(0, Math.min(1, pos - index));
  const deep = Math.max(0, Math.min(1, index - pos));
  return {
    angle: p * 112,
    scale: 1 - deep * 0.03,
    opacity: 1 - Math.max(0, (p - 0.62) / 0.3),
    shade: Math.min(1, p * 1.5 + deep * 0.35),
    hidden: p >= 0.94 || index - pos > 1.02,
  };
}

/** `pos` while a finger drags: no further than one page either way, with a little give at the ends. */
export function dragPos(start: number, base: number, dy: number, height: number) {
  "worklet";
  const raw = start - (dy / height) * TURN;
  if (raw < base - 1) return base - 1 - (base - 1 - raw) * 0.2;
  if (raw > base + 1) return base + 1 + (raw - base - 1) * 0.2;
  return raw;
}

/** The page to settle on after a drag: a quick flick turns it, otherwise the nearer one wins. */
export function settlePage(pos: number, base: number, speed: number) {
  "worklet";
  const goal = speed > 0.9 ? Math.ceil(pos) : speed < -0.9 ? Math.floor(pos) : Math.round(pos);
  return Math.max(base - 1, Math.min(base + 1, goal));
}

/** How much of a cell's trip band is drawn, `t` seconds after the page came to rest. */
export function bandShare(t: number, row: number, column: number) {
  "worklet";
  const share = (t - BAND.start - row * BAND.row) / BAND.grow;
  return Math.max(0, Math.min(1, share * 7 - column));
}
