import { mix, part } from "../shell/model/page-flight.ts";

/**
 * The plane that reads every notification on its way down: it weaves from side to side, one turn
 * every two rows, then leaves to the right. Pure worklets, in points of the page on screen.
 */
export type Route = { top: number; bottom: number; width: number };

/** The clock runs from 0 to `END`: 1 is the last row, the rest is the way out. */
export const END = 1.25;
export const flightMs = (rows: number) => (340 * rows + 500) * END;

const TURN = 96;

function along({ top, bottom, width }: Route, t: number) {
  "worklet";
  const y = mix(top, bottom, t);
  return { x: width / 2 + Math.sin(((y - top) / TURN) * Math.PI + 0.5) * Math.min(138, width / 2 - 44), y };
}

export function readerPose(route: Route, clock: number) {
  "worklet";
  const t = Math.min(1, clock);
  const { x, y } = along(route, t);
  const next = along(route, t + 0.01);
  const away = part(clock, 1, 1.2);
  return {
    x: x + away * (route.width - x + 60),
    y: y - away * 40,
    angle: away > 0 ? -8 : (Math.atan2(next.y - y, next.x - x) * 180) / Math.PI,
    flip: away === 0 && next.x < x ? -1 : 1,
    trailOpacity: 1 - part(clock, 1, END),
  };
}

export function readerTrail(route: Route, clock: number) {
  "worklet";
  const t = Math.min(1, clock);
  const start = along(route, 0);
  let path = `M${start.x} ${start.y}`;
  for (let at = 0.015; at <= t; at += 0.015) {
    const { x, y } = along(route, at);
    path += `L${x.toFixed(1)} ${y.toFixed(1)}`;
  }
  return path;
}
