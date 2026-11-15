import type { FingerProgram } from "./finger-program";

export const sourceBoundary = (
  program: Pick<FingerProgram, "steps" | "duration">,
  index: number,
) =>
  program.steps[Math.max(0, Math.min(program.steps.length, Math.trunc(index)))]
    ?.start ?? program.duration;
