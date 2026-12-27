import { clamp, easeBack, easeInOut, easeOut, part } from "../shell/model/page-flight.ts";

/**
 * The letter of "check your mail" turns into the flag of "verified". `ms` runs from the moment the
 * new page takes over; moves are in units of the 250 x 230 scene. Pure worklets.
 */
export const RAISE_MS = 1240;
const LENGTH = 1150;

export function letterPose(ms: number) {
  "worklet";
  const t = part(ms, 0, LENGTH * 0.34);
  const scale = t < 0.4 ? 1 + 0.16 * easeOut(t / 0.4) : 1.16 * (1 - easeInOut(part(t, 0.4, 1)));
  return { opacity: t < 1 ? 1 : 0, y: -10 * easeOut(t), scale: Math.max(scale, 0.001) };
}
/** Share of the way from the place of the art on the old page to its place on the new one. */
export function liftLeft(ms: number) {
  "worklet";
  return 1 - easeInOut(part(ms, 0, LENGTH * 0.42));
}
export function landscapePose(ms: number) {
  "worklet";
  const t = ms / LENGTH;
  return { cloud: 1 - part(t, 0, 0.2), hills: 16 * (1 - easeBack(part(t, 0.1, 0.5))), sun: 46 * (1 - easeBack(part(t, 0.24, 0.66))) };
}
export function flagPose(ms: number) {
  "worklet";
  const t = ms / LENGTH;
  return {
    pole: Math.max(0.001, easeOut(part(t, 0.38, 0.58))),
    poleShown: t > 0.38 ? 1 : 0,
    cloth: Math.max(0.001, easeBack(part(t, 0.54, 0.82))),
    clothShown: t > 0.54 ? 1 : 0,
    wave: Math.sin(t * 22) * 7 * (1 - part(t, 0.6, 1)),
  };
}
/** The four friends hop one after another. */
export function friendHop(ms: number, index: number) {
  "worklet";
  return -7 * Math.sin(Math.PI * easeInOut(part(ms, 620 + index * 80, 980 + index * 80)));
}
export function noteShown(ms: number) {
  "worklet";
  return part(ms / LENGTH, 0.66, 1);
}
export function strokePainted(ms: number) {
  "worklet";
  return easeInOut(clamp((ms - 760) / 460));
}
