import { snapshots } from "../core/cube";
import type { FormulaRecord } from "../demonstrator/types";
import type { FingerProgram } from "../scene/finger-program";
import { isDemonstrationAvailable } from "../wuji-exhibition-u9-r1/library-availability";
import { createGripLibraryC114Async } from "../wuji-samples/grip-library-c114-async";

export interface CfopStageLoadResult {
  available: boolean;
  baseProgram?: FingerProgram;
  states: string[];
}

export { isDemonstrationAvailable };

export async function loadCfopStageProgram(
  formula: FormulaRecord,
): Promise<CfopStageLoadResult> {
  if (!isDemonstrationAvailable(formula.id)) {
    return { available: false, states: [] };
  }
  const baseProgram = await createGripLibraryC114Async(formula.id);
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
