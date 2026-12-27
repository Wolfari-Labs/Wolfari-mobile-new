import { clamp, mix, part, type Box } from "../../shell/model/page-flight.ts";

/**
 * A photo of the place list that grows into the header of the place page and shrinks back into its
 * row. `t`: 0 in the list, 1 on the page. `dx`, `dy`: how far a finger has pulled the open page.
 * Pure worklets, in window points.
 */
export const HEAD = 300;
export const THUMB_RADIUS = 14;
export const OPEN_SPRING = { stiffness: 200, damping: 24, mass: 1 };
export const CLOSE_SPRING = { stiffness: 260, damping: 31, mass: 1 };
/** How far to pull, or how fast to flick, to go back to the list. */
const LET_GO = 110;
const FLICK = 700;

export function letsGo(dy: number, speed: number) {
  "worklet";
  return dy > LET_GO || (dy > 0 && speed > FLICK);
}

/** Place of the photo inside the page. `scroll`: how far the page has been read before going back. */
export function photoPose(t: number, from: Box, width: number, dx: number, dy: number, scroll: number) {
  "worklet";
  const pull = Math.max(0, dy);
  const size = 1 - Math.min(0.32, pull / 1100);
  t = Math.max(0, t); // The closing spring dips below its goal; the photo stops at its row.
  return {
    left: mix(from.x, (width * (1 - size)) / 2 + dx * 0.6, t),
    top: mix(from.y + scroll, dy * 0.8, t),
    width: mix(from.width, width * size, t),
    height: mix(from.height, HEAD * size, t),
    borderRadius: mix(THUMB_RADIUS, Math.min(26, pull * 0.25), clamp(t)),
  };
}

/** Everything around the photo: the page colour behind it, its shade, and the texts and buttons. */
export function pageFade(t: number, dy: number) {
  "worklet";
  const pull = Math.max(0, dy);
  return {
    page: part(t, 0.05, 0.75) * (1 - 0.85 * clamp(pull / 380)),
    shade: part(t, 0.35, 1) * (1 - 0.8 * clamp(pull / 160)),
    content: part(t, 0.8, 1) * (1 - clamp(pull / LET_GO)),
  };
}

/** The list steps back a little while the page is open. */
export function listScale(t: number, dy: number) {
  "worklet";
  return 1 - 0.05 * clamp(t) * (1 - clamp(dy / 500));
}
