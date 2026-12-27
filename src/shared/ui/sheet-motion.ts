/**
 * How the bottom sheet follows a finger. `at` is how far it is up: 0 is below the screen, 1 is open.
 * Pure worklets, in points.
 */

export const SHEET_SPRING = { stiffness: 420, damping: 34, mass: 1 };
/** A downward flick faster than this closes the sheet however short it is. */
const FLICK = 600;
/** Let go with less than this much of it showing and it closes, unless it is on its way back up. */
const ENOUGH = 0.67;
const BACK_UP = -300;

/** Where a drag of `dy` leaves a sheet that was at `from`; above its full height it only gives a little. */
export function dragSheet(from: number, dy: number, height: number) {
  "worklet";
  const at = from - dy / height;
  return at > 1 ? 1 + (at - 1) * 0.15 : at;
}

export function sheetCloses(at: number, velocity: number) {
  "worklet";
  return velocity > FLICK || (at < ENOUGH && velocity > BACK_UP);
}

/** Time to leave the screen: a flick goes on at the speed of the finger. */
export function sheetLeaveMs(at: number, velocity: number, height: number) {
  "worklet";
  if (velocity <= 0) return 200;
  return Math.max(110, Math.min(200, ((Math.max(0, at) * height) / velocity) * 1000));
}
