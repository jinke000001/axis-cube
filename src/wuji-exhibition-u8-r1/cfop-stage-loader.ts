import { snapshots } from "../core/cube";
import type { FormulaRecord } from "../demonstrator/types";
import type { FingerProgram } from "../scene/finger-program";
import { isDemonstrationAvailable } from "./availability";
import { createApprovedProgram } from "./program";

export interface CfopStageLoadResult {
  available: boolean;
  baseProgram?: FingerProgram;
  states: string[];
}

export { isDemonstrationAvailable };

export function loadCfopStageProgram(formula: FormulaRecord): CfopStageLoadResult {
  if (!isDemonstrationAvailable(formula.id)) {
    return { available: false, states: [] };
  }
  const baseProgram = createApprovedProgram(formula.id);
  if (
    baseProgram.steps.length !== formula.steps.length ||
    baseProgram.steps.some(
      (step, index) =>
        JSON.stringify(step.move) !== JSON.stringify(formula.steps[index].move),
    )
  ) {
    throw new Error("原表步骤与动作不一致");
  }
  const states = snapshots(
    formula.initialState,
    formula.steps.map((step) => step.move),
  );
  return { available: true, baseProgram, states };
}
