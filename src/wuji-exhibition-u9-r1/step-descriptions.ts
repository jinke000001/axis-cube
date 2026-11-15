import type { Move } from "../core/cube";
import type { FingerHint } from "../demonstrator/types";

const FACE_CN: Record<string, string> = {
  U: "顶层",
  D: "底层",
  R: "右层",
  L: "左层",
  F: "前层",
  B: "后层",
  M: "中层 M",
  E: "赤道层 E",
  S: "中层 S",
  x: "整体绕 R 轴",
  y: "整体绕 U 轴",
  z: "整体绕 F 轴",
};

const FINGER_CN: Record<NonNullable<FingerHint["finger"]>, string> = {
  index: "食指",
  middle: "中指",
  ring: "无名指",
  little: "小指",
  thumb: "拇指",
};

export function describeStepMove(move: Move, hint?: FingerHint): string {
  const isWide = move.kind === "wide";
  const isRotation = move.kind === "rotation";
  const isSlice = move.kind === "slice";
  const head = move.notation[0] ?? move.face;

  const baseFace =
    isSlice || isRotation
      ? FACE_CN[head] ?? FACE_CN[move.face] ?? `${head} 层`
      : FACE_CN[move.face] ?? `${move.face} 层`;
  const layerLabel = isWide ? `${baseFace}双层` : isSlice ? `${baseFace} ` : baseFace;

  const dirLabel =
    move.turns === 2
      ? "180° 双拨"
      : move.turns === 3
        ? "逆时针 90°"
        : "顺时针 90°";

  let trickLabel = "";
  if (hint?.finger) {
    const handPrefix =
      hint.hand === "left" ? "左手" : hint.hand === "right" ? "右手" : "";
    trickLabel = `${handPrefix}${FINGER_CN[hint.finger]}拨层`;
  } else if (isRotation) {
    trickLabel = "双手协同换向";
  } else if (isSlice) {
    trickLabel = "无名指/中指勾拨";
  } else if (move.face === "R") {
    trickLabel = "右手腕整转";
  } else if (move.face === "L") {
    trickLabel = "左手腕整转";
  } else if (move.face === "U") {
    trickLabel =
      move.turns === 2
        ? "食指+中指连拨"
        : move.turns === 3
          ? "左手食指拨层"
          : "右手食指拨层";
  } else if (move.face === "F") {
    trickLabel = move.turns === 3 ? "右手拇指/左手食指挑拨" : "右手食指压拨";
  } else if (move.face === "D") {
    trickLabel = move.turns === 3 ? "右手无名指勾拨" : "左手无名指推拨";
  } else if (move.face === "B") {
    trickLabel = "后侧食指/无名指拨层";
  }

  return trickLabel
    ? `${layerLabel}${dirLabel} · ${trickLabel}`
    : `${layerLabel}${dirLabel}`;
}
