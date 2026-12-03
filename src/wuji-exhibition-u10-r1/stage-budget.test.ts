import { describe, expect, it } from "vitest";
import { keepFrameLoop, stagePixelRatio, writePoseProbe } from "./frame-budget";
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
