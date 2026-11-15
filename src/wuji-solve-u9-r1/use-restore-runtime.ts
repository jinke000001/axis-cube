import { Solver } from "../wuji-solve-v1/solver";
import { localSolveStore } from "../wuji-solve-v1/storage";
import { PersonalRestoreFlow } from "./flow";

export function createRestoreRuntime(active: boolean) {
  return new PersonalRestoreFlow(localSolveStore(), new Solver(), active);
}
