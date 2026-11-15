import { createApprovedProgram as baseline } from "../wuji-exhibition-u5-r3/program";
import { createLocalMiddleDoubleProgram } from "./middle-double-local-c110";
import { createLocalBottomDoubleProgram } from "./bottom-double-local-c110";
import { createLocalU2Program } from "./compact-relay-local-c111";
import { createRetainedWidePairProgram } from "./retained-wide-pair-c112";
import type { FingerProgram } from "../scene/finger-program";
import { applyDoubleStrokeReplacements } from "./double-stroke-c110-core";

/** Substitute only the two primitive stroke ranges, retaining accepted entry
 * and exit hands. Timeline and original-step boundaries derive from new parts. */
export function createDoubleStrokeProgram(id: string): FingerProgram {
  const old = id === "gan-oll-18" ? createRetainedWidePairProgram(id) : baseline(id);
  return applyDoubleStrokeReplacements(id, old, (notation) =>
    notation === "U2"
      ? createLocalU2Program()
      : notation === "M2'"
        ? createLocalMiddleDoubleProgram()
        : createLocalBottomDoubleProgram(),
  );
}
