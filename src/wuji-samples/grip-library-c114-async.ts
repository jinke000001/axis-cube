import type { FingerProgram, FingerSegment } from "../scene/finger-program";
import { approvedEntry } from "../wuji-exhibition-u9-r1/library-availability";
import { applyContextHandoffC109 } from "./context-handoff-c109-core";
import {
  applyDoubleStrokeReplacements,
  type DoubleStrokeNotation,
} from "./double-stroke-c110-core";
import { compileGripLibraryC114FromOld } from "./grip-library-c114-core";

const C114_FIRST_ID_SET = new Set([
  "gan-f2l-40",
  "gan-f2l-18",
  "gan-f2l-19",
  "gan-f2l-21",
  "gan-f2l-22",
]);

const asyncCache = new Map<string, FingerProgram>();
const inflightCache = new Map<string, Promise<FingerProgram>>();
let refSegmentsPromise: Promise<readonly FingerSegment[]> | null = null;

async function loadContinuousReferenceSegments(): Promise<readonly FingerSegment[]> {
  if (!refSegmentsPromise) {
    refSegmentsPromise = import("./continuous-phrase").then(
      (m) => m.createContinuousPhrase("gan-f2l-40").segments,
    );
  }
  return refSegmentsPromise;
}

async function compileU4PhraseAsync(u4Export: string, id: string): Promise<FingerProgram> {
  switch (u4Export) {
    case "createBidirectionalSlicePhrase":
      return (await import("./bidirectional-slice-phrase")).createBidirectionalSlicePhrase(id);
    case "createRingFrontPhrase":
      return (await import("./ring-front-phrase")).createRingFrontPhrase(id);
    case "createMixedRingPhrase":
      return (await import("./mixed-ring-phrase")).createMixedRingPhrase(id);
    case "createYawUpperPhrase":
      return (await import("./yaw-upper-phrase")).createYawUpperPhrase(id);
    case "createLowerWideProgram":
      return (await import("./lower-wide-program")).createLowerWideProgram(id);
    case "createWideBackSupportV3Phrase":
      return (await import("./wide-back-support-v3-phrase")).createWideBackSupportV3Phrase(id);
    case "createWideFrontTipPhrase":
      return (await import("./wide-front-tip-phrase")).createWideFrontTipPhrase(id);
    case "createDoubleSlicePhrase":
      return (await import("./double-slice-phrase")).createDoubleSlicePhrase(id);
    case "createUpperWidePhrase":
      return (await import("./upper-wide-phrase")).createUpperWidePhrase(id);
    case "createRotationHalfPhrase":
      return (await import("./rotation-half-phrase")).createRotationHalfPhrase(id);
    case "createForwardThumbV3Phrase":
      return (await import("./forward-thumb-v3-phrase")).createForwardThumbV3Phrase(id);
    case "createBottomPhrase":
      return (await import("./bottom-phrase")).createBottomPhrase(id);
    case "createBottomZPhrase":
      return (await import("./bottom-z-phrase")).createBottomZPhrase(id);
    case "createUpperRingPhrase":
      return (await import("./upper-ring-phrase")).createUpperRingPhrase(id);
    case "createLeftFrontPhrase":
      return (await import("./left-front-phrase")).createLeftFrontPhrase(id);
    case "createContinuousPhrase":
      return (await import("./continuous-phrase")).createContinuousPhrase(id);
    case "createRUPhrase":
      return (await import("./ru-phrase")).createRUPhrase(id);
    case "createRotationPhrase":
      return (await import("./rotation-phrase")).createRotationPhrase(id);
    case "createFrontPhrase":
      return (await import("./front-phrase")).createFrontPhrase(id);
    case "createWidePhrase":
      return (await import("./wide-phrase")).createWidePhrase(id);
    case "createHalfPhrase":
      return (await import("./half-phrase")).createHalfPhrase(id);
    case "createComposedPhrase":
      return (await import("./composed-phrase")).createComposedPhrase(id);
    case "createSlicePhrase":
      return (await import("./slice-phrase")).createSlicePhrase(id);
    case "createBackPhrase":
      return (await import("./back-phrase")).createBackPhrase(id);
    case "createExtendedWidePhrase":
      return (await import("./extended-wide-phrase")).createExtendedWidePhrase(id);
    default:
      throw new Error("未找到本条已验动作 " + u4Export);
  }
}

async function compileDoubleStrokeAsync(
  id: string,
  u4Export: string,
): Promise<FingerProgram> {
  const u4 = await compileU4PhraseAsync(u4Export, id);
  // Handoff matching reads F2L 40 segments 4 and 9. M-slice PLL phrases reach
  // that check after their own transfer is relabeled, so the reference has to
  // be present even when this phrase has no continuous return. Other formulas
  // keep the previous skip so they do not download the F2L 40 phrase.
  const touchesCanonicalReference =
    id.includes("pll") ||
    id === "gan-oll-12" ||
    id === "gan-oll-47" ||
    id === "gan-f2l-33" ||
    u4.segments.some(
      (s) =>
        s.stage === "TRANSFER" &&
        s.active === "right" &&
        s.phase.startsWith("指尖离面 · 沿方边连续换握"),
    );
  const refSegments = touchesCanonicalReference ? await loadContinuousReferenceSegments() : [];
  let old = applyContextHandoffC109(u4, id, () => refSegments, "all3");
  if (id === "gan-oll-18") {
    const { applyRetainedWidePairC112 } = await import("./retained-wide-pair-c112-core");
    old = applyRetainedWidePairC112(id, old);
  }

  const needed = new Set<DoubleStrokeNotation>();
  for (const step of old.steps) {
    if (
      step.move.notation === "M2'" ||
      step.move.notation === "D2" ||
      step.move.notation === "U2"
    ) {
      needed.add(step.move.notation);
    }
  }
  if (!needed.size) return old;

  const locals = new Map<DoubleStrokeNotation, () => FingerProgram>();
  if (needed.has("U2")) {
    const { createLocalU2Program } = await import("./compact-relay-local-c111");
    locals.set("U2", createLocalU2Program);
  }
  if (needed.has("M2'")) {
    const { createLocalMiddleDoubleProgram } = await import("./middle-double-local-c110");
    locals.set("M2'", createLocalMiddleDoubleProgram);
  }
  if (needed.has("D2")) {
    const { createLocalBottomDoubleProgram } = await import("./bottom-double-local-c110");
    locals.set("D2", createLocalBottomDoubleProgram);
  }

  return applyDoubleStrokeReplacements(id, old, (notation) => locals.get(notation)!());
}

/**
 * Dynamically compile a single CFOP library formula program, loading only the phrase
 * module and calibration asset required by `id`.
 */
export async function createGripLibraryC114Async(id: string): Promise<FingerProgram> {
  const cached = asyncCache.get(id);
  if (cached) return cached;
  const inflight = inflightCache.get(id);
  if (inflight) return inflight;

  const task = (async () => {
    let program: FingerProgram;
    if (C114_FIRST_ID_SET.has(id)) {
      const { createGripPhraseC114 } = await import("./grip-phrase-c114");
      program = createGripPhraseC114(id);
    } else {
      const entry = approvedEntry(id);
      if (!entry) throw new Error("本条演示仍在校准");
      const old = await compileDoubleStrokeAsync(id, entry.u4Export);
      program = compileGripLibraryC114FromOld(id, old);
    }
    asyncCache.set(id, program);
    inflightCache.delete(id);
    return program;
  })().catch((err) => {
    inflightCache.delete(id);
    throw err;
  });

  inflightCache.set(id, task);
  return task;
}
