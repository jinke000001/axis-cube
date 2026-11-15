import { describe, expect, it, vi } from "vitest";
import {
  HERO_INTRO_FALLBACK_DELAY_MS,
  HERO_INTRO_SOLVE_DELAY_MS,
  createInitialHeroTimerState,
  formatHeroTimerDisplay,
  scheduleHeroIntroSequence,
  shouldAutoStartHeroSolve,
  stepHeroLiveTimer,
} from "./hero-intro";

describe("hero intro guard", () => {
  it("advances through all ortho cuts and enters solve exactly once", () => {
    vi.useFakeTimers();
    try {
      const cuts: string[] = [];
      let completed = 0;

      const cancel = scheduleHeroIntroSequence({
        onCut: (phase) => cuts.push(phase),
        onComplete: () => {
          completed += 1;
        },
        setTimer: (fn, ms) => Number(globalThis.setTimeout(fn, ms)),
        clearTimer: (id) => globalThis.clearTimeout(id),
      });

      vi.advanceTimersByTime(349);
      expect(cuts).toEqual([]);
      expect(completed).toBe(0);

      vi.advanceTimersByTime(1);
      expect(cuts).toEqual(["xray-front"]);

      vi.advanceTimersByTime(800);
      expect(cuts).toEqual(["xray-front", "xray-top-exploded"]);

      vi.advanceTimersByTime(800);
      expect(cuts).toEqual(["xray-front", "xray-top-exploded", "xray-side"]);

      vi.advanceTimersByTime(800);
      expect(completed).toBe(1);

      vi.advanceTimersByTime(HERO_INTRO_FALLBACK_DELAY_MS);
      expect(completed).toBe(1);

      cancel();
    } finally {
      vi.useRealTimers();
    }
  });

  it("falls back to solve via watchdog even if the primary solve timer is dropped", () => {
    const queue = new Map<number, { delay: number; fn: () => void }>();
    let nextId = 1;
    let completed = 0;

    scheduleHeroIntroSequence({
      onCut: () => {},
      onComplete: () => {
        completed += 1;
      },
      setTimer: (fn, delayMs) => {
        const id = nextId++;
        queue.set(id, { delay: delayMs, fn });
        return id;
      },
      clearTimer: (id) => {
        queue.delete(id);
      },
    });

    // Drop the primary solve timer to simulate a missed/stalled cut timer.
    for (const [id, entry] of [...queue.entries()]) {
      if (entry.delay === HERO_INTRO_SOLVE_DELAY_MS) {
        queue.delete(id);
      }
    }

    const fallback = [...queue.values()].find(
      (entry) => entry.delay === HERO_INTRO_FALLBACK_DELAY_MS,
    );
    expect(fallback).toBeDefined();
    fallback?.fn();
    expect(completed).toBe(1);
  });

  it("triggers deferred auto-start only once when stage finishes loading during solve", () => {
    expect(
      shouldAutoStartHeroSolve({
        phase: "xray-top-exploded",
        pinned: false,
        ready: true,
        playing: false,
        autoStarted: false,
      }),
    ).toBe(false);

    expect(
      shouldAutoStartHeroSolve({
        phase: "solve",
        pinned: false,
        ready: false,
        playing: false,
        autoStarted: false,
      }),
    ).toBe(false);

    expect(
      shouldAutoStartHeroSolve({
        phase: "solve",
        pinned: false,
        ready: true,
        playing: false,
        autoStarted: false,
      }),
    ).toBe(true);

    expect(
      shouldAutoStartHeroSolve({
        phase: "solve",
        pinned: false,
        ready: true,
        playing: false,
        autoStarted: true,
      }),
    ).toBe(false);

    expect(
      shouldAutoStartHeroSolve({
        phase: "solve",
        pinned: true,
        ready: true,
        playing: false,
        autoStarted: false,
      }),
    ).toBe(false);
  });

  it("counts up live from 0.00s during solve, holds final duration across loops, and resets on replay or preset change", () => {
    let timer = createInitialHeroTimerState("black", "solve-54");
    expect(formatHeroTimerDisplay(timer.displayTime)).toBe("0.00s");

    // Intro playback advances stage time, but hero timer stays at 0.00s until entering solve.
    timer = stepHeroLiveTimer(timer, {
      phase: "xray-top-exploded",
      showcase: "solve-54",
      time: 1.42,
      duration: 21.28,
      resetGeneration: 0,
    });
    expect(formatHeroTimerDisplay(timer.displayTime)).toBe("0.00s");

    // Transition into solve ignores stale >0.35s intro timestamp and restarts cleanly at 0.00s.
    timer = stepHeroLiveTimer(timer, {
      phase: "solve",
      showcase: "solve-54",
      time: 2.71,
      duration: 21.28,
      resetGeneration: 0,
    });
    expect(formatHeroTimerDisplay(timer.displayTime)).toBe("0.00s");
    expect(timer.completedHold).toBe(false);

    // Mid-solve counting up
    timer = stepHeroLiveTimer(timer, {
      phase: "solve",
      showcase: "solve-54",
      time: 6.42,
      duration: 21.28,
      resetGeneration: 0,
    });
    expect(formatHeroTimerDisplay(timer.displayTime)).toBe("6.42s");

    timer = stepHeroLiveTimer(timer, {
      phase: "solve",
      showcase: "solve-54",
      time: 21.21,
      duration: 21.28,
      resetGeneration: 0,
    });
    expect(formatHeroTimerDisplay(timer.displayTime)).toBe("21.21s");

    // Stage loops back near 0 after passing end -> hold final duration 21.28s
    timer = stepHeroLiveTimer(timer, {
      phase: "solve",
      showcase: "solve-54",
      time: 0.05,
      duration: 21.28,
      resetGeneration: 0,
    });
    expect(timer.completedHold).toBe(true);
    expect(formatHeroTimerDisplay(timer.displayTime)).toBe("21.28s");

    // Keeps holding 21.28s through subsequent loop frames
    timer = stepHeroLiveTimer(timer, {
      phase: "solve",
      showcase: "solve-54",
      time: 4.5,
      duration: 21.28,
      resetGeneration: 0,
    });
    expect(formatHeroTimerDisplay(timer.displayTime)).toBe("21.28s");

    // Manual replay resets hold and counts from 0.00s again
    timer = stepHeroLiveTimer(timer, {
      phase: "solve",
      showcase: "solve-54",
      time: 0.12,
      duration: 21.28,
      resetGeneration: 1,
    });
    expect(timer.completedHold).toBe(false);
    expect(formatHeroTimerDisplay(timer.displayTime)).toBe("0.12s");

    // Switching showcase preset resets hold
    timer = stepHeroLiveTimer(timer, {
      phase: "solve",
      showcase: "gan-pll-08",
      time: 0,
      duration: 1.84,
      resetGeneration: 1,
    });
    expect(timer.completedHold).toBe(false);
    expect(formatHeroTimerDisplay(timer.displayTime)).toBe("0.00s");
  });
});
