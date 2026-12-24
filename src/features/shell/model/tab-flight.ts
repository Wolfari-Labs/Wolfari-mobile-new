/**
 * Geometry of the plane that carries the selection between tabs. Pure worklets: x and y are the
 * plane's centre, in points from the top-left corner of the tab bar.
 */

/** Padding plus border around the tab cells. */
export const BAR_INSET = 6;
/** Height of the plane when it touches the selected tab, and while a finger carries it. */
export const LAND_Y = 9;
export const CARRY_Y = -30;
/** Room above the bar that the highest curve needs. */
export const FLIGHT_HEADROOM = 72;

export type Flight = { fromX: number; fromY: number; toX: number; toY: number; flip: number };

export function tabCentre(index: number, width: number, count: number) {
  "worklet";
  return BAR_INSET + ((width - BAR_INSET * 2) / count) * (index + 0.5);
}

export function nearestTab(x: number, width: number, count: number) {
  "worklet";
  if (width <= BAR_INSET * 2) return 0;
  const index = Math.floor((x - BAR_INSET) / ((width - BAR_INSET * 2) / count));
  return Math.max(0, Math.min(count - 1, index));
}

/** Longer hops take slightly longer, always under half a second. */
export function flightMs(flight: Flight) {
  "worklet";
  return Math.min(480, 340 + Math.abs(flight.toX - flight.fromX) * 0.5);
}

/** Where the plane is at `t` (0 to 1) of its curve, which way it points and the trail behind it. */
export function flightPose({ fromX, fromY, toX, toY, flip }: Flight, t: number) {
  "worklet";
  const span = Math.abs(toX - fromX);
  // A drop onto the tab right below is a short glide, not a loop.
  const glide = span < 24;
  const topX = (fromX + toX) / 2;
  const topY = glide ? (fromY + toY) / 2 : Math.min(fromY, toY) - 34 - Math.min(span, 260) * 0.16;
  const ax = fromX + (topX - fromX) * t;
  const ay = fromY + (topY - fromY) * t;
  const bx = topX + (toX - topX) * t;
  const by = topY + (toY - topY) * t;
  // The trail is drawn in a layer that starts above the bar.
  const top = FLIGHT_HEADROOM;
  const x = ax + (bx - ax) * t;
  const y = ay + (by - ay) * t;
  const angle = glide ? (flip < 0 ? 172 : 8) : (Math.atan2(by - ay, bx - ax) * 180) / Math.PI;
  return { x, y, angle, trail: `M${fromX} ${fromY + top}Q${ax} ${ay + top} ${x} ${y + top}` };
}
