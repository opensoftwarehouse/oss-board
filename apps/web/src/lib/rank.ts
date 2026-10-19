import { generateKeyBetween, generateNKeysBetween } from "fractional-indexing";

type Ranked = { id: string; rank: string };

/** Stable order inside a column: rank first, id breaks ties from concurrent inserts. */
export function byRank(a: Ranked, b: Ranked): number {
  if (a.rank !== b.rank) return a.rank < b.rank ? -1 : 1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/** Ranks for a freshly seeded column of `count` tasks. */
export function seedRanks(count: number): string[] {
  return generateNKeysBetween(null, null, count);
}

/** A rank after every task in the column. */
export function rankAtEnd(column: Ranked[]): string {
  const last = [...column].sort(byRank).at(-1);
  return generateKeyBetween(last?.rank ?? null, null);
}

/**
 * The rank for moving `movingId` so it lands at `index` of `column`.
 * `column` is the destination column as displayed (it may or may not contain
 * the moving task). Only the moved task changes; neighbours keep their ranks.
 */
export function rankForMove(
  column: Ranked[],
  movingId: string,
  index: number,
): string {
  const others = column.filter((t) => t.id !== movingId).sort(byRank);
  const at = Math.max(0, Math.min(index, others.length));
  const before = others[at - 1]?.rank ?? null;
  const after = others[at]?.rank ?? null;
  try {
    return generateKeyBetween(before, after);
  } catch {
    // Neighbours share a rank (two clients inserted at the same spot): go between
    // the earlier one and the next strictly greater rank.
    const next = others
      .slice(at)
      .find((t) => before === null || t.rank > before);
    return generateKeyBetween(before, next?.rank ?? null);
  }
}
