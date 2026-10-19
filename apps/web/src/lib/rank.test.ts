import { describe, expect, it } from "vitest";
import { byRank, rankAtEnd, rankForMove, seedRanks } from "./rank";

const col = (...ranks: string[]) =>
  ranks.map((rank, i) => ({ id: `t${i}`, rank }));

describe("rank", () => {
  it("seeds strictly increasing ranks", () => {
    const ranks = seedRanks(30);
    expect([...ranks].sort()).toEqual(ranks);
    expect(new Set(ranks).size).toBe(30);
  });

  it("puts a new task after the last one", () => {
    const column = col(...seedRanks(3));
    expect(rankAtEnd(column) > column[2].rank).toBe(true);
    expect(rankAtEnd([])).toBeTruthy();
  });

  it("moves a card between two neighbours without touching them", () => {
    const column = col(...seedRanks(4));
    const before = column.map((t) => t.rank);
    const rank = rankForMove(column, "x", 2);
    expect(rank > before[1] && rank < before[2]).toBe(true);
    expect(column.map((t) => t.rank)).toEqual(before);
  });

  it("moves to the top, the bottom and into an empty column", () => {
    const column = col(...seedRanks(3));
    expect(rankForMove(column, "x", 0) < column[0].rank).toBe(true);
    expect(rankForMove(column, "x", 99) > column[2].rank).toBe(true);
    expect(rankForMove([], "x", 0)).toBeTruthy();
  });

  it("ignores the moving task when it is already in the column (reorder)", () => {
    const column = col(...seedRanks(4)); // t0..t3
    // move t0 to index 2 of the others (t1, t2, t3) -> between t2 and t3
    const rank = rankForMove(column, "t0", 2);
    expect(rank > column[2].rank && rank < column[3].rank).toBe(true);
  });

  it("survives many repeated inserts between the same neighbours", () => {
    let column = col("a0", "a1");
    for (let i = 0; i < 40; i++) {
      const rank = rankForMove(column, `n${i}`, 1);
      column = [...column, { id: `n${i}`, rank }].sort(byRank);
    }
    const ranks = column.map((t) => t.rank);
    expect(new Set(ranks).size).toBe(ranks.length);
    expect(ranks[0]).toBe("a0");
    expect(ranks.at(-1)).toBe("a1");
  });

  it("breaks rank ties by id so the order is stable", () => {
    const a = { id: "a", rank: "a0" };
    const b = { id: "b", rank: "a0" };
    expect([b, a].sort(byRank)).toEqual([a, b]);
  });

  it("does not throw when two neighbours share a rank", () => {
    const column = [
      { id: "a", rank: "a0" },
      { id: "b", rank: "a0" },
      { id: "c", rank: "a1" },
    ];
    expect(() => rankForMove(column, "x", 1)).not.toThrow();
    const rank = rankForMove(column, "x", 1);
    expect(rank > "a0" && rank < "a1").toBe(true);
  });
});
