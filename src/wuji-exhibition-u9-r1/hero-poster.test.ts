import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { HERO_POSTER_BOOT_SCRIPT, HERO_POSTER_BOOT_TAG, heroPosterHeadMarkup } from "./hero-poster-boot";
import { heroSubtitle, isSolidHeroFrame, visibleHeroCut, type HeroFrameMarks } from "./hero-poster";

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

  it("keeps the live opening subtitle while the poster is up", () => {
    expect(heroSubtitle("xray-side", true)).toBe("LIVE 04 // PRO SPEED SOLVE · 54 STEPS");
    expect(heroSubtitle("xray-side", false)).toBe("VIEW 03 // ORTHO SIDE · CROSS-SECTION [Δ=0.32]");
    expect(heroSubtitle("solve", false)).toBe("LIVE 04 // PRO SPEED SOLVE · 54 STEPS");
    expect(visibleHeroCut("xray-side", true)).toBe("solve");
    expect(visibleHeroCut("xray-side", false)).toBe("xray-side");
  });

  it("hides non-home routes with a same-origin script the old CSP already allows", () => {
    const hash = createHash("sha256").update(HERO_POSTER_BOOT_SCRIPT).digest("base64");
    const markup = heroPosterHeadMarkup("QQ", "RR");
    expect(markup).not.toContain("<script>");
    expect(markup).toContain("data:image/webp;base64,QQ");
    expect(markup).toContain("data:image/webp;base64,RR");
    expect(HERO_POSTER_BOOT_TAG).toBe('<script src="/axis-boot.js"></script>');
    expect(readFileSync("public/axis-boot.js", "utf8").trim()).toBe(HERO_POSTER_BOOT_SCRIPT);
    for (const file of ["public/_headers", "release/netlify/_headers"]) {
      const policy = readFileSync(file, "utf8").match(/Content-Security-Policy: ([^\n]+)/)?.[1] ?? "";
      const scriptSrc = policy.split(";").map((part) => part.trim()).find((part) => part.startsWith("script-src")) ?? "";
      expect(scriptSrc).toContain("script-src 'self' 'wasm-unsafe-eval'");
      expect(scriptSrc).not.toContain(`sha256-${hash}`);
      expect(scriptSrc).not.toContain("sha256-");
      expect(policy).not.toContain("sha256-yO97Zc8EsFTjt6O/5XfbsyVusY8YJMyGbwC0a+gstCA=");
      expect(scriptSrc).not.toContain("unsafe-inline");
      expect(policy).not.toContain("'unsafe-eval'");
      expect(policy).toContain("style-src 'self' 'unsafe-inline'");
      expect(policy).toContain("img-src 'self' blob: data:");
    }
  });
});
