import { Quaternion, Vector3 } from "three";
import { clonePose, fingerLibrary, handPose, rotatedFingerPose } from "../scene/finger-data";
import { smooth, type HandPose } from "../scene/motion";
import { compactHandoff, type HandoffPart } from "./compact-handoff";
import { createTipFlickProgram } from "./tip-flick";

const X_AXIS = new Vector3(1, 0, 0);

/**
 * Compute the accepted right-hand TRANSFER segments from the C110 context-aware R/U
 * reference (`gan-f2l-40`) directly from calibrated primitives without importing
 * the full 121-case exhibition phrase catalog.
 */
export function buildRightContextC110(): HandoffPart[] {
  const grip = handPose(fingerLibrary.hands.right.grip);
  const lowRight = handPose(fingerLibrary.hands.right.support);
  const stdPad = new Vector3().fromArray(
    fingerLibrary.hands.right.gripContacts.find((c) => c.finger === 2)!.padOffset,
  );
  const stdNormal = new Vector3(1, 0, 0);

  let rightHeld: HandPose = clonePose(lowRight);
  let guidePad = stdPad.clone();
  let guideNormal = stdNormal.clone();
  const out: HandoffPart[] = [];

  // Step 0: R (wristAngle = 0)
  const r0Target = rotatedFingerPose(grip, new Quaternion().setFromAxisAngle(X_AXIS, 0));
  const parts0 = compactHandoff(
    "right",
    clonePose(rightHeld),
    r0Target,
    guidePad,
    stdPad,
    guideNormal,
    stdNormal,
  );
  for (const part of parts0) {
    out.push({
      duration: part.duration,
      phase: `${part.phase} · 左手接稳 · 右手接回右层`,
      sample: part.sample,
    });
  }
  rightHeld = rotatedFingerPose(grip, new Quaternion().setFromAxisAngle(X_AXIS, -Math.PI / 2));
  guidePad = stdPad.clone();
  guideNormal = stdNormal.clone();

  // Step 1: U (right index tip flick)
  const tip = createTipFlickProgram();
  const turns = tip.segments.filter((s) => s.stage === "TURN");
  const indexTurns = turns.filter((s) => s.finger === 2);
  const firstDrive = turns[0].sample(0).contacts.find((c) => c.role === "drive")!;
  const lastDrive = (indexTurns.at(-1) ?? turns.at(-1))!
    .sample(1)
    .contacts.find((c) => c.role === "drive")!;

  const parts1 = compactHandoff(
    "right",
    clonePose(rightHeld),
    tip.sample(0).right,
    guidePad,
    firstDrive.padOffset,
    guideNormal,
    firstDrive.normal,
  );
  for (const part of parts1) {
    out.push({
      duration: part.duration,
      phase: `${part.phase} · 左手接稳 · 右指准备侧拨`,
      sample: part.sample,
    });
  }
  const tipActive = tip.segments.filter((s) => s.stage !== "HOLD");
  rightHeld = clonePose((tipActive.at(-1) ?? tip.segments.at(-1)!).sample(1).right);
  guidePad = lastDrive.padOffset.clone();
  guideNormal = stdNormal.clone();

  // Step 2: R' (wristAngle = -PI/2) + C109 return-chord20 + return-prepared adjustment
  const r2Target = rotatedFingerPose(
    grip,
    new Quaternion().setFromAxisAngle(X_AXIS, -Math.PI / 2),
  );
  const parts2 = compactHandoff(
    "right",
    clonePose(rightHeld),
    r2Target,
    guidePad,
    stdPad,
    guideNormal,
    stdNormal,
  );
  for (const part of parts2) {
    const rawPhase = `${part.phase} · 左手接稳 · 右手接回右层`;
    if (part.phase.startsWith("指尖离面 · 沿方边连续换握")) {
      const p0 = part.sample(0).position;
      const p1 = part.sample(1).position;
      out.push({
        duration: part.duration,
        phase: "局部换握 · 右手保持离面 · 就近接回右层 · 闲置拇指先让位",
        sample: (p) => {
          const pose = clonePose(part.sample(p));
          pose.position.lerp(p0.clone().lerp(p1, smooth(p)), 0.2);
          const w =
            smooth(Math.min(1, p / 0.15)) * smooth(Math.min(1, (1 - p) / 0.15));
          pose.joints!.right_finger1_joint3 += 0.05 * w;
          return pose;
        },
      });
    } else {
      out.push({
        duration: part.duration,
        phase: rawPhase,
        sample: part.sample,
      });
    }
  }

  return out;
}
