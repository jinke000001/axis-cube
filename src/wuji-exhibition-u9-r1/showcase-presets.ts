import { applyAlgorithm, DEFAULT_PALETTE, parseAlgorithm, SOLVED } from "../core/cube";
import { solveCFOP } from "../core/cfop";
import { newSession, type Session } from "../core/session";
import { prepareRestoreState, type RestoreSource } from "../wuji-solve-v1/input";
import { compileGripSolveC114 } from "../wuji-samples/grip-solve-c114";

export const SHOWCASE_SCRAMBLE = "R U R' U' F' U2 L D2 B2 R' U F2 D' L2 U'";

let _showcaseSession: Session | null = null;
let _showcaseRestoreSource: RestoreSource | null = null;

export function getShowcaseSolveSession(): Session {
  if (_showcaseSession) return _showcaseSession;
  const facelets = applyAlgorithm(SOLVED, SHOWCASE_SCRAMBLE);
  const solved = solveCFOP(facelets);
  _showcaseSession = newSession(
    facelets,
    solved.solution,
    DEFAULT_PALETTE,
    "竞速样片 · 54步完整CFOP复原",
    {
      method: "cfop",
      phases: solved.phases.map(({ name, start, end }) => ({ name, start, end })),
    },
  );
  return _showcaseSession;
}

export function getShowcaseRestoreSource(): RestoreSource {
  if (_showcaseRestoreSource) return _showcaseRestoreSource;
  const session = getShowcaseSolveSession();
  const base = prepareRestoreState(session);
  const moves = parseAlgorithm(session.solution);
  const program = compileGripSolveC114(moves);
  _showcaseRestoreSource = { ...base, program };
  return _showcaseRestoreSource;
}
