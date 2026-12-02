import { describe, expect, it } from "vitest";
import { createApprovedProgram, sourceBoundary } from "../wuji-exhibition-u8-r1/program";
import { keepFrameLoop, stagePixelRatio, writePoseProbe } from "./frame-budget";
import { advanceFollowStep, followStops } from "./follow-step";
import { createLru } from "./program-cache";

describe("stage frame budget", () => {
  it("caps narrow viewports at 1× and wide viewports at 1.5×", () => {
    expect(stagePixelRatio(3, 390)).toBe(1);
    expect(stagePixelRatio(2, 1440)).toBe(1.5);
    expect(stagePixelRatio(1, 1440)).toBe(1);
    expect(stagePixelRatio(Number.NaN, 1440)).toBe(1);
  });

  it("sleeps when nothing is playing or waiting to draw", () => {
    expect(keepFrameLoop(false, false)).toBe(false);
    expect(keepFrameLoop(true, false)).toBe(true);
    expect(keepFrameLoop(false, true)).toBe(true);
    expect(writePoseProbe(true)).toBe(false);
    expect(writePoseProbe(false)).toBe(true);
  });
});

describe("follow-along playback", () => {
  it("stops at the next source step even if a long gap would skip several", () => {
    const program = createApprovedProgram("gan-f2l-40");
    const stops = followStops(program.steps.map((step) => step.start), program.duration);
    expect(stops[0]).toBeCloseTo(sourceBoundary(program, 1));
    expect(stops.at(-1)).toBeCloseTo(program.duration);
    const held = advanceFollowStep(0, 30, 1, program.duration, stops);
    expect(held.playing).toBe(false);
    expect(held.time).toBeCloseTo(stops[0]);
    const inside = advanceFollowStep(0, 0.2, 1, program.duration, stops);
    expect(inside.playing).toBe(true);
    expect(inside.time).toBeCloseTo(0.2);
  });
});

describe("compiled program cache", () => {
  it("reuses a program and drops the oldest past the limit", () => {
    let loads = 0;
    const cache = createLru<string>(2);
    const load = (id: string) => cache.get(id, () => {
      loads += 1;
      return id;
    });
    expect(load("a")).toBe("a");
    expect(load("a")).toBe("a");
    load("b");
    load("c");
    expect(loads).toBe(3);
    expect(cache.size()).toBe(2);
    load("a");
    expect(loads).toBe(4);
  });
});
