import { describe, expect, it } from "vitest";
import { getHeroSolve54RestoreSource } from "./hero-solve54-data";
import { getShowcaseRestoreSource } from "./showcase-presets";
import { compileCompetitionProgram } from "../scene/finger-cadence";
import { buildExplainableSubstages } from "../core/cfop-case-matcher";
import fingerRig from "../scene/finger-rig.json";

describe("hero-solve54 pre-baked data", () => {
  it("matches live compileCompetitionProgram(getShowcaseRestoreSource()) within tight geometric tolerances", () => {
    const live = getShowcaseRestoreSource();
    const liveComp = compileCompetitionProgram(live.program, { personal: true });
    const liveSubstages = buildExplainableSubstages(
      live.states,
      live.steps.map((s) => s.move),
      live.session.phases,
      live.palette,
    );

    const baked = getHeroSolve54RestoreSource();
    const comp = baked.competitionProgram;

    expect(baked.session.facelets).toBe(live.session.facelets);
    expect(baked.session.solution).toBe(live.session.solution);
    expect(baked.initialState).toBe(live.initialState);
    expect(baked.palette).toEqual(live.palette);
    expect(baked.states).toEqual(live.states);
    expect(baked.groups).toEqual(live.groups);
    expect(baked.substages).toEqual(liveSubstages);
    expect(baked.steps.length).toBe(live.steps.length);
    expect(comp.steps.length).toBe(liveComp.steps.length);
    expect(comp.segments.length).toBeGreaterThanOrEqual(liveComp.segments.length);
    expect(Math.abs(comp.duration - liveComp.duration)).toBeLessThan(1e-4);

    let maxPosErr = 0;
    let maxRotErr = 0;
    let maxJointErr = 0;
    let maxAngErr = 0;

    for (let i = 0; i <= 250; i++) {
      const t = (i / 250) * liveComp.duration;
      const expected = liveComp.sample(t);
      const actual = comp.sample(t);

      expect(actual.index).toBe(expected.index);
      expect(actual.stage).toBe(expected.stage);
      expect(actual.active).toBe(expected.active);
      expect(actual.complete).toBe(expected.complete);
      expect(actual.contacts?.length ?? 0).toBe(expected.contacts?.length ?? 0);

      maxPosErr = Math.max(
        maxPosErr,
        expected.left.position.distanceTo(actual.left.position),
        expected.right.position.distanceTo(actual.right.position),
      );
      maxRotErr = Math.max(
        maxRotErr,
        expected.left.quaternion.angleTo(actual.left.quaternion),
        expected.right.quaternion.angleTo(actual.right.quaternion),
      );
      const expLeftJoints = expected.left.joints ?? {};
      const actLeftJoints = actual.left.joints ?? {};
      for (const k of Object.keys(expLeftJoints)) {
        maxJointErr = Math.max(
          maxJointErr,
          Math.abs(expLeftJoints[k] - actLeftJoints[k]),
        );
      }
      const expRightJoints = expected.right.joints ?? {};
      const actRightJoints = actual.right.joints ?? {};
      for (const k of Object.keys(expRightJoints)) {
        maxJointErr = Math.max(
          maxJointErr,
          Math.abs(expRightJoints[k] - actRightJoints[k]),
        );
      }
      maxAngErr = Math.max(maxAngErr, Math.abs(expected.angle - actual.angle));
    }

    expect(maxPosErr).toBeLessThan(0.005);
    expect(maxRotErr).toBeLessThan(0.015);
    expect(maxJointErr).toBeLessThan(0.006);
    expect(maxAngErr).toBeLessThan(0.004);
  });

  it("keeps every sampled joint value within finger-rig URDF limits across the full duration and all segments", () => {
    const limits = new Map<string, { lower: number; upper: number }>();
    for (const side of [fingerRig.sides.left, fingerRig.sides.right]) {
      for (const joint of side.joints) {
        if (joint.type !== "fixed") {
          limits.set(joint.name, { lower: joint.lower, upper: joint.upper });
        }
      }
    }

    const baked = getHeroSolve54RestoreSource();
    const comp = baked.competitionProgram;
    const sampleTimes = new Set<number>([0, comp.duration]);
    const steps60Hz = Math.ceil(comp.duration * 120);
    for (let i = 0; i <= steps60Hz; i++) {
      sampleTimes.add((i / steps60Hz) * comp.duration);
    }
    let cursor = 0;
    for (const seg of comp.segments) {
      sampleTimes.add(cursor);
      sampleTimes.add(cursor + seg.duration * 0.5);
      sampleTimes.add(cursor + Math.max(0, seg.duration - 1e-6));
      cursor += seg.duration;
    }

    const violations: string[] = [];
    for (const t of sampleTimes) {
      const frame = comp.sample(t);
      for (const pose of [frame.left, frame.right]) {
        for (const [name, value] of Object.entries(pose.joints ?? {})) {
          const lim = limits.get(name);
          expect(lim, `missing rig limit for ${name}`).toBeDefined();
          if (
            !Number.isFinite(value) ||
            value < lim!.lower - 1e-9 ||
            value > lim!.upper + 1e-9
          ) {
            violations.push(
              `t=${t.toFixed(4)} ${name}=${value} outside [${lim!.lower}, ${lim!.upper}]`,
            );
          }
        }
      }
    }

    expect(violations).toEqual([]);
  });
});
