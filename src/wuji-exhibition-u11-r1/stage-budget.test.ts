import { describe, expect, it } from "vitest";
import { CFOP_CASES } from "../learning/cfop-library";
import { availableDemonstrationCount } from "../wuji-exhibition-u8-r1/availability";
import { keepFrameLoop, stagePixelRatio, writePoseProbe } from "./frame-budget";
import { handRecipe, stickerRecipe } from "./materials";
import { visibleCopy } from "./curator-copy";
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

describe("gallery materials", () => {
  it("keeps sticker hues dielectric and gives mercury a dark metal, not white plastic", () => {
    for (const recipe of [stickerRecipe("mercury", false), stickerRecipe("atelier", false), stickerRecipe("mercury", true)]) {
      expect(recipe.metalness).toBe(0);
      expect(recipe.color).toBeUndefined();
    }
    const mercury = handRecipe("mercury", false);
    const atelier = handRecipe("atelier", false);
    const crystal = handRecipe("mercury", true);
    expect(mercury.metalness).toBe(1);
    expect(mercury.roughness).toBeGreaterThan(0.15);
    expect(mercury.roughness).toBeLessThan(0.35);
    expect(mercury.color).not.toBe("#ffffff");
    expect(atelier.metalness).toBe(0);
    expect(atelier.clearcoat).toBeGreaterThan(0.6);
    expect(atelier.specularColor).toBe("#ffe0c2");
    expect(crystal.metalness).toBe(0);
    expect(crystal.transmission).toBeGreaterThan(0.4);
    expect(crystal.transmission).toBeLessThan(0.7);
    expect(crystal.opacity).toBeLessThan(0.8);
    expect(crystal.opacity).toBeGreaterThan(0.6);
    expect(crystal.roughness).toBeLessThan(0.12);
  });

  it("keeps the catalogue whole and the chrome out of the teaching voice", () => {
    expect(CFOP_CASES).toHaveLength(119);
    expect(availableDemonstrationCount).toBe(121);
    const text = visibleCopy().join("\n");
    for (const banned of ["手部透视", "教学", "先对照识别图与拿法，再跟做", "看清接触"]) {
      expect(text).not.toContain(banned);
    }
  });
});
