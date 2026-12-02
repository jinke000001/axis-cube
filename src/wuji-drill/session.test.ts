import { describe, expect, it } from "vitest";
import { CFOP_CASES } from "../learning/cfop-library";
import {
  decodeDrillMemory,
  drillChoices,
  emptyDrillMemory,
  gradeDrill,
  isWeak,
  makeDrillCard,
  pickDrillCase,
  readDrillMemory,
  weakCount,
  withDrillStage,
} from "./session";

const oll = CFOP_CASES.filter((item) => item.stage === "OLL");
const sequence = (...values: number[]) => {
  let index = 0;
  return () => values[index++] ?? 0;
};

describe("recognition drill queue", () => {
  it("brings a miss back before an unseen case, and parks a correct answer", () => {
    const now = 1_700_000_000_000;
    const first = pickDrillCase(oll, emptyDrillMemory(), now, null, () => 0);
    const missed = gradeDrill(emptyDrillMemory(), first.id, false, now);
    expect(isWeak(missed, first.id, now)).toBe(true);
    expect(weakCount(missed, oll, now)).toBe(1);
    const second = pickDrillCase(oll, missed, now, first.id, () => 0);
    expect(second.id).not.toBe(first.id);
    const learned = gradeDrill(missed, second.id, true, now);
    expect(learned.cases[second.id].dueAt - now).toBe(10 * 60 * 1000);
    expect(pickDrillCase(oll, learned, now, null, () => 0).id).toBe(first.id);
  });

  it("offers four distinct choices and keeps F2L in the chart orientation", () => {
    const card = makeDrillCard(oll, oll, emptyDrillMemory(), 0, null, sequence(0.2, 0, 0.1, 0.3, 0.4, 0.6, 0.8));
    expect(new Set(card.choiceIds).size).toBe(4);
    expect(card.choiceIds).toContain(card.caseId);
    expect(card.turns).toBeGreaterThanOrEqual(0);
    expect(card.turns).toBeLessThan(4);
    const f2l = CFOP_CASES.filter((item) => item.stage === "F2L");
    expect(makeDrillCard(f2l, f2l, emptyDrillMemory(), 0, null, () => 0.9).turns).toBe(0);
    const answer = oll.find((item) => item.id === card.caseId)!;
    const sameCategory = drillChoices(oll, answer.id, () => 0).filter((id) => id !== answer.id)
      .map((id) => oll.find((item) => item.id === id)!.category);
    expect(sameCategory.some((category) => category === answer.category) || oll.filter((item) => item.category === answer.category).length < 2).toBe(true);
  });

  it("keeps a readable record and refuses to overwrite an unknown one", () => {
    const stored = gradeDrill(withDrillStage(emptyDrillMemory(), "PLL"), "gan-pll-01", true, 10);
    const raw = JSON.stringify(stored);
    expect(decodeDrillMemory(raw)).toEqual(stored);
    expect(readDrillMemory(null).writable).toBe(true);
    expect(readDrillMemory("{").writable).toBe(false);
    expect(decodeDrillMemory(JSON.stringify({ ...stored, extra: true }))).toBeNull();
    expect(decodeDrillMemory(JSON.stringify({ version: 1, stage: "OLL", cases: { "gan-oll-01": { seen: 1, correct: 2, streak: 0, dueAt: 0, lastAt: 0 } } }))).toBeNull();
  });
});
