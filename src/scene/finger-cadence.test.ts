import { describe, expect, it } from "vitest";
import { Mesh, MeshStandardMaterial, Quaternion, Vector3 } from "three";
import { applyAlgorithm, DEFAULT_PALETTE, parseAlgorithm, snapshots, SOLVED } from "../core/cube";
import { solveCFOP } from "../core/cfop";
import { CubeModel } from "./cube-model";
import { compileFingerSolve } from "./finger-solve-program";
import { compileCompetitionProgram, retimeFingerProgram } from "./finger-cadence";
import { hasMeasuredSupport, measureContact } from "./finger-contact";
import { createGripLibraryC114 } from "../wuji-samples/grip-library-c114";
import { compileGripSolveC114 } from "../wuji-samples/grip-solve-c114";

const algorithm = "R U2' R' F B' D2 x U x' M Rw U Rw'";

describe("finger cadence", () => {
  it("keeps 54 visible stickers continuous when retimed moves commit, including x and expanded M/wide turns", () => {
    const original = compileFingerSolve(parseAlgorithm(algorithm), 3.2);
    const before = original.steps.map(({ start, duration }) => ({ start, duration }));
    const program = retimeFingerProgram(original);
    expect(program.duration).toBe(3.2);
    expect(program.cost).toBe(original.cost);
    expect(original.steps.map(({ start, duration }) => ({ start, duration }))).toEqual(before);
    expect(program.steps.map((step) => step.move)).toEqual(original.steps.map((step) => step.move));
    const states = snapshots(SOLVED, program.steps.map((step) => step.move)), cube = new CubeModel();
    const visual = (time: number) => {
      const frame = program.sample(time);
      cube.update(states[frame.index], DEFAULT_PALETTE, frame.orientation, program.steps[frame.index]?.move, frame.angle);
      cube.root.updateMatrixWorld(true);
      const stickers: string[] = [];
      cube.root.traverse((node) => {
        if (node instanceof Mesh && node.name.startsWith("sticker-"))
          stickers.push(node.getWorldPosition(new Vector3()).toArray().map((x) => Math.round(x * 1e5)).join(",")
            + ":" + (node.material as MeshStandardMaterial).color.getHexString());
      });
      return stickers.sort();
    };
    for (let i = 0; i < program.steps.length; i++) {
      const end = program.steps[i + 1]?.start ?? program.duration;
      expect(program.sample(end - 1e-9).index).toBe(i);
      expect(program.sample(end).index).toBe(i + 1);
      expect(visual(end), `${i} ${program.steps[i].move.notation}`).toEqual(visual(end - 1e-9));
    }
    expect(program.sample(program.duration)).toEqual(original.sample(original.duration));
    cube.dispose();
  });

  it("retains measured support and source metadata throughout contacts and reverse scrubbing", () => {
    const source = compileFingerSolve(parseAlgorithm(algorithm));
    const program = retimeFingerProgram(source);
    for (const segment of program.segments) {
      const mid = program.sample(segment.start + segment.duration / 2);
      expect(mid.index).toBe(segment.index);
      expect(mid.phase).toBe(segment.phase);
      expect(mid.stage).toBe(segment.stage);
      expect(mid.active).toBe(segment.active);
      if (segment.finger !== undefined) expect(mid.activeFinger).toBe(segment.finger);
      for (let i = 0; i < 8; i++) {
        const frame = program.sample(segment.start + segment.duration * i / 8);
        const move = frame.stage === "TURN" ? program.steps[frame.index]?.move : undefined;
        expect(hasMeasuredSupport(frame, frame.contacts!, move, frame.angle, frame.orientation), segment.phase).toBe(true);
        for (const contact of frame.contacts!)
          expect(measureContact(frame[contact.side], contact, move, frame.angle, frame.orientation).valid,
            `${segment.phase}: ${contact.side}/${contact.finger}`).toBe(true);
      }
    }
    const times = Array.from({ length: 151 }, (_, i) => program.duration * i / 150);
    const forward = times.map((time) => program.sample(time));
    for (let i = times.length - 1; i >= 0; i--) expect(program.sample(times[i])).toEqual(forward[i]);
    // Orientation belongs to the source frame, even when a future compiler
    // supplies a non-identity object pose; the adapter must not invent one.
    const orientation = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), 0.2);
    const oriented = retimeFingerProgram({ ...source, sample: (time) => ({ ...source.sample(time), orientation }) });
    expect(oriented.sample(0.4).orientation).toBe(orientation);
  }, 30000);

  it("gives every TURN at least two visible 60 Hz samples across frame phases and refuses an impossible budget", () => {
    const source = compileFingerSolve(parseAlgorithm("R U2 R' U' L' U2' L U F2 B2 D2"));
    const program = retimeFingerProgram(source);
    for (const phase of [0, 0.25, 0.5, 0.75]) {
      for (const segment of program.segments.filter((segment) => segment.stage === "TURN")) {
        const visible: number[] = [];
        for (let i = 0; (i + phase) / 60 < program.duration; i++) {
          const time = (i + phase) / 60;
          if (time <= segment.start || time >= segment.start + segment.duration) continue;
          const frame = program.sample(time);
          if (frame.stage === "TURN" && frame.progress > 1e-8 && frame.progress < 1 - 1e-8) visible.push(time);
        }
        expect(visible.length, `${phase}: ${segment.phase}`).toBeGreaterThanOrEqual(2);
      }
    }
    const impossible = compileFingerSolve(parseAlgorithm("R U R' U'"), 0.02);
    expect(() => retimeFingerProgram(impossible)).toThrow("最低显示时间");
    const empty = compileFingerSolve([]);
    expect(retimeFingerProgram(empty)).toBe(empty);
  });

  it("compiles competition mode for library demos and personal solves with >= 2.05/60s per turn, >= 3/60s per visible approach/release/regrip, and 3-point support without clipping", () => {
    for (const id of ["gan-f2l-01", "gan-oll-27", "gan-pll-08"]) {
      const teaching = createGripLibraryC114(id);
      const competition = compileCompetitionProgram(teaching, { personal: false });
      expect(competition.steps.map((s) => s.move)).toEqual(teaching.steps.map((s) => s.move));
      expect(competition.duration).toBeLessThan(teaching.duration * 0.25);
      for (const seg of competition.segments) {
        if (seg.stage === "TURN") {
          expect(seg.duration).toBeGreaterThanOrEqual(2.05 / 60 - 1e-9);
        } else if (seg.stage !== "HOLD") {
          expect(seg.duration).toBeGreaterThanOrEqual(3 / 60 - 1e-9);
        }
        const mid = competition.sample(seg.start + seg.duration / 2);
        const stepMove = competition.steps[mid.index]?.move;
        const move =
          ["TURN", "CONTACT"].includes(mid.stage) ||
          (stepMove?.kind === "rotation" && mid.contacts?.some((c) => c.role === "drive"))
            ? stepMove
            : undefined;
        expect(hasMeasuredSupport(mid, mid.contacts!, move, mid.angle, mid.orientation)).toBe(true);
        for (const c of mid.contacts!) {
          expect(measureContact(mid[c.side], c, move, mid.angle, mid.orientation).valid).toBe(true);
        }
      }
    }

    const scramble = "R U R' U' F' U2 L D2 B2 R' U F2 D' L2 U'";
    const solved = solveCFOP(applyAlgorithm(SOLVED, scramble));
    const moves = parseAlgorithm(solved.solution);
    expect(moves.length).toBeGreaterThanOrEqual(50);
    expect(moves.length).toBeLessThanOrEqual(60);

    const personalTeaching = compileGripSolveC114(moves);
    const personalComp = compileCompetitionProgram(personalTeaching, { personal: true });
    expect(personalComp.steps.map((s) => s.move)).toEqual(personalTeaching.steps.map((s) => s.move));
    expect(personalComp.duration).toBeGreaterThanOrEqual(5);
    expect(personalComp.duration).toBeLessThan(personalTeaching.duration * 0.3);

    for (const seg of personalComp.segments) {
      if (seg.stage === "TURN") {
        expect(seg.duration).toBeGreaterThanOrEqual(2.05 / 60 - 1e-9);
      } else if (seg.stage !== "HOLD") {
        expect(seg.duration).toBeGreaterThanOrEqual(3 / 60 - 1e-9);
      }
      for (const frac of [0.15, 0.5, 0.85]) {
        const frame = personalComp.sample(seg.start + seg.duration * frac);
        const stepMove = personalComp.steps[frame.index]?.move;
        const move =
          ["TURN", "CONTACT"].includes(frame.stage) ||
          (stepMove?.kind === "rotation" && frame.contacts?.some((c) => c.role === "drive"))
            ? stepMove
            : undefined;
        expect(hasMeasuredSupport(frame, frame.contacts!, move, frame.angle, frame.orientation)).toBe(true);
        for (const c of frame.contacts!) {
          expect(measureContact(frame[c.side], c, move, frame.angle, frame.orientation).valid).toBe(true);
        }
      }
    }
  }, 30000);

  it("weights 21-move competition solve by quarter turns, keeps quarter-turn per-move times within 1.5x, and gives every pose-changing non-HOLD segment at least 3/60s", () => {
    const moves21 = parseAlgorithm(
      "F U B2 U R' L D' B L' D F2 L2 U R2 L2 D2 R2 D B2 D' B2",
    );
    expect(moves21).toHaveLength(21);
    const teaching21 = compileGripSolveC114(moves21);
    const comp21 = compileCompetitionProgram(teaching21, { personal: true });

    expect(comp21.steps.map((s) => s.move)).toEqual(teaching21.steps.map((s) => s.move));
    expect(comp21.duration).toBeGreaterThanOrEqual(5);
    expect(comp21.duration).toBeLessThanOrEqual(6);

    const poseChanges = (seg: (typeof comp21.segments)[number]) => {
      const a = seg.sample(0);
      const b = seg.sample(1);
      const handDelta = (h1: typeof a.left, h2: typeof b.left) =>
        h1.position.distanceTo(h2.position) +
        h1.quaternion.angleTo(h2.quaternion) +
        Object.keys(h1.joints ?? {}).reduce(
          (sum, k) => sum + Math.abs((h1.joints?.[k] ?? 0) - (h2.joints?.[k] ?? 0)),
          0,
        );
      return (
        handDelta(a.left, b.left) > 1e-6 ||
        handDelta(a.right, b.right) > 1e-6 ||
        Math.abs(a.angle - b.angle) > 1e-6
      );
    };

    for (const seg of comp21.segments) {
      if (seg.stage === "TURN") {
        expect(seg.duration).toBeGreaterThanOrEqual(2.05 / 60 - 1e-9);
      }
      if (seg.stage !== "HOLD" && poseChanges(seg)) {
        expect(
          seg.duration,
          `step ${seg.index} (${comp21.steps[seg.index].move.notation}) ${seg.stage}`,
        ).toBeGreaterThanOrEqual(3 / 60 - 1e-9);
      }
    }

    const quarterTurnStepTimes: number[] = [];
    const quarterTurnDurations: number[] = [];
    const halfTurnDurations: number[] = [];

    comp21.steps.forEach((step, index) => {
      const segs = comp21.segments.filter((s) => s.index === index);
      const turnDur = segs
        .filter((s) => s.stage === "TURN")
        .reduce((sum, s) => sum + s.duration, 0);
      const moveTime = segs
        .filter((s) => s.stage !== "HOLD")
        .reduce((sum, s) => sum + s.duration, 0);

      if (step.move.turns === 2) {
        halfTurnDurations.push(turnDur);
      } else {
        quarterTurnStepTimes.push(moveTime);
        quarterTurnDurations.push(turnDur);
      }
    });

    const minQuarterMoveTime = Math.min(...quarterTurnStepTimes);
    const maxQuarterMoveTime = Math.max(...quarterTurnStepTimes);
    expect(maxQuarterMoveTime / minQuarterMoveTime).toBeLessThanOrEqual(1.5);

    const minQuarterTurn = Math.min(...quarterTurnDurations);
    const maxQuarterTurn = Math.max(...quarterTurnDurations);
    expect(maxQuarterTurn / minQuarterTurn).toBeLessThanOrEqual(1.05);

    const avgQuarterTurn =
      quarterTurnDurations.reduce((a, b) => a + b, 0) / quarterTurnDurations.length;
    for (const halfTurn of halfTurnDurations) {
      expect(halfTurn / avgQuarterTurn).toBeCloseTo(1.6, 1);
    }
  });
});
