import { RACE_DURATION, type HandPose } from "./motion";
import type { FingerProgram, FingerSegment } from "./finger-program";
import { retainJoinedGrip } from "./finger-program-assembly";

const ARC_DIVISIONS = 128;
const RAMP = 0.15;
const TURN_FLOOR = 2.05 / 60;
const VISIBLE_FLOOR = 3 / 60;
const OTHER_FLOOR = 1e-6;

interface Arc {
  cumulative: number[];
  length: number;
}

function handDistance(a: HandPose, b: HandPose) {
  const joint = Math.max(
    0,
    ...Object.keys(a.joints ?? {}).map((key) =>
      Math.abs(a.joints![key] - (b.joints?.[key] ?? 0)),
    ),
  );
  return a.position.distanceTo(b.position)
    + 0.07 * a.quaternion.angleTo(b.quaternion)
    + 0.025 * joint;
}

function measureArc(segment: FingerSegment): Arc {
  const cumulative = [0];
  let previous = segment.sample(0);
  for (let i = 1; i <= ARC_DIVISIONS; i++) {
    const pose = segment.sample(i / ARC_DIVISIONS);
    const distance = Math.max(
      handDistance(previous.left, pose.left),
      handDistance(previous.right, pose.right),
      0.045 * Math.abs(pose.angle - previous.angle),
    );
    cumulative.push(cumulative.at(-1)! + distance);
    previous = pose;
  }
  return { cumulative, length: cumulative.at(-1)! };
}

/** Integral of a smooth velocity ramp, followed by cruise and deceleration. */
function distanceAt(time: number) {
  if (time <= 0) return 0;
  if (time >= 1) return 1;
  const integral = (u: number) => u ** 6 - 3 * u ** 5 + 2.5 * u ** 4;
  if (time < RAMP) return RAMP * integral(time / RAMP) / (1 - RAMP);
  if (time > 1 - RAMP)
    return 1 - RAMP * integral((1 - time) / RAMP) / (1 - RAMP);
  return (time - RAMP / 2) / (1 - RAMP);
}

function sourceProgress(arc: Arc, time: number) {
  if (time <= 0) return 0;
  if (time >= 1) return 1;
  if (arc.length < 1e-12) return time;
  const target = distanceAt(time) * arc.length;
  let lo = 0, hi = arc.cumulative.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (arc.cumulative[mid] <= target) lo = mid;
    else hi = mid;
  }
  const span = arc.cumulative[hi] - arc.cumulative[lo];
  return (lo + (span > 0 ? (target - arc.cumulative[lo]) / span : 0))
    / ARC_DIVISIONS;
}

export interface RetimeOptions {
  weights?: readonly number[];
  lower?: readonly number[];
}

/**
 * Change only timing, retaining the exact original pose/contact path and order.
 * TURN segments receive at least 2.05 nominal 60 Hz frames. This is a visibility
 * budget, not a mechanical speed or perceptual-fluidity guarantee. `cost`
 * remains the source compiler's relative budget for compatibility; it is not
 * the arc metric or an estimate of physical execution seconds.
 */
export function retimeFingerProgram(
  program: FingerProgram,
  options?: RetimeOptions,
): FingerProgram {
  if (!program.segments.length) return program;
  if (!Number.isFinite(program.duration) || program.duration <= 0)
    throw new Error("动作时长必须是有限的正数。");
  const lower = options?.lower
    ? options.lower.map((value, i) =>
        program.segments[i].stage === "TURN"
          ? Math.max(TURN_FLOOR, value)
          : Math.max(OTHER_FLOOR, value),
      )
    : program.segments.map((segment) =>
        segment.stage === "TURN" ? TURN_FLOOR : OTHER_FLOOR,
      );
  if (lower.reduce((sum, value) => sum + value, 0) > program.duration)
    throw new Error("当前时长无法容纳每次转层的最低显示时间，请延长演示时长。");

  const arcs = program.segments.map(measureArc);
  const weights = options?.weights
    ? options.weights.map((w) => Math.max(w, 1e-5))
    : arcs.map((arc) => Math.max(arc.length, 1e-5));
  let lo = 0, hi = program.duration / Math.min(...weights);
  for (let pass = 0; pass < 80; pass++) {
    const scale = (lo + hi) / 2;
    const sum = weights.reduce((total, weight, i) =>
      total + Math.max(lower[i], scale * weight), 0);
    if (sum > program.duration) hi = scale;
    else lo = scale;
  }
  let time = 0;
  const segments = program.segments.map((source, i): FingerSegment => {
    const span = i === program.segments.length - 1
      ? program.duration - time
      : Math.max(lower[i], lo * weights[i]);
    const segment = {
      ...source,
      start: time,
      duration: span,
      sample: (progress: number) => source.sample(sourceProgress(arcs[i], progress)),
    };
    time += span;
    return segment;
  });
  const starts = new Map<number, number>();
  for (const segment of segments)
    if (!starts.has(segment.index)) starts.set(segment.index, segment.start);
  const steps = program.steps.map((step, i) => {
    const start = starts.get(i), end = starts.get(i + 1) ?? program.duration;
    if (start === undefined || end < start)
      throw new Error("动作片段与步骤顺序不一致，无法重排时间。");
    return { ...step, start, duration: end - start };
  });
  return {
    ...program,
    steps,
    segments,
    sample: (at: number) => {
      if (at >= program.duration) return program.sample(program.duration);
      const current = Math.max(0, at);
      let lo = 0, hi = segments.length - 1;
      while (lo < hi) {
        const mid = (lo + hi + 1) >> 1;
        if (segments[mid].start <= current) lo = mid;
        else hi = mid - 1;
      }
      const segment = segments[lo], original = program.segments[lo];
      const progress = sourceProgress(arcs[lo], (current - segment.start) / segment.duration);
      const end = original.start + original.duration;
      // Keep the public source sampler inside this half-open segment despite
      // normalization rounding at block boundaries. Geometry still comes from
      // that original sampler; metadata (orientation/finger/phase) is retained.
      const epsilon = Math.min(original.duration / 4, Number.EPSILON * Math.max(1, end) * 16);
      const originalTime = Math.max(original.start + epsilon,
        Math.min(end - epsilon, original.start + original.duration * progress));
      return program.sample(originalTime);
    },
  };
}

function resolveSubSegment(
  group: readonly FingerSegment[],
  progress: number,
): { segment: FingerSegment; localProgress: number } {
  const clamped = Math.max(0, Math.min(1, progress));
  if (group.length === 1) {
    return { segment: group[0], localProgress: clamped };
  }
  const weights = group.map((s) => Math.max(s.duration, 1e-6));
  const total = weights.reduce((a, b) => a + b, 0);
  const target = clamped * total;
  let acc = 0;
  for (let i = 0; i < group.length; i++) {
    const nextAcc = acc + weights[i];
    if (target <= nextAcc || i === group.length - 1) {
      const localProgress =
        weights[i] > 0
          ? Math.max(0, Math.min(1, (target - acc) / weights[i]))
          : 0;
      return { segment: group[i], localProgress };
    }
    acc = nextAcc;
  }
  return { segment: group.at(-1)!, localProgress: 1 };
}

function segmentChangesPose(segment: FingerSegment): boolean {
  const start = segment.sample(0);
  for (const p of [0.25, 0.5, 0.75, 1]) {
    const pose = segment.sample(p);
    const distance = Math.max(
      handDistance(start.left, pose.left),
      handDistance(start.right, pose.right),
      0.045 * Math.abs(pose.angle - start.angle),
    );
    if (distance > 1e-5) return true;
  }
  return false;
}

function prepareCompetitionProgram(program: FingerProgram): FingerProgram {
  const joined = retainJoinedGrip(
    program.steps.map((s) => s.move),
    program.segments,
  );
  const allGroups: FingerSegment[][] = [];
  for (let stepIndex = 0; stepIndex < program.steps.length; stepIndex++) {
    const stepSegments = joined.segments.filter((s) => s.index === stepIndex);
    const activeSegments = stepSegments.filter(
      (s) => s.stage === "TURN" || segmentChangesPose(s),
    );
    const kept =
      activeSegments.length > 0 ? activeSegments : [stepSegments[0]];
    for (const seg of kept) {
      const prevGroup = allGroups.at(-1);
      if (
        prevGroup &&
        prevGroup[0].index === stepIndex &&
        seg.stage !== "TURN" &&
        seg.stage !== "HOLD" &&
        prevGroup[0].stage === seg.stage
      ) {
        prevGroup.push(seg);
      } else {
        allGroups.push([seg]);
      }
    }
  }

  let totalDuration = 0;
  const cleanedSegments: FingerSegment[] = allGroups.map((group) => {
    const first = group[0];
    const groupDuration = group.reduce(
      (sum, s) => sum + Math.max(s.duration, 1e-6),
      0,
    );
    const seg: FingerSegment = {
      ...first,
      start: totalDuration,
      duration: groupDuration,
      sample: (p: number) => {
        const { segment, localProgress } = resolveSubSegment(group, p);
        return segment.sample(localProgress);
      },
    };
    totalDuration += groupDuration;
    return seg;
  });

  const starts = new Map<number, number>();
  for (const segment of cleanedSegments) {
    if (!starts.has(segment.index)) starts.set(segment.index, segment.start);
  }
  const steps = program.steps.map((step, i) => {
    const start = starts.get(i);
    const end = starts.get(i + 1) ?? totalDuration;
    if (start === undefined || end < start) {
      throw new Error("动作片段与步骤顺序不一致，无法重排时间。");
    }
    return { ...step, start, duration: end - start };
  });

  return {
    ...program,
    duration: totalDuration,
    steps,
    segments: cleanedSegments,
    sample: (at: number) => {
      if (at >= totalDuration) return program.sample(program.duration);
      const current = Math.max(0, at);
      let lo = 0,
        hi = cleanedSegments.length - 1;
      while (lo < hi) {
        const mid = (lo + hi + 1) >> 1;
        if (cleanedSegments[mid].start <= current) lo = mid;
        else hi = mid - 1;
      }
      const seg = cleanedSegments[lo];
      const group = allGroups[lo];
      const p =
        seg.duration > 0
          ? Math.max(0, Math.min(1, (current - seg.start) / seg.duration))
          : 0;
      const { segment: original, localProgress } = resolveSubSegment(group, p);
      const end = original.start + original.duration;
      const epsilon = Math.min(
        original.duration / 4,
        Number.EPSILON * Math.max(1, end) * 16,
      );
      const originalTime = Math.max(
        original.start + epsilon,
        Math.min(
          end - epsilon,
          original.start + original.duration * localProgress,
        ),
      );
      return program.sample(originalTime);
    },
  };
}

export interface CompetitionProgramOptions {
  personal?: boolean;
  targetDuration?: number;
}

/**
 * Retime an already compiled FingerProgram into competition (speed) cadence:
 * - Preserves all poses, contact points, and move order via retimeFingerProgram.
 * - Weights TURN segments by quarter turns (same time per 90° for finger and
 *   wrist turns, ~1.6x for 180° turns) with a 2.05/60s floor.
 * - Gives every visible PREPARE/CONTACT/RELEASE/TRANSFER/REGRIP segment at
 *   least 3/60s while removing redundant zero-motion/non-retained segments.
 * - Targets ~5s (RACE_DURATION) for a full personal solve, relaxing when
 *   needed so all segment floors and rhythm ratios are respected.
 */
export function compileCompetitionProgram(
  program: FingerProgram,
  options: CompetitionProgramOptions = {},
): FingerProgram {
  if (!program.segments.length || !program.steps.length) return program;
  const cleaned = prepareCompetitionProgram(program);
  const isPersonal = options.personal ?? cleaned.steps.length >= 20;
  const baseQuarterTurn = 0.092;
  const singleTransferBudget = 0.072;

  const turnCounts = new Map<number, number>();
  const nonTurnCounts = new Map<number, number>();
  for (const seg of cleaned.segments) {
    if (seg.stage === "TURN") {
      turnCounts.set(seg.index, (turnCounts.get(seg.index) ?? 0) + 1);
    } else if (seg.stage !== "HOLD") {
      nonTurnCounts.set(seg.index, (nonTurnCounts.get(seg.index) ?? 0) + 1);
    }
  }

  const lower = cleaned.segments.map((seg) => {
    if (seg.stage === "TURN") return TURN_FLOOR;
    if (seg.stage === "HOLD") return OTHER_FLOOR;
    return VISIBLE_FLOOR;
  });

  const weights = cleaned.segments.map((seg) => {
    if (seg.stage === "TURN") {
      const move = cleaned.steps[seg.index]?.move;
      const multiple = move?.turns === 2 ? 1.6 : 1.0;
      const stepTurns = Math.max(1, turnCounts.get(seg.index) ?? 1);
      return Math.max(TURN_FLOOR, (baseQuarterTurn * multiple) / stepTurns);
    }
    if (seg.stage === "HOLD") {
      return OTHER_FLOOR;
    }
    const stepNonTurns = nonTurnCounts.get(seg.index) ?? 1;
    if (stepNonTurns === 1) {
      return singleTransferBudget;
    }
    return VISIBLE_FLOOR;
  });

  const minFloorSum = lower.reduce((sum, v) => sum + v, 0);
  const idealTotal = weights.reduce(
    (sum, w, i) => sum + Math.max(lower[i], w),
    0,
  );
  const rawTarget =
    options.targetDuration ??
    (isPersonal
      ? Math.max(RACE_DURATION, idealTotal)
      : Math.max(0.45, idealTotal));
  const targetDuration =
    Math.ceil(Math.max(rawTarget, minFloorSum) * 100) / 100;

  return retimeFingerProgram(
    { ...cleaned, duration: targetDuration },
    { weights, lower },
  );
}
