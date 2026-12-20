/** Geometry for drag-to-reorder in a wrapping row of chips. */

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * Where a dragged item would be inserted (0…n, "before item p") for a pointer
 * at (x, y). Picks the row the pointer is on (or the nearest row), then the
 * gap nearest the pointer within that row.
 */
export function insertionPoint(boxes: readonly Box[], x: number, y: number): number {
  if (boxes.length === 0) return 0;
  const rowDistance = (b: Box) => (y < b.top ? b.top - y : y > b.top + b.height ? y - b.top - b.height : 0);
  const best = Math.min(...boxes.map(rowDistance));
  // Chips on the chosen row, in order.
  const row = boxes.map((b, i) => ({ b, i })).filter(({ b }) => rowDistance(b) === best);
  for (const { b, i } of row) {
    if (x < b.left + b.width / 2) return i;
  }
  return row.at(-1)!.i + 1;
}

/** Final index of an item moved from `from` to insertion point `point`. */
export function targetIndex(from: number, point: number): number {
  return point > from ? point - 1 : point;
}

/** True when dropping at `point` would leave the order unchanged. */
export function isNoMove(from: number, point: number): boolean {
  return point === from || point === from + 1;
}
