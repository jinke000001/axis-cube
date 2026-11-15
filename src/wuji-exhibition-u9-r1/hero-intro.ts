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

export interface HeroLiveTimerState {
  phase: HeroCutPhase;
  showcase: string;
  duration: number;
  displayTime: number;
  maxTimeSeen: number;
  completedHold: boolean;
  resetGeneration: number;
}

export interface HeroLiveTimerSample {
  phase: HeroCutPhase;
  showcase: string;
  time: number;
  duration: number;
  resetGeneration: number;
}

export function createInitialHeroTimerState(
  phase: HeroCutPhase,
  showcase: string,
): HeroLiveTimerState {
  return {
    phase,
    showcase,
    duration: 0,
    displayTime: 0,
    maxTimeSeen: 0,
    completedHold: false,
    resetGeneration: 0,
  };
}

/**
 * Tracks the hero competition stopwatch: holds 0.00 during the intro cuts,
 * counts up during the solve pass, and latches on the final solve duration
 * once the animation finishes or wraps for replay.
 */
export function stepHeroLiveTimer(
  state: HeroLiveTimerState,
  sample: HeroLiveTimerSample,
): HeroLiveTimerState {
  const duration = Number.isFinite(sample.duration) && sample.duration > 0 ? sample.duration : 0;
  const rawTime = Number.isFinite(sample.time) && sample.time > 0 ? sample.time : 0;

  if (sample.phase !== "solve") {
    return {
      phase: sample.phase,
      showcase: sample.showcase,
      duration,
      displayTime: 0,
      maxTimeSeen: 0,
      completedHold: false,
      resetGeneration: sample.resetGeneration,
    };
  }

  const enteredSolve = state.phase !== "solve";
  const switchedShowcase = state.showcase !== sample.showcase;
  const manualReset = state.resetGeneration !== sample.resetGeneration;

  if (enteredSolve || switchedShowcase || manualReset) {
    // Ignore stale intro playback time before the transition's seek(0) settles.
    const seededTime = rawTime <= 0.35 ? (duration > 0 ? Math.min(rawTime, duration) : rawTime) : 0;
    return {
      phase: sample.phase,
      showcase: sample.showcase,
      duration,
      displayTime: seededTime,
      maxTimeSeen: seededTime,
      completedHold: false,
      resetGeneration: sample.resetGeneration,
    };
  }

  if (state.completedHold) {
    const heldTime = duration > 0 ? duration : state.displayTime;
    if (duration === state.duration && heldTime === state.displayTime) {
      return state;
    }
    return {
      ...state,
      duration,
      displayTime: heldTime,
    };
  }

  const clampedTime = duration > 0 ? Math.min(rawTime, duration) : rawTime;
  const reachedEnd = duration > 0 && clampedTime >= duration - 0.015;
  const wrappedLoop =
    duration > 0 && state.maxTimeSeen >= duration * 0.65 && clampedTime < state.maxTimeSeen * 0.4;

  if (reachedEnd || wrappedLoop) {
    return {
      ...state,
      duration,
      displayTime: duration,
      maxTimeSeen: duration,
      completedHold: true,
    };
  }

  const nextMax = Math.max(state.maxTimeSeen, clampedTime);
  if (
    duration === state.duration &&
    Math.abs(clampedTime - state.displayTime) < 1e-6 &&
    nextMax === state.maxTimeSeen
  ) {
    return state;
  }

  return {
    ...state,
    duration,
    displayTime: clampedTime,
    maxTimeSeen: nextMax,
  };
}

export function formatHeroTimerDisplay(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  return `${safe.toFixed(2)}s`;
}
