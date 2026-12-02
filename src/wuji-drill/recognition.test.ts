import { describe, expect, it } from "vitest";
import { applyMove } from "../core/cube";
import { CFOP_CASES } from "../learning/cfop-library";
import { BAR_SOURCE, rotateFixture, rotateTopIndex, TOP_SOURCE, withAuf } from "./recognition";

describe("last-layer diagram rotation", () => {
  it("follows one U from the same move model as the exhibition", () => {
    const chars = Array.from({ length: 54 }, () => ".");
    chars[2 * 9] = "L";
    chars[2 * 9 + 1] = "M";
    chars[2 * 9 + 2] = "R";
    chars[7] = "F";
    const moved = applyMove(chars.join(""), "U");
    expect(moved.slice(4 * 9, 4 * 9 + 3)).toBe("LMR");
    expect(moved[3]).toBe("F");
    const fixture = rotateFixture({ kind: "oll", top: "0000000F0", bars: "000000LMR000" }, 1);
    expect(fixture.kind === "oll" && fixture.top[3]).toBe("F");
    expect(fixture.kind === "oll" && fixture.bars.slice(9, 12)).toBe("LMR");
    expect(TOP_SOURCE[3]).toBe(7);
    expect(BAR_SOURCE.slice(9, 12)).toEqual([6, 7, 8]);
  });

  it("returns every chart diagram to itself after four U turns", () => {
    for (const item of CFOP_CASES) {
      if (item.recognitionFixture.kind === "f2l") {
        expect(withAuf(item, 3)).toBe(item);
        continue;
      }
      expect(rotateFixture(item.recognitionFixture, 4)).toEqual(item.recognitionFixture);
      const once = rotateFixture(item.recognitionFixture, 1);
      if (once.kind === "pll") {
        for (const cycle of once.cycles) for (const index of cycle) expect(index).toBeGreaterThanOrEqual(0);
        expect(rotateTopIndex(0, 4)).toBe(0);
      }
    }
  });
});
