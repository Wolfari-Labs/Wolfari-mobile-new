/** Geometry of the price chart: bars, a smooth line through their tops and the alert limit. */
export type Scale = { low: number; high: number };

export const CHART_HEIGHT = 190;
/** Room above the highest bar for the plane that rides on the line. */
const TOP = 46;
export const BOTTOM = 178;
/** The line flies this far above the bars. */
export const RIDE = 24;
/** A dragged limit moves in steps of 10.000 ₫, the buttons in steps of 50.000 ₫. */
export const DRAG_STEP = 10_000;
export const BUTTON_STEP = 50_000;

/** Range of the chart. It leaves room to drag the limit below the lowest price seen. */
export function priceScale(prices: readonly number[], limit: number): Scale {
  const least = Math.min(...prices), most = Math.max(...prices);
  const span = Math.max(most - least, most * 0.08);
  const low = limit > 0 ? Math.min(least - 0.6 * span, limit - 0.15 * span) : least - 0.6 * span;
  return { low: Math.max(0, low), high: Math.max(most + 0.15 * span, limit + 0.05 * span) };
}
export function priceY(price: number, { low, high }: Scale) {
  "worklet";
  return BOTTOM - ((price - low) / (high - low)) * (BOTTOM - TOP);
}
/** The limit under a finger at `y`, kept inside the chart and rounded. */
export function limitAt(y: number, { low, high }: Scale) {
  "worklet";
  const price = low + ((BOTTOM - y) / (BOTTOM - TOP)) * (high - low);
  const step = DRAG_STEP;
  return Math.max(Math.ceil(Math.max(low, 1) / step), Math.min(Math.floor(high / step), Math.round(price / step))) * step;
}
/** The line of the limit; one typed outside the range waits at the edge. */
export function limitY(limit: number, scale: Scale) {
  "worklet";
  return Math.max(16, Math.min(CHART_HEIGHT - 10, priceY(limit, scale)));
}
export function barX(position: number, count: number, width: number) {
  "worklet";
  return ((position + 0.5) * width) / count;
}
/** Bar under a finger at `x`, as a position between the bars. */
export function positionAt(x: number, count: number, width: number) {
  "worklet";
  return Math.max(0, Math.min(count - 1, (x / width) * count - 0.5));
}
/** Price on the smooth line at a position between the bars (Catmull-Rom). */
export function priceOn(prices: readonly number[], position: number) {
  "worklet";
  const last = prices.length - 1;
  const i = Math.max(0, Math.min(last - 1, Math.floor(position)));
  const t = Math.max(0, Math.min(1, position - i));
  const b = prices[i], c = prices[Math.min(last, i + 1)];
  const a = prices[Math.max(0, i - 1)], d = prices[Math.min(last, i + 2)];
  return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
}
/** The plane on the line: where it is and how it leans. */
export function ridePose(prices: readonly number[], position: number, scale: Scale, width: number) {
  "worklet";
  const count = prices.length;
  const y = (at: number) => priceY(priceOn(prices, at), scale) - RIDE;
  const before = Math.max(0, position - 0.05), after = Math.min(count - 1, position + 0.05);
  return {
    x: barX(position, count, width),
    y: y(position),
    angle: (Math.atan2(y(after) - y(before), barX(after, count, width) - barX(before, count, width) || 1) * 180) / Math.PI,
  };
}
/** The dotted line from the first bar up to the plane. */
export function ridePath(prices: readonly number[], position: number, scale: Scale, width: number) {
  "worklet";
  const steps = Math.max(1, Math.ceil(position * 8));
  let path = "";
  for (let i = 0; i <= steps; i += 1) {
    const at = (position * i) / steps;
    path += `${i ? "L" : "M"}${barX(at, prices.length, width).toFixed(1)} ${(priceY(priceOn(prices, at), scale) - RIDE).toFixed(1)}`;
  }
  return path;
}

/** The alert fires only for a price below the limit, as the server checks it. */
export const isBelow = (price: number, limit: number) => limit > 0 && price < limit;

/** "1.550k": the limit on its tag. */
export function kLabel(price: number) {
  return `${Math.round(price / 1000).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".")}k`;
}

/** The limit after a press of − or +, kept a whole step and above zero. */
export function stepLimit(limit: number, direction: -1 | 1) {
  const next = (Math.round(limit / BUTTON_STEP) + direction) * BUTTON_STEP;
  return Math.max(BUTTON_STEP, next);
}

/** What the limit means for the prices seen: `count` of `total` below it, and today's price. */
export function limitNote(prices: readonly number[], today: number | undefined, limit: number, unit: string) {
  if (!limit || today === undefined) return { below: false, count: 0, total: prices.length };
  const count = prices.filter((price) => isBelow(price, limit)).length;
  return { below: isBelow(today, limit), count, total: prices.length, unit };
}
