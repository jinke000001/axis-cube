import { describe, expect, it } from "vitest";
import { Quaternion } from "three";
import { applyAlgorithm, DEFAULT_PALETTE, SLOTS, SOLVED, type Face } from "../core/cube";
import { getCFOPCase } from "../learning/cfop-library";
import { CubeModel } from "./cube-model";

function expectedPairStickers(state: string, corner: readonly [Face, Face, Face], edge: readonly [Face, Face]): number[] {
  const cornerKey = [...corner].sort().join("");
  const edgeKey = [...edge].sort().join("");
  const out: number[] = [];
  for (let x = -1; x <= 1; x++) {
    for (let y = -1; y <= 1; y++) {
      for (let z = -1; z <= 1; z++) {
        const slots = SLOTS.filter((s) => s.position[0] === x && s.position[1] === y && s.position[2] === z);
        if (slots.length < 2) continue;
        const colors = slots.map((s) => state[s.index]).sort().join("");
        if (colors === cornerKey || colors === edgeKey) {
          out.push(...slots.map((s) => s.index));
        }
      }
    }
  }
  return out.sort((a, b) => a - b);
}

describe("CubeModel focus target highlighting", () => {
  it("highlights the U-B-R corner and B-R edge for library F2L cases (x2 setup)", () => {
    const model = new CubeModel();
    const f2lCase = getCFOPCase("gan-f2l-01")!;
    const state = applyAlgorithm(SOLVED, f2lCase.setup);
    model.update(state, DEFAULT_PALETTE, new Quaternion(), undefined, 0, "f2l-fr");
    expect(model.getFocusedStickerIndices()).toEqual(
      expectedPairStickers(state, ["U", "B", "R"], ["B", "R"]),
    );
    model.dispose();
  });

  it("highlights the exact target slot (FR, FL, BR, BL) in personal solve frame", () => {
    const model = new CubeModel();
    const state = applyAlgorithm(SOLVED, "R U R' U' L' U' L U B U B' U' F' U' F");

    model.update(state, DEFAULT_PALETTE, new Quaternion(), undefined, 0, "f2l-fr");
    expect(model.getFocusedStickerIndices()).toEqual(
      expectedPairStickers(state, ["D", "F", "R"], ["F", "R"]),
    );

    model.update(state, DEFAULT_PALETTE, new Quaternion(), undefined, 0, "f2l-fl");
    expect(model.getFocusedStickerIndices()).toEqual(
      expectedPairStickers(state, ["D", "F", "L"], ["F", "L"]),
    );

    model.update(state, DEFAULT_PALETTE, new Quaternion(), undefined, 0, "f2l-br");
    expect(model.getFocusedStickerIndices()).toEqual(
      expectedPairStickers(state, ["D", "B", "R"], ["B", "R"]),
    );

    model.update(state, DEFAULT_PALETTE, new Quaternion(), undefined, 0, "f2l-bl");
    expect(model.getFocusedStickerIndices()).toEqual(
      expectedPairStickers(state, ["D", "B", "L"], ["B", "L"]),
    );
    model.dispose();
  });

  it("highlights cross, OLL, and PLL targets in both library and personal frames", () => {
    const model = new CubeModel();
    const personalScramble = applyAlgorithm(SOLVED, "R U R' U R U2 R'");
    model.update(personalScramble, DEFAULT_PALETTE, new Quaternion(), undefined, 0, "cross");
    expect(model.getFocusedStickerIndices().length).toBe(9);

    model.update(personalScramble, DEFAULT_PALETTE, new Quaternion(), undefined, 0, "oll");
    const ollPersonalFocused = model.getFocusedStickerIndices();
    expect(ollPersonalFocused.length).toBe(9);
    for (const idx of ollPersonalFocused) {
      expect(personalScramble[idx]).toBe("U");
      expect(SLOTS[idx].position[1]).toBe(1);
    }

    const ollCase = getCFOPCase("gan-oll-27")!;
    const libOllState = applyAlgorithm(SOLVED, ollCase.setup);
    model.update(libOllState, DEFAULT_PALETTE, new Quaternion(), undefined, 0, "oll");
    const ollLibFocused = model.getFocusedStickerIndices();
    expect(ollLibFocused.length).toBe(9);
    for (const idx of ollLibFocused) {
      expect(libOllState[idx]).toBe("D");
      expect(SLOTS[idx].position[1]).toBe(1);
    }

    model.update(libOllState, DEFAULT_PALETTE, new Quaternion(), undefined, 0, "pll");
    expect(model.getFocusedStickerIndices().length).toBe(21);
    model.dispose();
  });
});

describe("CubeModel X-ray see-through hands mode", () => {
  it("keeps stickers opaque with emissive pop, shows depth-occluding body wireframe, and highlights active layer", () => {
    const model = new CubeModel();
    model.setXrayMode(true);
    model.update(SOLVED, DEFAULT_PALETTE, new Quaternion(), "R", -Math.PI / 4, "oll");

    const emissives = new Set<number>();
    let visibleBodyEdgeCount = 0;

    model.root.traverse((obj) => {
      if ("isMesh" in obj && obj.isMesh) {
        const mat = (obj as unknown as {
          material: {
            transparent: boolean;
            opacity: number;
            depthWrite: boolean;
            emissiveIntensity?: number;
          };
        }).material;
        expect(mat.transparent).toBe(false);
        expect(mat.opacity).toBe(1);
        expect(mat.depthWrite).toBe(true);
        if (typeof mat.emissiveIntensity === "number") {
          emissives.add(Number(mat.emissiveIntensity.toFixed(2)));
        }
      }
      if ("isLineSegments" in obj && obj.isLineSegments && obj !== model.layerOutline && obj.visible) {
        visibleBodyEdgeCount += 1;
      }
    });

    expect(visibleBodyEdgeCount).toBe(26);
    expect(emissives.has(0.16)).toBe(true);
    expect(emissives.has(0.32)).toBe(true);
    expect(model.layerOutline.visible).toBe(true);
    expect(model.layerOutline.renderOrder).toBe(4);
    const outlineMat = model.layerOutline.material as unknown as { color: { getHex: () => number } };
    expect(outlineMat.color.getHex()).toBe(0xff3b30);

    model.update(SOLVED, DEFAULT_PALETTE, new Quaternion(), undefined, 0, "off");
    expect(model.layerOutline.visible).toBe(false);

    model.setXrayMode(false);
    model.update(SOLVED, DEFAULT_PALETTE, new Quaternion(), "R", -Math.PI / 4, "off");
    expect(model.layerOutline.visible).toBe(false);

    let restoredBodyEdgesVisible = 0;
    const restoredNonZeroEmissives: number[] = [];
    model.root.traverse((obj) => {
      if ("isMesh" in obj && obj.isMesh) {
        const mat = (obj as unknown as {
          material: {
            emissive?: { getHex: () => number };
            emissiveIntensity?: number;
          };
        }).material;
        const effectiveEmissive =
          (mat.emissive?.getHex() ?? 0) === 0 ? 0 : (mat.emissiveIntensity ?? 0);
        if (effectiveEmissive > 0) {
          restoredNonZeroEmissives.push(effectiveEmissive);
        }
      }
      if ("isLineSegments" in obj && obj.isLineSegments && obj !== model.layerOutline && obj.visible) {
        restoredBodyEdgesVisible += 1;
      }
    });

    expect(restoredBodyEdgesVisible).toBe(0);
    expect(restoredNonZeroEmissives).toEqual([]);
    model.dispose();
  });
});
