import { describe, expect, it } from "vitest";
import { applyAlgorithm, DEFAULT_PALETTE, parseAlgorithm, snapshots, SOLVED } from "./cube";
import { solveCFOP } from "./cfop";
import { buildExplainableSubstages, F2L_SLOTS, matchF2LSlotCase } from "./cfop-case-matcher";
import { CFOP_CASES } from "../learning/cfop-library";

describe("cfop-case-matcher", () => {
  it("matches all 41 library F2L cases directly in the library setup frame", () => {
    const f2lCases = CFOP_CASES.filter((item) => item.stage === "F2L");
    expect(f2lCases.length).toBe(41);
    for (const f2lCase of f2lCases) {
      const state = applyAlgorithm(SOLVED, f2lCase.setup);
      const matched = matchF2LSlotCase(state, F2L_SLOTS[0], false);
      expect(matched?.id).toBe(f2lCase.id);
    }
  });

  it("matches specific F2L cases across FR, FL, BR, and BL slots in personal solves", () => {
    const slotCases: {
      slot: "FR" | "FL" | "BR" | "BL";
      scramble: string;
      expectedId: string;
    }[] = [
      // FR slot: F2L 40 (setup: R U' R'), F2L 31 (setup: R U R' U'), F2L 25 (setup: F' U F), F2L 07 (setup: R U R' U' R U R')
      { slot: "FR", scramble: "R U' R'", expectedId: "gan-f2l-40" },
      { slot: "FR", scramble: "R U R' U'", expectedId: "gan-f2l-31" },
      { slot: "FR", scramble: "F' U F", expectedId: "gan-f2l-25" },
      { slot: "FR", scramble: "R U R' U' R U R'", expectedId: "gan-f2l-07" },
      // BR slot (yaw = 1): rotated R U' R' -> B U' B', rotated R U R' U' -> B U B' U'
      { slot: "BR", scramble: "B U' B'", expectedId: "gan-f2l-40" },
      { slot: "BR", scramble: "B U B' U'", expectedId: "gan-f2l-31" },
      // BL slot (yaw = 2): rotated R U' R' -> L U' L', rotated R U R' U' -> L U L' U'
      { slot: "BL", scramble: "L U' L'", expectedId: "gan-f2l-40" },
      { slot: "BL", scramble: "L U L' U'", expectedId: "gan-f2l-31" },
      // FL slot (yaw = 3): rotated R U' R' -> F U' F', rotated R U R' U' -> F U F' U'
      { slot: "FL", scramble: "F U' F'", expectedId: "gan-f2l-40" },
      { slot: "FL", scramble: "F U F' U'", expectedId: "gan-f2l-31" },
    ];

    for (const tc of slotCases) {
      const facelets = applyAlgorithm(SOLVED, tc.scramble);
      const solved = solveCFOP(facelets);
      const moves = parseAlgorithm(solved.solution);
      const states = snapshots(facelets, moves);
      const substages = buildExplainableSubstages(
        states,
        moves,
        solved.phases.map(({ name, start, end }) => ({ name, start, end })),
        DEFAULT_PALETTE,
      );
      const f2lSubstage = substages.find((s) => s.phase === "f2l");
      expect(f2lSubstage?.slot).toBe(tc.slot);
      expect(f2lSubstage?.matchedCase?.id).toBe(tc.expectedId);
    }
  });

  it("decomposes a full CFOP solve into Cross, F2L slots, OLL and PLL with 119-catalog matches", () => {
    const scramble = "R U R' U' F' U2 L D2 B2 R' U F2 D' L2 U'";
    const facelets = applyAlgorithm(SOLVED, scramble);
    const solved = solveCFOP(facelets);
    const moves = parseAlgorithm(solved.solution);
    const states = snapshots(facelets, moves);
    const substages = buildExplainableSubstages(
      states,
      moves,
      solved.phases.map(({ name, start, end }) => ({ name, start, end })),
      DEFAULT_PALETTE,
    );

    expect(substages.length).toBeGreaterThanOrEqual(4);
    expect(substages.some((s) => s.phase === "cross")).toBe(true);
    const f2lStages = substages.filter((s) => s.phase === "f2l");
    expect(f2lStages.length).toBeGreaterThanOrEqual(4);
    const matchedF2lIds = f2lStages.map((s) => s.matchedCase?.id).filter(Boolean);
    expect(matchedF2lIds.length).toBeGreaterThanOrEqual(3);
    for (const id of matchedF2lIds) {
      expect(id).toMatch(/^gan-f2l-\d{2}$/);
    }
    const oll = substages.find((s) => s.phase === "oll");
    const pll = substages.find((s) => s.phase === "pll");
    expect(oll?.matchedCase?.id).toMatch(/^gan-oll-\d{2}$/);
    if (pll) {
      expect(pll.matchedCase?.id).toMatch(/^gan-pll-\d{2}$/);
    }
  });
});
