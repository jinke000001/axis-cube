import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { gzipSync } from "node:zlib";
import { Quaternion, Vector3 } from "three";
import { getShowcaseRestoreSource } from "../src/wuji-exhibition-u9-r1/showcase-presets";
import { compileCompetitionProgram } from "../src/scene/finger-cadence";
import { buildExplainableSubstages } from "../src/core/cfop-case-matcher";
import type { HandPose, MotionFrame, Side } from "../src/scene/motion";
import type { FingerContact } from "../scene/finger-contact";
import type { FingerIndex } from "../src/scene/finger-rig";

const INT16_SCALE = 4096;
const r4 = (n: number) => Math.round(n * 1e4) / 1e4;
const r5 = (n: number) => Math.round(n * 1e5) / 1e5;

function toInt16Q(n: number): number {
  const q = Math.round(n * INT16_SCALE);
  if (q < -32767 || q > 32767) {
    throw new Error(`Value ${n} exceeds Int16 quantization range with scale ${INT16_SCALE}`);
  }
  return q;
}

const { readFileSync } = await import("node:fs");
const rigLimitsRaw = JSON.parse(readFileSync(resolve("src/scene/finger-rig.json"), "utf8")) as {
  sides: Record<string, { joints: Array<{ name: string; type: string; lower: number; upper: number }> }>;
};
const jointLimits = new Map<string, { lower: number; upper: number }>();
for (const side of Object.values(rigLimitsRaw.sides)) {
  for (const joint of side.joints) {
    if (joint.type !== "fixed") {
      jointLimits.set(joint.name, { lower: joint.lower, upper: joint.upper });
    }
  }
}

function toJointInt16Q(name: string, n: number): number {
  let q = toInt16Q(n);
  const lim = jointLimits.get(name);
  if (lim) {
    const minQ = Math.ceil(lim.lower * INT16_SCALE);
    const maxQ = Math.floor(lim.upper * INT16_SCALE);
    if (q < minQ) q = minQ;
    if (q > maxQ) q = maxQ;
  }
  return q;
}

const src = getShowcaseRestoreSource();
const comp = compileCompetitionProgram(src.program, { personal: true });
const substages = buildExplainableSubstages(
  src.states,
  src.steps.map((s) => s.move),
  src.session.phases,
  src.palette,
);

const leftJointKeys = Object.keys(comp.segments[0].sample(0).left.joints).sort();
const rightJointKeys = Object.keys(comp.segments[0].sample(0).right.joints).sort();

const contactPool: FingerContact[][] = [];
const contactMap = new Map<string, number>();
function internContacts(c: FingerContact[]): number {
  const packed = c.map((x) => ({
    s: x.side,
    f: x.finger,
    r: x.role,
    p: [r5(x.point.x), r5(x.point.y), r5(x.point.z)],
    n: [r4(x.normal.x), r4(x.normal.y), r4(x.normal.z)],
    o: [r5(x.padOffset.x), r5(x.padOffset.y), r5(x.padOffset.z)],
  }));
  const k = JSON.stringify(packed);
  let id = contactMap.get(k);
  if (id === undefined) {
    id = contactPool.length;
    contactPool.push(packed as unknown as FingerContact[]);
    contactMap.set(k, id);
  }
  return id;
}

const poseInt16: number[] = [];
const poseMap = new Map<string, number>();
function internHand(h: HandPose, keys: string[]): number {
  const qArr = [
    toInt16Q(h.position.x),
    toInt16Q(h.position.y),
    toInt16Q(h.position.z),
    toInt16Q(h.quaternion.x),
    toInt16Q(h.quaternion.y),
    toInt16Q(h.quaternion.z),
    toInt16Q(h.quaternion.w),
    ...keys.map((k) => toJointInt16Q(k, h.joints[k])),
  ];
  const k = qArr.join(",");
  let id = poseMap.get(k);
  if (id === undefined) {
    id = poseInt16.length / 27;
    for (const v of qArr) poseInt16.push(v);
    poseMap.set(k, id);
  }
  return id;
}

function handDiff(a: HandPose, b: HandPose, keys: string[]): number {
  let d = a.position.distanceTo(b.position) + a.quaternion.angleTo(b.quaternion);
  for (const k of keys) d = Math.max(d, Math.abs(a.joints[k] - b.joints[k]));
  return d;
}

const metaKey = (f: MotionFrame) =>
  `${f.index}|${f.stage}|${f.phase}|${f.active ?? ""}|${f.activeFinger ?? ""}`;

// Partition each compiled segment cleanly along any internal metadata transition in comp.sample(t)
interface HomogeneousSpan {
  start: number;
  end: number;
  index: number;
  stage: string;
  phase: string;
  active: Side | null;
  finger?: FingerIndex;
}

const spans: HomogeneousSpan[] = [];
for (const seg of comp.segments) {
  const sStart = seg.start;
  const sEnd = seg.start + seg.duration;
  const probeCount = 64;
  let curStart = sStart;
  const firstEps = Math.min(seg.duration * 0.05, 1e-7);
  let curFrame = comp.sample(sStart + firstEps);
  let curMeta = metaKey(curFrame);

  for (let k = 1; k <= probeCount; k++) {
    const tPrev = sStart + ((k - 1) / probeCount) * seg.duration;
    const tCurr =
      k === probeCount ? sEnd - firstEps : sStart + (k / probeCount) * seg.duration;
    const fCurr = comp.sample(tCurr);
    const mCurr = metaKey(fCurr);
    if (mCurr !== curMeta) {
      let lo = tPrev;
      let hi = tCurr;
      for (let b = 0; b < 36; b++) {
        const mid = (lo + hi) * 0.5;
        if (metaKey(comp.sample(mid)) === curMeta) lo = mid;
        else hi = mid;
      }
      const splitT = (lo + hi) * 0.5;
      spans.push({
        start: curStart,
        end: splitT,
        index: curFrame.index,
        stage: curFrame.stage,
        phase: curFrame.phase,
        active: curFrame.active,
        ...(curFrame.activeFinger !== undefined ? { finger: curFrame.activeFinger } : {}),
      });
      curStart = splitT;
      curFrame = fCurr;
      curMeta = mCurr;
    }
  }
  spans.push({
    start: curStart,
    end: sEnd,
    index: curFrame.index,
    stage: curFrame.stage,
    phase: curFrame.phase,
    active: curFrame.active,
    ...(curFrame.activeFinger !== undefined ? { finger: curFrame.activeFinger } : {}),
  });
}

const sampleSpan = (span: HomogeneousSpan, p: number): MotionFrame => {
  const spanLen = span.end - span.start;
  const eps = Math.min(spanLen * 0.01, 1e-8);
  const t =
    p <= 0
      ? span.start + eps
      : p >= 1
        ? span.end - eps
        : span.start + p * spanLen;
  return comp.sample(t);
};

const bakedSegments = spans.map((span) => {
  const dur = span.end - span.start;
  const ts = span.stage === "HOLD" ? [0] : [0, 0.25, 0.5, 0.75, 1];
  if (span.stage !== "HOLD") {
    let changed = true;
    while (changed && ts.length < 25) {
      changed = false;
      const next: number[] = [ts[0]];
      for (let i = 0; i < ts.length - 1; i++) {
        const p0 = ts[i];
        const p1 = ts[i + 1];
        const pm = (p0 + p1) / 2;
        const s0 = sampleSpan(span, p0);
        const s1 = sampleSpan(span, p1);
        const sm = sampleSpan(span, pm);
        const lMid: HandPose = {
          position: new Vector3().copy(s0.left.position).lerp(s1.left.position, 0.5),
          quaternion: new Quaternion().copy(s0.left.quaternion).slerp(s1.left.quaternion, 0.5),
          joints: Object.fromEntries(leftJointKeys.map((k) => [k, (s0.left.joints[k] + s1.left.joints[k]) / 2])),
        };
        const rMid: HandPose = {
          position: new Vector3().copy(s0.right.position).lerp(s1.right.position, 0.5),
          quaternion: new Quaternion().copy(s0.right.quaternion).slerp(s1.right.quaternion, 0.5),
          joints: Object.fromEntries(rightJointKeys.map((k) => [k, (s0.right.joints[k] + s1.right.joints[k]) / 2])),
        };
        const angMid = (s0.angle + s1.angle) / 2;
        if (
          Math.max(
            handDiff(sm.left, lMid, leftJointKeys),
            handDiff(sm.right, rMid, rightJointKeys),
            Math.abs(sm.angle - angMid),
          ) > 0.004 &&
          p1 - p0 > 1 / 64
        ) {
          next.push(pm);
          changed = true;
        }
        next.push(p1);
      }
      ts.splice(0, ts.length, ...next);
    }
  }
  const samples = ts.map((p) => sampleSpan(span, p));
  const lIds = samples.map((sp) => internHand(sp.left, leftJointKeys));
  const rIds = samples.map((sp) => internHand(sp.right, rightJointKeys));
  const cIds = samples.map((sp) => internContacts(sp.contacts));
  const angs = samples.map((sp) => r4(sp.angle));
  const uniformT = ts.length === 1 || ts.every((v, i) => Math.abs(v - i / (ts.length - 1)) < 1e-6);
  return {
    i: span.index,
    d: dur,
    s: span.stage,
    p: span.phase,
    a: span.active,
    ...(span.finger !== undefined ? { f: span.finger } : {}),
    ...(uniformT ? {} : { t: ts.map(r4) }),
    c: cIds.every((x) => x === cIds[0]) ? cIds[0] : cIds,
    ang: angs.every((x) => x === angs[0]) ? angs[0] : angs,
    l: lIds.every((x) => x === lIds[0]) ? lIds[0] : lIds,
    r: rIds.every((x) => x === rIds[0]) ? rIds[0] : rIds,
  };
});

const doneFrame = comp.sample(comp.duration);
const endState = {
  l: internHand(doneFrame.left, leftJointKeys),
  r: internHand(doneFrame.right, rightJointKeys),
  c: internContacts(doneFrame.contacts),
  ang: r4(doneFrame.angle),
};

const stepGroups = src.steps.map((st) => st.group);
for (let k = 0; k <= 200; k++) {
  const f = comp.sample((k / 200) * comp.duration);
  if (
    Math.abs(f.orientation.x) > 1e-6 ||
    Math.abs(f.orientation.y) > 1e-6 ||
    Math.abs(f.orientation.z) > 1e-6 ||
    Math.abs(f.orientation.w - 1) > 1e-6
  ) {
    throw new Error(`Unexpected non-identity orientation in personal solve at t=${k}/200`);
  }
}

const poseBuf = Buffer.alloc(poseInt16.length * 2);
for (let i = 0; i < poseInt16.length; i++) {
  poseBuf.writeInt16LE(poseInt16[i], i * 2);
}

const payload = {
  v: 1,
  scale: INT16_SCALE,
  duration: comp.duration,
  cost: comp.cost,
  statistics: comp.statistics,
  leftJointKeys,
  rightJointKeys,
  poseI16B64: poseBuf.toString("base64"),
  contactPool,
  endState,
  key: src.key,
  states: src.states,
  groups: src.groups,
  palette: src.palette,
  solution: src.session.solution,
  createdAt: src.session.createdAt,
  moves: src.steps.map((st) => st.move.notation),
  stepGroups,
  stepMeta: comp.steps.map((st) => ({
    t: st.duration,
    start: st.start,
    trg: st.target,
    f: st.finger,
    g: st.grip,
    ins: st.instruction,
  })),
  substages,
  phases: src.session.phases,
  segments: bakedSegments,
};

const jsonStr = JSON.stringify(payload);
const outPath = resolve("src/wuji-exhibition-u9-r1/hero-solve54.baked.json");
writeFileSync(outPath, jsonStr + "\n", "utf8");
console.log({
  outPath,
  rawBytes: jsonStr.length,
  gzBytes: gzipSync(jsonStr).length,
  uniquePoses: poseInt16.length / 27,
  uniqueContacts: contactPool.length,
  segments: bakedSegments.length,
});
