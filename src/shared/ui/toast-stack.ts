/** Where each toast sits above the bottom of the screen. Pure, newest toast first. */
export type StackItem = { pill: boolean; height: number };
export type StackPlace = {
  /** Distance from the bottom of the stack to the bottom of this toast. */
  offset: number;
  height: number;
  scale: number;
  opacity: number;
  /** How many cards lie on top of it; 0 shows in full. */
  depth: number;
};

export const STACK_GAP = 8;
/** How far a card looks out above the one that covers it. */
export const PEEK = 10;

/**
 * Cards pile up behind the newest one and take its height, so only their top edge shows. Pills are
 * too small to cover a card, so they always stand on their own. `expanded` lists everything.
 */
export function stackPlaces(items: readonly StackItem[], expanded: boolean): StackPlace[] {
  let top = 0;
  let front: StackPlace | undefined;
  let depth = 0;
  return items.map(({ pill, height }) => {
    if (front && !pill && !expanded) {
      depth += 1;
      return { offset: front.offset + PEEK * depth, height: front.height, scale: 1 - 0.05 * depth, opacity: 1 - 0.2 * depth, depth };
    }
    const place = { offset: top, height, scale: 1, opacity: 1, depth: 0 };
    top += height + STACK_GAP;
    if (!pill && !front) {
      front = place;
      if (!expanded) top += PEEK * Math.max(0, items.filter((item) => !item.pill).length - 1);
    }
    return place;
  });
}
