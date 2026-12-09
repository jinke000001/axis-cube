import { describe, expect, it } from "vitest";
import { keepFrameLoop, stagePixelRatio, writePoseProbe } from "./frame-budget";
import { decodeVisualPreferences } from "./visual-preferences";

describe("u11 stage frame budget", () => {
  it("scales DPR cleanly across mobile and desktop while capping GPU cost", () => {
    expect(stagePixelRatio(3, 390)).toBe(1.25);
    expect(stagePixelRatio(2, 1440)).toBe(2);
    expect(stagePixelRatio(3, 1440)).toBe(2);
    expect(stagePixelRatio(1, 1440)).toBe(1);
    expect(stagePixelRatio(Number.NaN, 1440)).toBe(1);
  });

  it("sleeps when playback, redraw, and pointer parallax have settled", () => {
    expect(keepFrameLoop(false, false, false)).toBe(false);
    expect(keepFrameLoop(true, false, false)).toBe(true);
    expect(keepFrameLoop(false, true, false)).toBe(true);
    expect(keepFrameLoop(false, false, true)).toBe(true);
    expect(writePoseProbe(true)).toBe(false);
    expect(writePoseProbe(false)).toBe(true);
  });
});

describe("u11 visual preferences", () => {
  it("defaults to Mercury edition in dark obsidian mode", () => {
    expect(decodeVisualPreferences(null)).toEqual({
      edition: "mercury",
      theme: "dark",
    });
  });

  it("restores valid saved visual preferences and safely ignores malformed input", () => {
    expect(
      decodeVisualPreferences(
        JSON.stringify({ edition: "atelier", theme: "light" }),
      ),
    ).toEqual({
      edition: "atelier",
      theme: "light",
    });
    expect(decodeVisualPreferences("{not-json")).toEqual({
      edition: "mercury",
      theme: "dark",
    });
    expect(
      decodeVisualPreferences(
        JSON.stringify({ edition: "unknown", theme: "neon" }),
      ),
    ).toEqual({
      edition: "mercury",
      theme: "dark",
    });
  });
});
