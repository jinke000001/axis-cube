import { describe, expect, it } from "vitest";
import { buildRightContextC110 } from "./c110-right-context";
import { createDoubleStrokeProgram } from "./double-stroke-c110";

describe("c110-right-context standalone helper", () => {
  it("matches createDoubleStrokeProgram('gan-f2l-40') TRANSFER right segments identically", () => {
    const expected = createDoubleStrokeProgram("gan-f2l-40").segments.filter(
      (s) => s.stage === "TRANSFER" && s.active === "right",
    );
    const actual = buildRightContextC110();

    expect(actual.length).toBe(expected.length);
    for (let i = 0; i < expected.length; i++) {
      expect(actual[i].phase).toBe(expected[i].phase);
      expect(actual[i].duration).toBeCloseTo(expected[i].duration, 12);
      for (const p of [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1]) {
        const exp = expected[i].sample(p).right;
        const act = actual[i].sample(p);
        expect(act.position.distanceTo(exp.position)).toBeLessThan(1e-12);
        const aq = act.quaternion.toArray();
        const eq = exp.quaternion.toArray();
        for (let k = 0; k < 4; k++) {
          expect(Math.abs(aq[k] - eq[k])).toBeLessThan(1e-12);
        }
        for (const [k, v] of Object.entries(exp.joints ?? {})) {
          expect(Math.abs((act.joints?.[k] ?? 0) - v)).toBeLessThan(1e-12);
        }
      }
    }
  });
});
