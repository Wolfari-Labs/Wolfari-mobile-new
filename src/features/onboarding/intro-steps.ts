import { clamp, easeBack, easeInOut, easeOut, mix, part } from "../shell/model/page-flight.ts";

/**
 * The three pages of the introduction hang on one number, `p`: 0 on the first page, 2 on the last.
 * A finger moves it directly, so every layer follows the finger. Pure worklets.
 */
export const STEPS = 3;
const LAST = STEPS - 1;
export const STEP_SPRING = { stiffness: 150, damping: 23, mass: 1 };

/** Beyond the first and the last page the drag resists. */
export function dragStep(p: number) {
  "worklet";
  if (p < 0) return p * 0.3;
  return p > LAST ? LAST + (p - LAST) * 0.3 : p;
}

/** The page a released drag goes to: the nearest, or the next one after a flick. `speed` in pages per second. */
export function settleStep(p: number, speed: number) {
  "worklet";
  const low = Math.max(0, Math.ceil(p) - 1);
  const high = Math.min(LAST, Math.floor(p) + 1);
  return Math.max(low, Math.min(high, Math.round(p + speed * 0.28)));
}

/** Entrance of the first page, in milliseconds: photos drop, the note is written, the stroke is painted. */
export const INTRO_MS = 1220;

export function photoDrop(ms: number, index: number) {
  "worklet";
  const t = part(ms, 160 + index * 150, 720 + index * 150);
  const away = 1 - easeBack(t);
  return { opacity: clamp(t / 0.35), y: -46 * away, scale: 1 + 0.14 * away, angle: (index % 2 ? -9 : 9) * away };
}
export function noteWriting(ms: number) {
  "worklet";
  return part(ms, 100, 720);
}
export function firstStroke(ms: number) {
  "worklet";
  return easeInOut(part(ms, 760, INTRO_MS));
}

/** Second page: the rows of the day take their places one after another. */
export function rowShown(p: number, index: number) {
  "worklet";
  return easeOut(part(1 - Math.abs(p - 1), 0.34 + index * 0.12, 0.7 + index * 0.1));
}

/** Third page: share of the fund that has come in, then the badges of who has paid. */
export function fundShare(p: number) {
  "worklet";
  return easeOut(part(1 - Math.abs(p - 2), 0.25, 1));
}
export function badgeScale(p: number, index: number) {
  "worklet";
  return Math.max(0, easeBack(part(1 - Math.abs(p - 2), 0.55 + index * 0.12, 0.8 + index * 0.1)));
}

/** Progress bar number `index`: how full it is, and how far it has turned into a finished one. */
export function barPose(p: number, index: number) {
  "worklet";
  return { fill: clamp(p - index + 1), past: clamp(p - index) };
}

/** The plane at the tip of the moving bar, seen only between two pages. */
export function tipPose(p: number, bar: number, gap: number) {
  "worklet";
  const index = Math.max(0, Math.min(LAST, Math.ceil(p - 0.0001)));
  const between = Math.min(p - Math.floor(p), Math.ceil(p) - p);
  return { x: index * (bar + gap) + bar * clamp(p - index + 1), opacity: p < 0 || p > LAST ? 0 : clamp(between * 9) };
}

/** Labels of the main button slide past one another. */
export function labelPose(p: number, index: number) {
  "worklet";
  return { opacity: clamp(1 - Math.abs(p - index) * 2), x: mix(0, 34, Math.max(-1, Math.min(1, index - p))) };
}
