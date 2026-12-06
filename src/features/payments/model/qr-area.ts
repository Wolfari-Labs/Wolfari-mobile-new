/**
 * The code's box in image pixels, or undefined when it is missing or implausible.
 * iOS reports Core Image coordinates, which start at the bottom of the picture.
 */
export function qrArea(bounds: { origin: { x: number; y: number }; size: { width: number; height: number } } | undefined,
  width: number, height: number, os: string): number[] | undefined {
  if (!bounds || !(width > 0) || !(height > 0)) return undefined;
  const { origin: { x, y }, size: { width: w, height: h } } = bounds;
  if (![x, y, w, h].every(Number.isFinite) || w <= 0 || h <= 0 || w * h > width * height * 0.7) return undefined;
  return [x, os === "ios" ? height - y - h : y, w, h];
}
