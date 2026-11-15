export type HeroCutPhase = "black" | "xray-front" | "xray-top-exploded" | "xray-side" | "solve";

export type HeroIntroOrthoCut = Exclude<HeroCutPhase, "black" | "solve">;

export const HERO_INTRO_CUTS: readonly { delayMs: number; phase: HeroIntroOrthoCut }[] = [
  { delayMs: 350, phase: "xray-front" },
  { delayMs: 1150, phase: "xray-top-exploded" },
  { delayMs: 1950, phase: "xray-side" },
];

export const HERO_INTRO_SOLVE_DELAY_MS = 2750;
export const HERO_INTRO_FALLBACK_DELAY_MS = 3400;

export function isHeroCutPhase(value: string | null): value is HeroCutPhase {
  return (
    value === "black" ||
    value === "xray-front" ||
    value === "xray-top-exploded" ||
    value === "xray-side" ||
    value === "solve"
  );
}

export interface HeroIntroScheduleOptions {
  onCut: (phase: HeroIntroOrthoCut) => void;
  onComplete: () => void;
  setTimer?: (fn: () => void, delayMs: number) => number;
  clearTimer?: (id: number) => void;
  solveDelayMs?: number;
  fallbackDelayMs?: number;
}

/**
 * Schedules the hero intro ortho cuts and guarantees a single completion transition
 * into "solve" via both the target timer and a bounded fallback watchdog.
 */
export function scheduleHeroIntroSequence({
  onCut,
  onComplete,
  setTimer = (fn, delayMs) => Number(globalThis.setTimeout(fn, delayMs)),
  clearTimer = (id) => globalThis.clearTimeout(id),
  solveDelayMs = HERO_INTRO_SOLVE_DELAY_MS,
  fallbackDelayMs = HERO_INTRO_FALLBACK_DELAY_MS,
}: HeroIntroScheduleOptions): () => void {
  let disposed = false;
  let completed = false;
  const timers: number[] = [];

  const clearAll = () => {
    for (const id of timers) {
      clearTimer(id);
    }
    timers.length = 0;
  };

  const finishOnce = () => {
    if (disposed || completed) return;
    completed = true;
    clearAll();
    onComplete();
  };

  for (const step of HERO_INTRO_CUTS) {
    if (step.delayMs >= solveDelayMs) continue;
    timers.push(
      setTimer(() => {
        if (disposed || completed) return;
        onCut(step.phase);
      }, step.delayMs),
    );
  }

  timers.push(setTimer(finishOnce, solveDelayMs));
  timers.push(setTimer(finishOnce, Math.max(solveDelayMs, fallbackDelayMs)));

  return () => {
    disposed = true;
    clearAll();
  };
}

export interface HeroSolveAutoStartParams {
  phase: HeroCutPhase;
  pinned: boolean;
  ready: boolean;
  playing: boolean;
  error?: string;
  autoStarted: boolean;
}

/** Ensures the competition solve begins playing even when stage readiness completes after the intro timer. */
export function shouldAutoStartHeroSolve(params: HeroSolveAutoStartParams): boolean {
  return (
    params.phase === "solve" &&
    !params.pinned &&
    params.ready &&
    !params.playing &&
    !params.error &&
    !params.autoStarted
  );
}
