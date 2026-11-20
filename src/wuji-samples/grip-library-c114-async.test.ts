import { describe, expect, it } from "vitest";
import { createGripLibraryC114 } from "./grip-library-c114";
import { createGripLibraryC114Async } from "./grip-library-c114-async";

const SAMPLE_IDS = [
  "gan-f2l-01",
  "gan-f2l-18",
  "gan-f2l-33",
  "gan-f2l-40",
  "gan-oll-12",
  "gan-oll-18",
  "gan-oll-47",
  "gan-oll-57",
  "gan-pll-01",
  "gan-pll-02",
  "gan-pll-08",
  "gan-pll-10",
  "gan-pll-19",
  "gan-pll-21",
];

describe("grip-library-c114-async parity", () => {
  it("matches synchronous createGripLibraryC114 across all families", async () => {
    for (const id of SAMPLE_IDS) {
      const expected = createGripLibraryC114(id);
      const actual = await createGripLibraryC114Async(id);
      expect(actual.duration).toBeCloseTo(expected.duration, 10);
      expect(actual.segments.length).toBe(expected.segments.length);
      expect(actual.steps.length).toBe(expected.steps.length);

      for (const frac of [0, 0.25, 0.5, 0.75, 1]) {
        const t = frac * expected.duration;
        const exp = expected.sample(t);
        const act = actual.sample(t);
        expect(act.index).toBe(exp.index);
        expect(act.stage).toBe(exp.stage);
        expect(act.phase).toBe(exp.phase);
        expect(act.left.position.distanceTo(exp.left.position)).toBeLessThan(1e-10);
        expect(act.right.position.distanceTo(exp.right.position)).toBeLessThan(1e-10);
        expect(Math.abs(act.angle - exp.angle)).toBeLessThan(1e-10);
      }
    }
  });
});
