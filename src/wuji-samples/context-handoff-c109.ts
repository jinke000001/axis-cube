import { createApprovedProgram as baseline } from "../wuji-exhibition-u4-r2/program";
import type { FingerProgram, FingerSegment } from "../scene/finger-program";
import {
  applyContextHandoffC109,
  C109_OPTIONS,
  type C109Variant,
} from "./context-handoff-c109-core";

export { C109_OPTIONS, type C109Variant };

let _reference: readonly FingerSegment[] | undefined;
const getReference = () => _reference ?? (_reference = baseline("gan-f2l-40").segments);

/** Only unloaded TRANSFERs change. Contacts, support hand, original move,
 * stroke, joints/limits and every boundary pose remain the accepted ones. */
export function createContextHandoffProgram(
  id: string,
  variant: C109Variant = "all3",
): FingerProgram {
  return applyContextHandoffC109(baseline(id), id, getReference, variant);
}
