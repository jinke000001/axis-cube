import { describe, expect, it } from "vitest";
import { isSolidHeroFrame, type HeroFrameMarks } from "./hero-poster";

const solid: HeroFrameMarks = {
  heroMode: "true",
  xrayMode: "false",
  orthoCut: "off",
  availability: "available",
  pose: "yes",
  renderCount: "2",
};

describe("hero poster hold", () => {
  it("releases only after a solid premiere frame has been drawn", () => {
    expect(isSolidHeroFrame(solid)).toBe(true);
  });

  it("stays up through the grey wireframe cuts", () => {
    expect(
      isSolidHeroFrame({
        ...solid,
        xrayMode: "true",
        orthoCut: "top",
      }),
    ).toBe(false);
    expect(
      isSolidHeroFrame({
        ...solid,
        xrayMode: "true",
        orthoCut: "front",
      }),
    ).toBe(false);
    expect(
      isSolidHeroFrame({
        ...solid,
        xrayMode: "true",
        orthoCut: "side",
      }),
    ).toBe(false);
  });

  it("stays up on the black boot cut and before the hands are posed", () => {
    expect(
      isSolidHeroFrame({
        heroMode: "true",
        xrayMode: "true",
        orthoCut: "front",
        availability: "loading",
        pose: "",
        renderCount: "1",
      }),
    ).toBe(false);
    expect(isSolidHeroFrame({ ...solid, pose: "" })).toBe(false);
    expect(isSolidHeroFrame({ ...solid, availability: "loading" })).toBe(false);
    expect(isSolidHeroFrame({ ...solid, availability: "calibrating" })).toBe(false);
    expect(isSolidHeroFrame({ ...solid, renderCount: "0" })).toBe(false);
    expect(isSolidHeroFrame({ ...solid, orthoCut: "front" })).toBe(false);
  });

  it("does not treat the formula library stage as the premiere frame", () => {
    expect(isSolidHeroFrame({ ...solid, heroMode: "false" })).toBe(false);
    expect(isSolidHeroFrame(null)).toBe(false);
  });
});
