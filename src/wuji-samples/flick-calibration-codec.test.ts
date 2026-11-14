import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { unpackFlickCalibration } from "./flick-calibration-codec";

const CALIBRATION_HASHES: Record<string, string> = {
  "left-side-flick-calibration.json":
    "07cb7166cdbd1f84dd5be25e93fa316f9e33225178df5b5317ab6a67c0147bbc",
  "right-middle-side-calibration.json":
    "33488018fed4d6f024d36d975b1cdf0ec47b7a50f2f1c17fe20b00747bb45674",
  "ring-side-flick-calibration.json":
    "edef3ff02013b6755c6301b0f2a2eb239d32ff828bedb4872a8be61c6e9e0633",
  "side-flick-calibration.json":
    "90b262536134bf9f21d8a13e4fce71695efd4df791e839532c5cfa84c55b54b4",
  "thumb-forward-calibration.json":
    "21471d0e1a6488d72659dbb6a3ba4993b45affa2d1e77f75ba7799bd3f210557",
  "thumb-side-flick-calibration.json":
    "3cd599fc94550ce078f13d4a106f86c5911e58acb4d3af51a9982038c2de4dcb",
  "upper-ring-calibration.json":
    "2c6247a24bba528495699d2be707de970170bd0db09e52412c2a3e319a0e4ebe",
};

function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .filter(([, v]) => v !== undefined)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => [k, canonicalize(v)]),
    );
  }
  return value;
}

function sha256(value: unknown): string {
  return createHash("sha256")
    .update(JSON.stringify(canonicalize(value)))
    .digest("hex");
}

describe("flick-calibration-codec lossless compression", () => {
  for (const [fileName, expectedSha256] of Object.entries(CALIBRATION_HASHES)) {
    it(`losslessly decodes compact/${fileName} with exact runtime payload hash`, () => {
      const compactPath = resolve("art/wuji-teaching/compact", fileName);
      const compactJson = JSON.parse(readFileSync(compactPath, "utf8"));
      const unpacked = unpackFlickCalibration(compactJson);

      expect(unpacked.frames.length).toBe(257);
      expect(sha256(unpacked)).toBe(expectedSha256);

      const originalPath = resolve("art/wuji-teaching", fileName);
      if (existsSync(originalPath)) {
        const original = JSON.parse(readFileSync(originalPath, "utf8"));
        const originalRuntime = {
          ...(original.side ? { side: original.side } : {}),
          summary: original.summary,
          before: original.before,
          after: original.after,
          supports: original.supports,
          frames: original.frames.map(
            (f: {
              progress: number;
              angle: number;
              left: unknown;
              right: unknown;
              active: unknown;
            }) => ({
              progress: f.progress,
              angle: f.angle,
              left: f.left,
              right: f.right,
              active: f.active,
            }),
          ),
        };
        expect(canonicalize(unpacked)).toEqual(canonicalize(originalRuntime));
      }
    });
  }
});
