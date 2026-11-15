import type { Move } from "../core/cube";
import type { HandPose } from "./motion";
import type { FingerSegment } from "./finger-program";

export function sameHandPose(a: HandPose, b: HandPose, tolerance = 1e-7) {
  return (
    a.position.distanceTo(b.position) <= tolerance &&
    a.quaternion.angleTo(b.quaternion) <= tolerance &&
    Object.keys(a.joints ?? {}).length === Object.keys(b.joints ?? {}).length &&
    Object.entries(a.joints ?? {}).every(
      ([key, value]) =>
        b.joints?.[key] !== undefined && Math.abs(value - b.joints[key]) <= tolerance,
    )
  );
}

const sameHands = (
  a: ReturnType<FingerSegment["sample"]>,
  b: ReturnType<FingerSegment["sample"]>,
) => sameHandPose(a.left, b.left) && sameHandPose(a.right, b.right);

/** Remove empty return/entry excursions at aligned outer-turn boundaries.
 * No new geometric path is interpolated: retained endpoints are the same pose.
 * Rotation boundaries are excluded because their material frame changes.
 * Incoming support/drive roles still come from the calibrated next segment.
 */
export function retainJoinedGrip(moves: readonly Move[], input: readonly FingerSegment[]) {
  const groups = moves.map((_, index) => input.filter((segment) => segment.index === index));
  let removedSegments = 0;
  for (let index = 0; index + 1 < groups.length; index++) {
    if (moves[index].kind || moves[index + 1].kind) continue;
    const left = groups[index],
      right = groups[index + 1];
    while (
      left.at(-1)?.stage === "HOLD" &&
      left.length > 1 &&
      right.length &&
      sameHands(left.at(-1)!.sample(0), right[0].sample(0)) &&
      sameHands(left.at(-1)!.sample(0), left.at(-1)!.sample(1))
    ) {
      left.pop();
      removedSegments++;
    }
    while (left.length > 1 && right.length > 1) {
      const before = left.at(-1)!,
        after = right[0];
      if (
        before.stage !== "PREPARE" ||
        after.stage !== "PREPARE" ||
        before.active !== after.active ||
        !sameHands(before.sample(0), after.sample(1))
      )
        break;
      // Keep a continuous trajectory on both sides of the new step commit.
      if (
        !sameHands(left[left.length - 2].sample(1), before.sample(0)) ||
        !sameHands(after.sample(1), right[1].sample(0))
      )
        break;
      left.pop();
      right.shift();
      removedSegments += 2;
    }
  }
  return { segments: groups.flat(), removedSegments };
}
