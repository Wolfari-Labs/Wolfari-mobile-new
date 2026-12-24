import { mix, part } from "../shell/model/page-flight.ts";

/**
 * How the home page follows the scroll: the cover of the current trip rides up, stops under the
 * status bar and folds into a low bar. Pure worklets, in points.
 */

/** Height of the folded cover. */
export const BAR_HEIGHT = 76;
/** Space between the safe area and the folded cover. */
export const BAR_TOP = 8;

function soft(t: number) {
  "worklet";
  return t * t * (3 - 2 * t);
}

/** `start`: scroll at which the cover reaches its stop. `height`: its full height. */
export function heroPose(scroll: number, start: number, height: number) {
  "worklet";
  const past = Math.max(0, scroll - start);
  const range = Math.max(1, height - BAR_HEIGHT);
  const p = Math.min(1, past / range);
  return {
    /** 0: open, 1: folded. */
    p,
    /** The bottom edge keeps scrolling while the content inside stays at the stop. */
    inside: Math.min(past, range),
    /** Once folded, the whole bar stays at the stop. */
    whole: past - Math.min(past, range),
    name: soft(p),
    ticket: 1 - part(p, 0.12, 0.5),
    links: 1 - part(p, 0.4, 0.62),
    details: part(p, 0.8, 1),
    tint: mix(0, 0.45, p),
  };
}

/** The dotted route on the green card: where the plane is for this scroll, in a 350 x 150 box. */
export const ROUTE = "M196 96Q262 100 318 40";
export function routePose(scroll: number) {
  "worklet";
  const t = soft(part(scroll, 60, 380));
  const rest = 1 - t;
  return {
    x: rest * rest * 196 + 2 * rest * t * 262 + t * t * 318,
    y: rest * rest * 96 + 2 * rest * t * 100 + t * t * 40,
    angle: (Math.atan2(rest * 4 - t * 60, rest * 66 + t * 56) * 180) / Math.PI,
  };
}
