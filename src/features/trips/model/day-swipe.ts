/**
 * The day cards of the itinerary lie side by side in slots. `at` is the slot in view, with fractions
 * while a finger or a spring moves the cards. Neighbouring days lie in neighbouring slots; a day
 * chosen from further away gets the slot right beside the one it replaces.
 */
export type DayPlace = { day: string; slot: number };
/** The chosen day, and the days still on their way out. */
export type DayTrack = DayPlace & { trail: DayPlace[] };

export const DAY_SPRING = { stiffness: 150, damping: 23, mass: 1 };
/** Room between two cards: more than the page gutter, so the next one is out of sight at rest. */
export const DAY_GAP = 24;
/** A flick faster than this, in points per second, turns the day however short it is. */
const FLICK = 420;
const FAR = 0.3;
/** How far each row of the arriving card trails the one above it. */
const TRAIL = 26;

export function dayAt(track: DayTrack, order: string[], slot: number): string | undefined {
  if (slot === track.slot) return track.day;
  return track.trail.find((place) => place.slot === slot)?.day ?? order[order.indexOf(track.day) + slot - track.slot];
}

/** Moves on to `day`: back to its slot when it is still in sight, else to the slot beside this one. */
export function goToDay(track: DayTrack, order: string[], day: string): DayTrack {
  if (day === track.day) return track;
  const here = { day: track.day, slot: track.slot };
  const known = track.trail.find((place) => place.day === day);
  const slot = known?.slot ?? track.slot + (order.indexOf(day) < order.indexOf(track.day) ? -1 : 1);
  return { day, slot, trail: [...track.trail.filter((place) => place.slot !== slot && place.day !== day), here] };
}

/** The cards to draw: the chosen day, the ones on their way out and, with `near`, both neighbours. */
export function daysInView(track: DayTrack, order: string[], near: boolean): DayPlace[] {
  const places: DayPlace[] = [{ day: track.day, slot: track.slot }, ...track.trail];
  if (near)
    for (const slot of [track.slot - 1, track.slot + 1]) {
      const day = dayAt(track, order, slot);
      if (day && !places.some((place) => place.day === day || place.slot === slot)) places.push({ day, slot });
    }
  return places;
}

/** Where a drag of `dx` that started at `from` puts the cards; they give a little past both ends. */
export function dragDay(from: number, dx: number, step: number, first: number, last: number) {
  "worklet";
  const at = from - dx / step;
  if (at < first) return first + Math.max(-1, at - first) * 0.22;
  if (at > last) return last + Math.min(1, at - last) * 0.22;
  return at;
}

/** The slot a released drag comes to rest in: at most one day from `slot`, the chosen one. */
export function settleDay(at: number, slot: number, velocity: number, first: number, last: number) {
  "worklet";
  const moved = at - slot;
  const flick = velocity < -FLICK ? 1 : velocity > FLICK ? -1 : 0;
  // A flick against the way the card has gone puts it back.
  const way = flick !== 0 ? (flick * moved < 0 ? 0 : flick) : Math.abs(moved) > FAR ? Math.sign(moved) : 0;
  return Math.max(first, Math.min(last, slot + way));
}

/** The chip under `slot`: days on their way out keep their own. */
function chipAt(slot: number, chosen: { slot: number; chip: number }, trail: { slot: number; chip: number }[]) {
  "worklet";
  for (const place of trail) if (place.slot === slot && slot !== chosen.slot) return place.chip;
  return chosen.chip + slot - chosen.slot;
}

/** The green pill over the day chips, in chips: its front edge runs ahead and the back one follows. */
export function dayPill(at: number, chosen: { slot: number; chip: number }, trail: { slot: number; chip: number }[], last: number) {
  "worklet";
  const low = Math.floor(at);
  const p = at - low;
  const a = Math.max(0, Math.min(last, chipAt(low, chosen, trail)));
  const b = p > 0 ? Math.max(0, Math.min(last, chipAt(low + 1, chosen, trail))) : a;
  const front = Math.min(1, p * 1.45);
  const back = Math.max(0, p * 1.45 - 0.45);
  const [left, right] = b >= a ? [back, front] : [front, back];
  return { left: a + (b - a) * left, right: a + (b - a) * right + 1 };
}

/** Sideways offset of row `index` on a card that arrives in `slot`. */
export function rowTrail(at: number, slot: number, index: number) {
  "worklet";
  const away = Math.max(-1, Math.min(1, slot - at));
  return Math.sign(away) * away * away * Math.min(index, 6) * TRAIL;
}
