export type OrderFrame = { y: number; height: number };
export const ORDER_ROW_GAP = 12;
export const ORDER_LIST_PADDING = 0;
export const ORDER_HOLD_MS = 250;

/** Rebuild positions after every reorder; keyed rows may not emit a new layout. */
export function orderFrames(ids: string[], measured: ReadonlyMap<string, OrderFrame>) {
  const frames = new Map<string, OrderFrame>();
  let y = ORDER_LIST_PADDING;
  for (const id of ids) {
    const height = measured.get(id)?.height;
    if (!height || !Number.isFinite(height) || height <= 0 || frames.has(id)) return;
    frames.set(id, { y, height });
    y += height + ORDER_ROW_GAP;
  }
  return frames;
}

export function dragPosition(ids: string[], frames: ReadonlyMap<string, OrderFrame>, id: string, delta: number) {
  const origin = frames.get(id), first = frames.get(ids[0]), last = frames.get(ids[ids.length - 1]);
  if (!origin || !first || !last || !Number.isFinite(delta)) return;
  const translation = Math.max(first.y - origin.y, Math.min(last.y + last.height - origin.y - origin.height, delta));
  const center = origin.y + origin.height / 2 + delta;
  let index = ids.indexOf(id), distance = Infinity;
  ids.forEach((candidate, position) => {
    const frame = frames.get(candidate);
    if (frame && Math.abs(center - frame.y - frame.height / 2) < distance) {
      distance = Math.abs(center - frame.y - frame.height / 2);
      index = position;
    }
  });
  return { translation, index };
}

export function dragScrollOffset(offset: number, pointerY: number, viewportHeight: number, contentHeight: number, bottomInset = 0) {
  if (![offset, pointerY, viewportHeight, contentHeight].every(Number.isFinite) || viewportHeight <= 0) return offset;
  // The floating action bar covers the bottom of the ScrollView while editing.
  const visibleHeight = Math.max(0, viewportHeight - bottomInset);
  const edge = Math.min(52, visibleHeight / 3);
  const speed = pointerY < edge ? -9 : pointerY > visibleHeight - edge ? 9 : 0;
  return Math.max(0, Math.min(Math.max(0, contentHeight - viewportHeight), offset + speed));
}

/** Distance the dragged row travels to sit exactly in its drop slot (variable heights). */
export function settleOffset(ids: string[], frames: ReadonlyMap<string, OrderFrame>, from: number, to: number) {
  const origin = frames.get(ids[from]), target = frames.get(ids[to]);
  if (!origin || !target || from === to) return 0;
  return to > from ? target.y + target.height - origin.y - origin.height : target.y - origin.y;
}

/** How far a resting row slides to make room while another row is dragged over it. */
export function shiftFor(index: number, from: number, to: number, gap: number) {
  "worklet"; // Runs inside an animated style on the UI thread.
  if (from < 0 || index === from) return 0;
  if (from < to && index > from && index <= to) return -gap;
  if (from > to && index < from && index >= to) return gap;
  return 0;
}

/**
 * Times belong to places in the list, not to rows. How far the time of place `index` moves while
 * the row `from` is held over `to`: only as much as the rows above it differ in height.
 */
export function slotShift(index: number, from: number, to: number, heights: readonly number[]) {
  "worklet";
  if (from < 0 || index <= Math.min(from, to) || index > Math.max(from, to)) return 0;
  return from < to ? heights[index] - heights[from] : heights[from] - heights[index - 1];
}

/** The lifted card follows a finger sideways, but not its small wobble. */
export function sideways(dx: number) {
  return Math.sign(dx) * (Math.abs(dx) < 24 ? Math.abs(dx) * 0.4 : Math.abs(dx) - 14.4);
}

export type DropTarget = { day: string; x: number; y: number; width: number; height: number };

/** The day under the finger, with a little room around each one. */
export function targetAt(targets: readonly DropTarget[], x: number, y: number) {
  return targets.find((box) => x > box.x - 4 && x < box.x + box.width + 4 && y > box.y - 14 && y < box.y + box.height + 14);
}
