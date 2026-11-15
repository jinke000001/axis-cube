import { describe, expect, it, vi } from "vitest";
import {
  HERO_INTRO_FALLBACK_DELAY_MS,
  HERO_INTRO_SOLVE_DELAY_MS,
  scheduleHeroIntroSequence,
  shouldAutoStartHeroSolve,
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
});
