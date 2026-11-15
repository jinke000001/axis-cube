import { Quaternion, Vector3 } from "three";
import { parseMove } from "../core/cube";
import type { ExplainableSubstage } from "../core/cfop-case-matcher";
import type { FingerContact } from "../scene/finger-contact";
import type { FingerProgram, FingerSegment } from "../scene/finger-program";
import type { FingerIndex } from "../scene/finger-rig";
import type { HandPose, MotionFrame, Side } from "../scene/motion";
import type { PlaybackStep } from "../scene/playback";
import type { RestoreSource } from "../wuji-solve-v1/input";
import bakedRaw from "./hero-solve54.baked.json";

export interface HeroStageRestoreSource extends RestoreSource {
  competitionProgram: FingerProgram;
  substages: ExplainableSubstage[];
}

interface PackedContact {
  s: Side;
  f: FingerIndex;
  r: "support" | "drive";
  p: [number, number, number];
  n: [number, number, number];
  o: [number, number, number];
}

interface BakedSegment {
  i: number;
  d: number;
  s: string;
  p: string;
  a: Side | null;
  f?: FingerIndex;
  t?: number[];
  c: number | number[];
  ang: number | number[];
  l: number | number[];
  r: number | number[];
}

interface BakedPayload {
  v: number;
  scale: number;
  duration: number;
  cost: number;
  statistics: FingerProgram["statistics"];
  leftJointKeys: string[];
  rightJointKeys: string[];
  poseI16B64: string;
  contactPool: PackedContact[][];
  endState: { l: number; r: number; c: number; ang: number };
  key: string;
  states: string[];
  groups: RestoreSource["groups"];
  palette: RestoreSource["palette"];
  solution: string;
  createdAt: string;
  moves: string[];
  stepGroups: number[];
  stepMeta: {
    t: number;
    start: number;
    trg?: string;
    f?: number;
    g?: string;
    ins?: string;
  }[];
  substages: ExplainableSubstage[];
  phases: RestoreSource["session"]["phases"];
  segments: BakedSegment[];
}

let cachedSource: HeroStageRestoreSource | null = null;

function decodePoseArray(b64: string, scale: number): Float32Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  const view = new DataView(bytes.buffer);
  const count = bytes.byteLength >> 1;
  const out = new Float32Array(count);
  const inv = 1 / scale;
  for (let i = 0; i < count; i++) {
    out[i] = view.getInt16(i * 2, true) * inv;
  }
  return out;
}

export function getHeroSolve54RestoreSource(): HeroStageRestoreSource {
  if (cachedSource) return cachedSource;
  const raw = bakedRaw as unknown as BakedPayload;
  const poses = decodePoseArray(raw.poseI16B64, raw.scale);

  const decodedContacts: FingerContact[][] = raw.contactPool.map((list) =>
    list.map((c) => ({
      side: c.s,
      finger: c.f,
      role: c.r,
      point: new Vector3(c.p[0], c.p[1], c.p[2]),
      normal: new Vector3(c.n[0], c.n[1], c.n[2]),
      padOffset: new Vector3(c.o[0], c.o[1], c.o[2]),
    })),
  );

  const readPose = (id: number, keys: readonly string[]): HandPose => {
    const o = id * 27;
    const joints: Record<string, number> = {};
    for (let i = 0; i < 20; i++) {
      joints[keys[i]] = poses[o + 7 + i];
    }
    return {
      position: new Vector3(poses[o], poses[o + 1], poses[o + 2]),
      quaternion: new Quaternion(poses[o + 3], poses[o + 4], poses[o + 5], poses[o + 6]).normalize(),
      closed: 0,
      joints,
    };
  };

  const interpHand = (
    field: number | number[],
    keys: readonly string[],
    i0: number,
    i1: number,
    u: number,
  ): HandPose => {
    if (typeof field === "number") return readPose(field, keys);
    const o0 = field[i0] * 27;
    const o1 = field[i1] * 27;
    const joints: Record<string, number> = {};
    for (let k = 0; k < 20; k++) {
      const a = poses[o0 + 7 + k];
      joints[keys[k]] = a + (poses[o1 + 7 + k] - a) * u;
    }
    const q0 = new Quaternion(poses[o0 + 3], poses[o0 + 4], poses[o0 + 5], poses[o0 + 6]).normalize();
    const q1 = new Quaternion(poses[o1 + 3], poses[o1 + 4], poses[o1 + 5], poses[o1 + 6]).normalize();
    return {
      position: new Vector3(
        poses[o0] + (poses[o1] - poses[o0]) * u,
        poses[o0 + 1] + (poses[o1 + 1] - poses[o0 + 1]) * u,
        poses[o0 + 2] + (poses[o1 + 2] - poses[o0 + 2]) * u,
      ),
      quaternion: q0.slerp(q1, u),
      closed: 0,
      joints,
    };
  };

  const moves = raw.moves.map((m) => parseMove(m));
  const formulaSteps = moves.map((move, index) => ({
    index,
    move,
    printedIndex: index,
    group: raw.stepGroups[index] ?? 0,
  }));

  const stepActiveSide = new Map<number, Side>();
  for (const bs of raw.segments) {
    if (bs.s === "TURN" && bs.a) stepActiveSide.set(bs.i, bs.a);
  }

  const playbackSteps: PlaybackStep[] = raw.stepMeta.map((meta, idx) => ({
    move: moves[idx],
    start: meta.start,
    duration: meta.t,
    active: stepActiveSide.get(idx) ?? "right",
    ...(meta.trg !== undefined ? { target: meta.trg } : {}),
    ...(meta.f !== undefined ? { finger: meta.f as FingerIndex } : {}),
    ...(meta.g !== undefined ? { grip: meta.g } : {}),
    ...(meta.ins !== undefined ? { instruction: meta.ins } : {}),
  } as PlaybackStep));

  let cursor = 0;
  const segments: FingerSegment[] = raw.segments.map((bs, idx) => {
    const start = cursor;
    cursor += bs.d;
    const sampleSeg = (p: number) => {
      const cl = Math.max(0, Math.min(1, p));
      const len = Array.isArray(bs.l)
        ? bs.l.length
        : Array.isArray(bs.r)
          ? bs.r.length
          : Array.isArray(bs.ang)
            ? bs.ang.length
            : Array.isArray(bs.c)
              ? bs.c.length
              : 1;
      let i0 = 0;
      let i1 = 0;
      let u = 0;
      if (len > 1) {
        if (!bs.t) {
          const f = cl * (len - 1);
          i0 = Math.min(len - 1, Math.floor(f));
          i1 = Math.min(len - 1, i0 + 1);
          u = f - i0;
        } else {
          const ts = bs.t;
          while (i0 < ts.length - 2 && ts[i0 + 1] < cl) i0++;
          i1 = Math.min(ts.length - 1, i0 + 1);
          u = ts[i1] > ts[i0] ? (cl - ts[i0]) / (ts[i1] - ts[i0]) : 0;
        }
      }
      const contactIdx = typeof bs.c === "number" ? bs.c : bs.c[i0];
      const ang =
        typeof bs.ang === "number" ? bs.ang : bs.ang[i0] + (bs.ang[i1] - bs.ang[i0]) * u;
      return {
        left: interpHand(bs.l, raw.leftJointKeys, i0, i1, u),
        right: interpHand(bs.r, raw.rightJointKeys, i0, i1, u),
        contacts: decodedContacts[contactIdx] ?? [],
        angle: ang,
      };
    };
    return {
      index: bs.i,
      start: idx === 0 ? 0 : start,
      duration: bs.d,
      stage: bs.s,
      phase: bs.p,
      active: bs.a,
      ...(bs.f !== undefined ? { finger: bs.f } : {}),
      sample: sampleSeg,
    };
  });

  const sampleProgram = (at: number): MotionFrame => {
    const complete = !moves.length || at >= raw.duration;
    if (complete) {
      return {
        index: moves.length,
        phase: "稳持完成",
        stage: "HOLD",
        angle: raw.endState.ang,
        orientation: new Quaternion(),
        left: readPose(raw.endState.l, raw.leftJointKeys),
        right: readPose(raw.endState.r, raw.rightJointKeys),
        contacts: decodedContacts[raw.endState.c] ?? [],
        active: null,
        support: "left",
        activeFinger: undefined,
        progress: 1,
        complete: true,
      };
    }
    const current = Math.max(0, at);
    let lo = 0;
    let hi = segments.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (segments[mid].start <= current) lo = mid;
      else hi = mid - 1;
    }
    const seg = segments[lo];
    const p = seg.duration > 0 ? Math.max(0, Math.min(1, (current - seg.start) / seg.duration)) : 1;
    const sp = seg.sample(p);
    const active = seg.active;
    return {
      index: seg.index,
      phase: seg.phase,
      stage: seg.stage,
      angle: sp.angle,
      orientation: new Quaternion(),
      left: sp.left,
      right: sp.right,
      contacts: sp.contacts,
      active,
      support: active === "left" ? "right" : "left",
      activeFinger: seg.finger,
      progress: p,
      complete: false,
    };
  };

  const competitionProgram: FingerProgram = {
    steps: playbackSteps,
    segments,
    duration: raw.duration,
    cost: raw.cost,
    statistics: raw.statistics,
    sample: sampleProgram,
  };

  const source: HeroStageRestoreSource = {
    id: "personal-solve",
    key: raw.key,
    initialState: raw.states[0],
    palette: raw.palette,
    steps: formulaSteps,
    groups: raw.groups,
    states: raw.states,
    session: {
      version: 1,
      name: "竞速样片 · 54步完整CFOP复原",
      facelets: raw.states[0],
      solution: raw.solution,
      palette: raw.palette,
      createdAt: raw.createdAt,
      method: "cfop",
      phases: raw.phases,
    },
    program: competitionProgram as unknown as RestoreSource["program"],
    competitionProgram,
    substages: raw.substages,
  };
  cachedSource = source;
  return source;
}
