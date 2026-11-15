import { describe, expect, it } from "vitest";
import { parseMove } from "../core/cube";
import { describeStepMove } from "./step-descriptions";

describe("describeStepMove", () => {
  it("describes basic face, prime, and double turns in concise Simplified Chinese", () => {
    expect(describeStepMove(parseMove("R"))).toBe("右层顺时针 90° · 右手腕整转");
    expect(describeStepMove(parseMove("U'"))).toBe("顶层逆时针 90° · 左手食指拨层");
    expect(describeStepMove(parseMove("U2"))).toBe("顶层180° 双拨 · 食指+中指连拨");
    expect(describeStepMove(parseMove("F'"))).toBe("前层逆时针 90° · 右手拇指/左手食指挑拨");
    expect(describeStepMove(parseMove("D"))).toBe("底层顺时针 90° · 左手无名指推拨");
  });

  it("handles wide, slice, rotation moves and explicit finger hints", () => {
    expect(describeStepMove(parseMove("Rw'"))).toBe("右层双层逆时针 90° · 右手腕整转");
    expect(describeStepMove(parseMove("M'"))).toBe("中层 M 逆时针 90° · 无名指/中指勾拨");
    expect(describeStepMove(parseMove("y"))).toBe("整体绕 U 轴顺时针 90° · 双手协同换向");
    expect(
      describeStepMove(parseMove("F"), {
        hand: "right",
        finger: "thumb",
        source: "chart",
        reason: "right thumb press",
      }),
    ).toBe("前层顺时针 90° · 右手拇指拨层");
  });
});
