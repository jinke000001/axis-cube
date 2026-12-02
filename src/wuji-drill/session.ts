import type { CFOPCase, CFOPStage } from "../learning/cfop-library";
import type { QuarterTurns } from "./recognition";

export const DRILL_STORAGE_KEY = "axis.cfop-drill.v1";
const CASE_ID = /^gan-(?:f2l|oll|pll)-\d{2}$/;
const STAGES: readonly CFOPStage[] = ["F2L", "OLL", "PLL"];
/** First correct answer waits 10 minutes; later correct answers wait longer, up to a week. */
const CORRECT_DELAY_MS = [
  0,
  10 * 60 * 1000,
  60 * 60 * 1000,
  8 * 60 * 60 * 1000,
  24 * 60 * 60 * 1000,
  3 * 24 * 60 * 60 * 1000,
  7 * 24 * 60 * 60 * 1000,
];

export interface CaseStat {
  seen: number;
  correct: number;
  streak: number;
  dueAt: number;
  lastAt: number;
}
export interface DrillMemory {
  version: 1;
  stage: CFOPStage;
  cases: Record<string, CaseStat>;
}
export interface DrillCard {
  caseId: string;
  turns: QuarterTurns;
  choiceIds: string[];
}

export const emptyDrillMemory = (): DrillMemory => ({ version: 1, stage: "OLL", cases: {} });

const finiteTime = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1e15;

function decodeStat(value: unknown): CaseStat | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const stat = value as Partial<CaseStat>;
  if (Object.keys(stat).some((key) => !["seen", "correct", "streak", "dueAt", "lastAt"].includes(key))) return null;
  if (!Number.isInteger(stat.seen) || stat.seen! < 0 || stat.seen! > 100000) return null;
  if (!Number.isInteger(stat.correct) || stat.correct! < 0 || stat.correct! > stat.seen!) return null;
  if (!Number.isInteger(stat.streak) || stat.streak! < 0 || stat.streak! > 12) return null;
  if (!finiteTime(stat.dueAt) || !finiteTime(stat.lastAt)) return null;
  return {
    seen: stat.seen!,
    correct: stat.correct!,
    streak: stat.streak!,
    dueAt: stat.dueAt!,
    lastAt: stat.lastAt!,
  };
}

export function decodeDrillMemory(raw: string | null): DrillMemory | null {
  if (raw === null) return emptyDrillMemory();
  try {
    const value = JSON.parse(raw);
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    if (Object.keys(value).some((key) => !["version", "stage", "cases"].includes(key))) return null;
    if (value.version !== 1 || !STAGES.includes(value.stage)) return null;
    if (!value.cases || typeof value.cases !== "object" || Array.isArray(value.cases)) return null;
    const entries = Object.entries(value.cases);
    if (entries.length > 160) return null;
    const cases: DrillMemory["cases"] = {};
    for (const [id, stat] of entries) {
      const decoded = decodeStat(stat);
      if (!CASE_ID.test(id) || !decoded) return null;
      cases[id] = decoded;
    }
    return { version: 1, stage: value.stage, cases };
  } catch {
    return null;
  }
}

export function readDrillMemory(raw: string | null): { memory: DrillMemory; writable: boolean } {
  if (raw === null) return { memory: emptyDrillMemory(), writable: true };
  const memory = decodeDrillMemory(raw);
  return memory ? { memory, writable: true } : { memory: emptyDrillMemory(), writable: false };
}

/** A miss stays due. A correct answer leaves the immediate queue. */
export function gradeDrill(memory: DrillMemory, caseId: string, correct: boolean, now: number): DrillMemory {
  const prev = memory.cases[caseId] ?? { seen: 0, correct: 0, streak: 0, dueAt: 0, lastAt: 0 };
  const streak = correct ? Math.min(prev.streak + 1, 12) : 0;
  const delay = correct ? CORRECT_DELAY_MS[Math.min(streak, CORRECT_DELAY_MS.length - 1)] : 0;
  return {
    version: 1,
    stage: memory.stage,
    cases: {
      ...memory.cases,
      [caseId]: {
        seen: prev.seen + 1,
        correct: prev.correct + (correct ? 1 : 0),
        streak,
        dueAt: now + delay,
        lastAt: now,
      },
    },
  };
}

export function withDrillStage(memory: DrillMemory, stage: CFOPStage): DrillMemory {
  return { ...memory, stage };
}

/** Last answer was wrong and the case is allowed back into the queue. */
export function isWeak(memory: DrillMemory, caseId: string, now: number): boolean {
  const stat = memory.cases[caseId];
  return !!stat && stat.seen > 0 && stat.streak === 0 && stat.dueAt <= now;
}

export function weakCount(memory: DrillMemory, pool: readonly { id: string }[], now: number): number {
  return pool.filter((item) => isWeak(memory, item.id, now)).length;
}

function priority(stat: CaseStat | undefined, now: number): number {
  if (!stat || stat.seen === 0) return 1;
  if (stat.dueAt > now) return 3;
  if (stat.streak === 0) return 0;
  return 2;
}

export function pickDrillCase<T extends { id: string }>(
  pool: readonly T[],
  memory: DrillMemory,
  now: number,
  avoidId: string | null,
  rng: () => number,
): T {
  const usable = pool.filter((item) => item.id !== avoidId);
  const list = usable.length ? usable : [...pool];
  if (!list.length) throw new Error("没有可练的情形");
  let best = Infinity;
  const ranked: T[] = [];
  for (const item of list) {
    const score = priority(memory.cases[item.id], now);
    if (score < best) {
      best = score;
      ranked.length = 0;
    }
    if (score === best) ranked.push(item);
  }
  const index = Math.min(ranked.length - 1, Math.max(0, Math.floor(rng() * ranked.length)));
  return ranked[index];
}

function shuffle<T>(items: readonly T[], rng: () => number): T[] {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index--) {
    const swap = Math.min(index, Math.floor(rng() * (index + 1)));
    [copy[index], copy[swap]] = [copy[swap], copy[index]];
  }
  return copy;
}

export function drillChoices(pool: readonly CFOPCase[], answerId: string, rng: () => number): string[] {
  const answer = pool.find((item) => item.id === answerId);
  if (!answer) throw new Error("情形不在当前阶段");
  const others = pool.filter((item) => item.id !== answerId);
  const same = shuffle(others.filter((item) => item.category === answer.category), rng);
  const rest = shuffle(others.filter((item) => item.category !== answer.category), rng);
  const picked = [answer, ...same, ...rest].slice(0, Math.min(4, pool.length));
  return shuffle(picked, rng).map((item) => item.id);
}

export function makeDrillCard(
  stagePool: readonly CFOPCase[],
  answerPool: readonly CFOPCase[],
  memory: DrillMemory,
  now: number,
  avoidId: string | null,
  rng: () => number,
): DrillCard {
  const answer = pickDrillCase(answerPool, memory, now, avoidId, rng);
  const turns = (answer.stage === "F2L" ? 0 : Math.floor(rng() * 4) % 4) as QuarterTurns;
  return { caseId: answer.id, turns, choiceIds: drillChoices(stagePool, answer.id, rng) };
}
