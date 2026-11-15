import type { FingerProgram } from "../scene/finger-program";
import { createDoubleStrokeProgram } from "./double-stroke-c110";
import { createGripPhraseC114, C114_FIRST_IDS } from "./grip-phrase-c114";
import { compileGripLibraryC114FromOld } from "./grip-library-c114-core";

const cache = new Map<string, FingerProgram>();
/** Migration compiler, deliberately separate from the accepted U7 provider. */
export function createGripLibraryC114(id: string): FingerProgram {
  if (cache.has(id)) return cache.get(id)!;
  if ((C114_FIRST_IDS as readonly string[]).includes(id)) {
    const p = createGripPhraseC114(id);
    cache.set(id, p);
    return p;
  }
  const program = compileGripLibraryC114FromOld(id, createDoubleStrokeProgram(id));
  cache.set(id, program);
  return program;
}
