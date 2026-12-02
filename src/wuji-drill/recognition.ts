import { applyMove } from "../core/cube";
import type { CFOPCase, CFOPRecognitionFixture } from "../learning/cfop-library";

export type QuarterTurns = 0 | 1 | 2 | 3;

/** Side stickers in diagram order: back L→R, right B→F, front L→R, left B→F, viewed from above. */
export const BAR_SLOTS = [
  5 * 9 + 2, 5 * 9 + 1, 5 * 9 + 0,
  1 * 9 + 2, 1 * 9 + 1, 1 * 9 + 0,
  2 * 9 + 0, 2 * 9 + 1, 2 * 9 + 2,
  4 * 9 + 0, 4 * 9 + 1, 4 * 9 + 2,
] as const;

function labeledState(): string {
  const chars = Array.from({ length: 54 }, () => ".");
  for (let index = 0; index < 9; index++) chars[index] = String.fromCharCode(65 + index);
  BAR_SLOTS.forEach((slot, index) => {
    chars[slot] = String.fromCharCode(97 + index);
  });
  return chars.join("");
}

const turned = applyMove(labeledState(), "U");
/** newTop[i] comes from oldTop[TOP_SOURCE[i]] after one U in this project's move model. */
export const TOP_SOURCE: readonly number[] = Array.from({ length: 9 }, (_, index) => turned.charCodeAt(index) - 65);
export const BAR_SOURCE: readonly number[] = BAR_SLOTS.map((slot) => turned.charCodeAt(slot) - 97);
const TOP_DESTINATION: number[] = [];
TOP_SOURCE.forEach((from, to) => {
  TOP_DESTINATION[from] = to;
});

function applySource(value: string, source: readonly number[], times: number): string {
  let current = value;
  for (let turn = 0; turn < times; turn++) current = source.map((index) => current[index]).join("");
  return current;
}

export function rotateTopIndex(index: number, turns: number): number {
  let at = index;
  const steps = ((turns % 4) + 4) % 4;
  for (let turn = 0; turn < steps; turn++) at = TOP_DESTINATION[at];
  return at;
}

export function rotateFixture(fixture: CFOPRecognitionFixture, turns: number): CFOPRecognitionFixture {
  const steps = ((turns % 4) + 4) % 4;
  if (steps === 0 || fixture.kind === "f2l") return fixture;
  if (fixture.kind === "oll") {
    return {
      kind: "oll",
      top: applySource(fixture.top, TOP_SOURCE, steps),
      bars: applySource(fixture.bars, BAR_SOURCE, steps),
    };
  }
  return {
    kind: "pll",
    cycles: fixture.cycles.map((cycle) => cycle.map((index) => rotateTopIndex(index, steps))),
  };
}

/** Same case, with the last layer turned by this project's U. F2L diagrams stay in the chart orientation. */
export function withAuf(example: CFOPCase, turns: number): CFOPCase {
  if (!turns || example.recognitionFixture.kind === "f2l") return example;
  return { ...example, recognitionFixture: rotateFixture(example.recognitionFixture, turns) };
}

export function aufLabel(turns: QuarterTurns): string {
  if (turns === 0) return "这张图就是原表朝向。";
  if (turns === 1) return "相对原表，顶层多转了一次 U。";
  if (turns === 2) return "相对原表，顶层多转了 U2。";
  return "相对原表，顶层多转了一次 U′。";
}
