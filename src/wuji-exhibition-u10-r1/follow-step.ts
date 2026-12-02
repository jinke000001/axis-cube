import { advancePlayback, type ClockAdvance } from "../wuji-exhibition-u8-r1/playback-clock";

/** Step starts after the opening grip, plus the end of the demonstration. */
export function followStops(starts: readonly number[], duration: number): number[] {
  const stops: number[] = [];
  for (const start of starts) {
    if (start > 1e-6 && (stops.length === 0 || start - stops[stops.length - 1] > 1e-6)) stops.push(start);
  }
  if (duration > 1e-6 && (stops.length === 0 || duration - stops[stops.length - 1] > 1e-6)) stops.push(duration);
  return stops;
}

/** Play at most one source step. A long gap still stops on the first boundary instead of skipping ahead. */
export function advanceFollowStep(
  time: number,
  elapsedSeconds: number,
  speed: number,
  duration: number,
  stops: readonly number[],
): ClockAdvance {
  const next = advancePlayback(time, elapsedSeconds, speed, duration);
  for (const stop of stops) {
    if (stop > time + 1e-8 && stop <= next.time + 1e-8) return { time: stop, playing: false, cycles: 0 };
  }
  return next;
}
