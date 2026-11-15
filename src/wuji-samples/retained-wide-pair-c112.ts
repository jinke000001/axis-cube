import { createApprovedProgram as baseline } from "../wuji-exhibition-u5-r3/program";
import type { FingerProgram } from "../scene/finger-program";
import { applyRetainedWidePairC112 } from "./retained-wide-pair-c112-core";

/** Two original r-prime steps retain their common grip at90 degrees.
 * Each still has its own step/state/angle and can be paused or sought. */
export function createRetainedWidePairProgram(id: string): FingerProgram {
  return applyRetainedWidePairC112(id, baseline(id));
}
