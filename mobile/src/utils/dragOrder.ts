/** The arithmetic of dragging a row up or down a list. Pure. */

export function moveItem<T>(list: T[], from: number, to: number): T[] {
  const out = list.slice();
  const [it] = out.splice(from, 1);
  out.splice(to, 0, it);
  return out;
}

/** The slot a row dragged `dy` from `from` lands in: past a neighbour's middle. */
export function dropSlot(heights: number[], from: number, dy: number): number {
  let to = from;
  let passed = 0;
  const step = dy > 0 ? 1 : -1;
  for (let i = from + step; i >= 0 && i < heights.length; i += step) {
    if (Math.abs(dy) <= passed + heights[i] / 2) break;
    passed += heights[i];
    to = i;
  }
  return to;
}

/** How a resting row moves aside: -1 up, 1 down, 0 stays. */
export function slotShift(pos: number, from: number, to: number): -1 | 0 | 1 {
  if (pos > from && pos <= to) return -1;
  if (pos < from && pos >= to) return 1;
  return 0;
}
