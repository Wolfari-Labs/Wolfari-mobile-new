/**
 * The pile of trip cards on the home page. `at` is the card on top, with fractions while a finger
 * holds it: 0.5 is halfway between the first and the second card. Pure worklets, in points.
 */

/** How far one card must travel to give way to the next. */
export const DECK_STEP = 330;
export const DECK_SPRING = { stiffness: 150, damping: 21, mass: 1 };
/** How far the edge of each lower card shows under the one above. */
export const DECK_PEEK = 13;
/** Cards deeper than this all lie in the same place. */
export const DECK_DEPTH = 2.4;
/** A flick faster than this turns a card however short it is. */
const FLICK = 420;
const FAR = 0.24;

/** The top card for a drag of `dx` that started at `from`; the pile gives a little at both ends. */
export function dragDeck(from: number, dx: number, count: number) {
  "worklet";
  const at = from - dx / DECK_STEP;
  const last = count - 1;
  if (at < 0) return at * 0.3;
  if (at > last) return last + (at - last) * 0.3;
  return at;
}

/** The card a released drag comes to rest on. */
export function settleDeck(at: number, from: number, velocity: number, count: number) {
  "worklet";
  const moved = at - from;
  const way = velocity < -FLICK ? 1 : velocity > FLICK ? -1 : Math.abs(moved) > FAR ? Math.sign(moved) : 0;
  const goal = way > 0 ? Math.ceil(at) : way < 0 ? Math.floor(at) : Math.round(from);
  return Math.max(0, Math.min(count - 1, goal));
}

/** How far the top card is off the pile, 0 to 1: its shadow comes with the first bit of a swipe. */
export function deckLift(index: number, at: number) {
  "worklet";
  return Math.max(0, Math.min(1, (at - index) * 5));
}

/** Card `index`: turned cards fly off to the left, the others wait underneath and come up. */
export function deckPose(index: number, at: number, width: number) {
  "worklet";
  const under = index - at;
  if (under < 0) {
    const gone = Math.min(1.15, -under);
    return {
      x: -gone * (width + 58),
      y: -gone * 16,
      angle: -gone * 9,
      scale: 1,
      photo: gone * 30,
      words: gone * 70,
      shade: 0,
      seen: gone < 1.08,
    };
  }
  const depth = Math.min(under, DECK_DEPTH);
  const near = Math.min(1, depth);
  return { x: 0, y: depth * DECK_PEEK, angle: 0, scale: 1 - depth * 0.055, photo: -near * 22, words: near * 26, shade: depth * 0.16, seen: true };
}
