import { RACE_DURATION, type HandPose } from "./motion";
import type { FingerProgram, FingerSegment } from "./finger-program";
import { retainJoinedGrip } from "./finger-program-assembly";

const ARC_DIVISIONS = 128;
const RAMP = 0.15;
const TURN_FLOOR = 2.05 / 60;
const VISIBLE_FLOOR = 3 / 60;
const OTHER_FLOOR = 1e-6;

export const COMP_MAX_LINEAR_SPEED = 6.5;
export const COMP_MAX_LINEAR_ACCEL = 240;
export const COMP_MAX_ANGULAR_SPEED_DEG = 1500;
export const COMP_MAX_ANGULAR_ACCEL_DEG = 85000;
export const COMP_LARGE_MOTION_RAMP = 0.35;
export const COMP_SMALL_MOTION_RAMP = 0.25;

const RAD_TO_DEG = 180 / Math.PI;

interface Arc {
  cumulative: number[];
  length: number;
  linearDistance: number;
  angularDistanceDeg: number;
}

function handDistance(
  a: HandPose,
  b: HandPose,
  angularWeight = 0.07,
) {
  const joint = Math.max(
    0,
    ...Object.keys(a.joints ?? {}).map((key) =>
      Math.abs(a.joints![key] - (b.joints?.[key] ?? 0)),
    ),
  );
  return (
    a.position.distanceTo(b.position) +
    angularWeight * a.quaternion.angleTo(b.quaternion) +
    0.025 * joint
  );
}

function measureArc(
  segment: FingerSegment,
  competitionPhysics = false,
): Arc {
  const cumulative = [0];
  let previous = segment.sample(0);
  let linearLeft = 0;
  let linearRight = 0;
  let angularLeftDeg = 0;
  let angularRightDeg = 0;
  for (let i = 1; i <= ARC_DIVISIONS; i++) {
    const pose = segment.sample(i / ARC_DIVISIONS);
    const dPosL = previous.left.position.distanceTo(pose.left.position);
    const dPosR = previous.right.position.distanceTo(pose.right.position);
    const dAngLDeg =
      previous.left.quaternion.angleTo(pose.left.quaternion) * RAD_TO_DEG;
    const dAngRDeg =
      previous.right.quaternion.angleTo(pose.right.quaternion) * RAD_TO_DEG;
    linearLeft += dPosL;
    linearRight += dPosR;
    angularLeftDeg += dAngLDeg;
    angularRightDeg += dAngRDeg;

    const distance = competitionPhysics
      ? Math.max(
          dPosL,
          dPosR,
          (dAngLDeg / COMP_MAX_ANGULAR_SPEED_DEG) * COMP_MAX_LINEAR_SPEED,
          (dAngRDeg / COMP_MAX_ANGULAR_SPEED_DEG) * COMP_MAX_LINEAR_SPEED,
          0.02 *
            Math.max(
              handDistance(previous.left, pose.left, 0),
              handDistance(previous.right, pose.right, 0),
            ),
          0.045 * Math.abs(pose.angle - previous.angle),
        )
      : Math.max(
          handDistance(previous.left, pose.left, 0.07),
          handDistance(previous.right, pose.right, 0.07),
          0.045 * Math.abs(pose.angle - previous.angle),
        );
    cumulative.push(cumulative.at(-1)! + distance);
    previous = pose;
  }
  return {
    cumulative,
    length: cumulative.at(-1)!,
    linearDistance: Math.max(linearLeft, linearRight),
    angularDistanceDeg: Math.max(angularLeftDeg, angularRightDeg),
  };
}

/** Integral of a smooth velocity ramp, followed by cruise and deceleration. */
function distanceAt(time: number, ramp = RAMP, trapezoidal = false) {
  if (time <= 0) return 0;
  if (time >= 1) return 1;
  const r = Math.max(0.05, Math.min(0.5, ramp));
  if (trapezoidal) {
    if (time < r) return (time * time) / (2 * r * (1 - r));
    if (time > 1 - r) return 1 - ((1 - time) * (1 - time)) / (2 * r * (1 - r));
    return (time - r / 2) / (1 - r);
  }
  const integral = (u: number) => u ** 6 - 3 * u ** 5 + 2.5 * u ** 4;
  if (time < r) return (r * integral(time / r)) / (1 - r);
  if (time > 1 - r) return 1 - (r * integral((1 - time) / r)) / (1 - r);
  return (time - r / 2) / (1 - r);
}

function arcProgressAtDistance(arc: Arc, targetDistance: number): number {
  if (targetDistance <= 0 || arc.length < 1e-12) return 0;
  if (targetDistance >= arc.length) return 1;
  let lo = 0,
    hi = arc.cumulative.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (arc.cumulative[mid] <= targetDistance) lo = mid;
    else hi = mid;
  }
  const span = arc.cumulative[hi] - arc.cumulative[lo];
  return (
    (lo + (span > 0 ? (targetDistance - arc.cumulative[lo]) / span : 0)) /
    ARC_DIVISIONS
  );
}

function sourceProgress(
  arc: Arc,
  time: number,
  ramp = RAMP,
  trapezoidal = false,
) {
  if (time <= 0) return 0;
  if (time >= 1) return 1;
  if (arc.length < 1e-12) return time;
  return arcProgressAtDistance(
    arc,
    distanceAt(time, ramp, trapezoidal) * arc.length,
  );
}

export interface RetimeOptions {
  weights?: readonly number[];
  lower?: readonly number[];
  ramps?: readonly number[];
  competitionPhysics?: boolean;
  preEased?: boolean;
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

  const preEased = options?.preEased ?? false;
  const arcs = preEased
    ? []
    : program.segments.map((seg) =>
        measureArc(seg, options?.competitionPhysics ?? false),
      );
  const ramps = program.segments.map((_, i) => options?.ramps?.[i] ?? RAMP);
  const weights = options?.weights
    ? options.weights.map((w) => Math.max(w, 1e-5))
    : arcs.map((arc) => Math.max(arc.length, 1e-5));
  let lo = 0,
    hi = program.duration / Math.min(...weights);
  for (let pass = 0; pass < 80; pass++) {
    const scale = (lo + hi) / 2;
    const sum = weights.reduce(
      (total, weight, i) => total + Math.max(lower[i], scale * weight),
      0,
    );
    if (sum > program.duration) hi = scale;
    else lo = scale;
  }
  let time = 0;
  const segments = program.segments.map((source, i): FingerSegment => {
    const span =
      i === program.segments.length - 1
        ? program.duration - time
        : Math.max(lower[i], lo * weights[i]);
    const segment = {
      ...source,
      start: time,
      duration: span,
      sample: (progress: number) =>
        preEased
          ? source.sample(Math.max(0, Math.min(1, progress)))
          : source.sample(sourceProgress(arcs[i], progress, ramps[i])),
    };
    time += span;
    return segment;
  });
  const starts = new Map<number, number>();
  for (const segment of segments)
    if (!starts.has(segment.index)) starts.set(segment.index, segment.start);
  const steps = program.steps.map((step, i) => {
    const start = starts.get(i),
      end = starts.get(i + 1) ?? program.duration;
    if (start === undefined || end < start)
      throw new Error("动作片段与步骤顺序不一致，无法重排时间。");
    return { ...step, start, duration: end - start };
  });
  const sourceDuration =
    program.segments.at(-1)!.start + program.segments.at(-1)!.duration;
  return {
    ...program,
    steps,
    segments,
    sample: (at: number) => {
      if (at >= program.duration)
        return program.sample(Math.max(program.duration, sourceDuration));
      const current = Math.max(0, at);
      let lo = 0,
        hi = segments.length - 1;
      while (lo < hi) {
        const mid = (lo + hi + 1) >> 1;
        if (segments[mid].start <= current) lo = mid;
        else hi = mid - 1;
      }
      const segment = segments[lo],
        original = program.segments[lo];
      const rawProgress = Math.max(
        0,
        Math.min(1, (current - segment.start) / segment.duration),
      );
      const progress = preEased
        ? rawProgress
        : sourceProgress(arcs[lo], rawProgress, ramps[lo]);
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

interface SubSegmentItem {
  segment: FingerSegment;
  arc: Arc;
}

interface SameHandRun {
  items: SubSegmentItem[];
  totalArcLength: number;
  linearDistance: number;
  angularDistanceDeg: number;
  ramp: number;
  physicsDuration: number;
}

function isLargeMotionSegment(
  segment: FingerSegment,
  linearDistance: number,
  angularDistanceDeg: number,
  program: FingerProgram,
): boolean {
  if (segment.stage === "TRANSFER" || segment.stage === "REGRIP") return true;
  const move = program.steps[segment.index]?.move;
  if (
    segment.stage === "TURN" &&
    (!segment.finger ||
      move?.kind === "rotation" ||
      ["R", "L"].includes(move?.face ?? ""))
  ) {
    return true;
  }
  return linearDistance > 0.03 || angularDistanceDeg > 15;
}

function computePhysicsMinDuration(
  effortLength: number,
  linearDistance: number,
  angularDistanceDeg: number,
  ramp: number,
): number {
  if (linearDistance <= 1e-5 && angularDistanceDeg <= 1e-3) {
    return 0;
  }
  const r = Math.max(0.05, Math.min(0.5, ramp));
  const peakVelFactor = 1 / (1 - r);
  const peakAccelFactor = 1 / (r * (1 - r));

  const handEffortLength = Math.max(
    linearDistance,
    (angularDistanceDeg / COMP_MAX_ANGULAR_SPEED_DEG) * COMP_MAX_LINEAR_SPEED,
    effortLength,
  );
  const handEffortAngularDeg =
    (handEffortLength / COMP_MAX_LINEAR_SPEED) * COMP_MAX_ANGULAR_SPEED_DEG;
  const minVelTime = Math.max(
    (peakVelFactor * handEffortLength) / COMP_MAX_LINEAR_SPEED,
    (peakVelFactor * linearDistance) / COMP_MAX_LINEAR_SPEED,
    (peakVelFactor * angularDistanceDeg) / COMP_MAX_ANGULAR_SPEED_DEG,
  );
  const minAccelTime = Math.max(
    Math.sqrt((peakAccelFactor * handEffortLength) / COMP_MAX_LINEAR_ACCEL),
    Math.sqrt(
      (peakAccelFactor * handEffortAngularDeg) / COMP_MAX_ANGULAR_ACCEL_DEG,
    ),
  );
  return Math.max(minVelTime, minAccelTime) * 1.02;
}

function resolveRunSubSegment(
  run: SameHandRun,
  runProgress: number,
): { segment: FingerSegment; localProgress: number } {
  const clamped = Math.max(0, Math.min(1, runProgress));
  if (run.items.length === 1) {
    const item = run.items[0];
    return {
      segment: item.segment,
      localProgress: sourceProgress(item.arc, clamped, run.ramp, true),
    };
  }
  const targetArc = distanceAt(clamped, run.ramp, true) * run.totalArcLength;
  let acc = 0;
  for (let i = 0; i < run.items.length; i++) {
    const item = run.items[i];
    const nextAcc = acc + item.arc.length;
    if (targetArc <= nextAcc || i === run.items.length - 1) {
      const localTarget = Math.max(0, Math.min(item.arc.length, targetArc - acc));
      return {
        segment: item.segment,
        localProgress: arcProgressAtDistance(item.arc, localTarget),
      };
    }
    acc = nextAcc;
  }
  return { segment: run.items.at(-1)!.segment, localProgress: 1 };
}

function resolveSubSegment(
  runs: readonly SameHandRun[],
  progress: number,
): { segment: FingerSegment; localProgress: number } {
  const clamped = Math.max(0, Math.min(1, progress));
  if (runs.length === 1) {
    return resolveRunSubSegment(runs[0], clamped);
  }
  const weights = runs.map((r) => Math.max(r.physicsDuration, 1e-4));
  const total = weights.reduce((a, b) => a + b, 0);
  const target = clamped * total;
  let acc = 0;
  for (let i = 0; i < runs.length; i++) {
    const nextAcc = acc + weights[i];
    if (target <= nextAcc || i === runs.length - 1) {
      const runProgress =
        weights[i] > 0
          ? Math.max(0, Math.min(1, (target - acc) / weights[i]))
          : 0;
      return resolveRunSubSegment(runs[i], runProgress);
    }
    acc = nextAcc;
  }
  return resolveRunSubSegment(runs.at(-1)!, 1);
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

function buildSameHandRuns(
  segments: readonly FingerSegment[],
  program: FingerProgram,
): SameHandRun[] {
  const rawRuns: SubSegmentItem[][] = [];
  for (const seg of segments) {
    const arc = measureArc(seg, true);
    const prevRun = rawRuns.at(-1);
    if (
      prevRun &&
      seg.stage !== "TURN" &&
      seg.stage !== "HOLD" &&
      prevRun[0].segment.active === seg.active
    ) {
      prevRun.push({ segment: seg, arc });
    } else {
      rawRuns.push([{ segment: seg, arc }]);
    }
  }
  return rawRuns.map((items) => {
    const totalArcLength = items.reduce((sum, it) => sum + it.arc.length, 0);
    const linearDistance = items.reduce(
      (sum, it) => sum + it.arc.linearDistance,
      0,
    );
    const angularDistanceDeg = items.reduce(
      (sum, it) => sum + it.arc.angularDistanceDeg,
      0,
    );
    const ramp = isLargeMotionSegment(
      items[0].segment,
      linearDistance,
      angularDistanceDeg,
      program,
    )
      ? COMP_LARGE_MOTION_RAMP
      : COMP_SMALL_MOTION_RAMP;
    const physicsDuration = computePhysicsMinDuration(
      totalArcLength,
      linearDistance,
      angularDistanceDeg,
      ramp,
    );
    return {
      items,
      totalArcLength,
      linearDistance,
      angularDistanceDeg,
      ramp,
      physicsDuration,
    };
  });
}

function prepareCompetitionProgram(program: FingerProgram): {
  cleaned: FingerProgram;
  physicsFloors: number[];
} {
  const joined = retainJoinedGrip(
    program.steps.map((s) => s.move),
    program.segments,
  );
  const rawGroups: FingerSegment[][] = [];
  for (let stepIndex = 0; stepIndex < program.steps.length; stepIndex++) {
    const stepSegments = joined.segments.filter((s) => s.index === stepIndex);
    const activeSegments = stepSegments.filter(
      (s) => s.stage === "TURN" || segmentChangesPose(s),
    );
    const kept =
      activeSegments.length > 0 ? activeSegments : [stepSegments[0]];
    for (const seg of kept) {
      const prevGroup = rawGroups.at(-1);
      if (
        prevGroup &&
        prevGroup[0].index === stepIndex &&
        seg.stage !== "TURN" &&
        seg.stage !== "HOLD" &&
        prevGroup[0].stage === seg.stage
      ) {
        prevGroup.push(seg);
      } else {
        rawGroups.push([seg]);
      }
    }
  }

  const allGroupRuns: SameHandRun[][] = rawGroups.map((group) =>
    buildSameHandRuns(group, program),
  );

  let totalDuration = 0;
  const physicsFloors: number[] = [];
  const cleanedSegments: FingerSegment[] = rawGroups.map((group, idx) => {
    const first = group[0];
    const runs = allGroupRuns[idx];
    const groupPhysicsFloor = runs.reduce(
      (sum, run) => sum + Math.max(run.physicsDuration, 1e-4),
      0,
    );
    physicsFloors.push(groupPhysicsFloor);
    const groupDuration = group.reduce(
      (sum, s) => sum + Math.max(s.duration, 1e-6),
      0,
    );
    const seg: FingerSegment = {
      ...first,
      start: totalDuration,
      duration: groupDuration,
      sample: (p: number) => {
        const { segment, localProgress } = resolveSubSegment(runs, p);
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
    physicsFloors,
    cleaned: {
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
        const runs = allGroupRuns[lo];
        const p =
          seg.duration > 0
            ? Math.max(0, Math.min(1, (current - seg.start) / seg.duration))
            : 0;
        const { segment: original, localProgress } = resolveSubSegment(runs, p);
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
 * - Enforces physics-based minimum durations per segment from hand translation
 *   distance and wrist rotation angle using COMP_MAX_LINEAR_SPEED,
 *   COMP_MAX_LINEAR_ACCEL, COMP_MAX_ANGULAR_SPEED_DEG, and
 *   COMP_MAX_ANGULAR_ACCEL_DEG, combined with TURN_FLOOR (2.05/60s) and
 *   VISIBLE_FLOOR (3/60s).
 * - Uses full S-curve easing (COMP_LARGE_MOTION_RAMP) on large-motion segments
 *   (TRANSFER, REGRIP, wrist turns).
 */
export function compileCompetitionProgram(
  program: FingerProgram,
  options: CompetitionProgramOptions = {},
): FingerProgram {
  if (!program.segments.length || !program.steps.length) return program;
  const { cleaned, physicsFloors } = prepareCompetitionProgram(program);
  const isPersonal = options.personal ?? cleaned.steps.length >= 20;
  const baseQuarterTurn = TURN_FLOOR;

  const turnCounts = new Map<number, number>();
  for (const seg of cleaned.segments) {
    if (seg.stage === "TURN") {
      turnCounts.set(seg.index, (turnCounts.get(seg.index) ?? 0) + 1);
    }
  }

  const lower = cleaned.segments.map((seg, i) => {
    if (seg.stage === "HOLD") return OTHER_FLOOR;
    const baseFloor = seg.stage === "TURN" ? TURN_FLOOR : VISIBLE_FLOOR;
    return Math.max(baseFloor, physicsFloors[i]);
  });

  const weights = cleaned.segments.map((seg, i) => {
    if (seg.stage === "TURN") {
      const move = cleaned.steps[seg.index]?.move;
      const multiple = move?.turns === 2 ? 1.6 : 1.0;
      const stepTurns = Math.max(1, turnCounts.get(seg.index) ?? 1);
      return Math.max(lower[i], (baseQuarterTurn * multiple) / stepTurns);
    }
    if (seg.stage === "HOLD") {
      return OTHER_FLOOR;
    }
    return lower[i];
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
    { weights, lower, preEased: true },
  );
}
