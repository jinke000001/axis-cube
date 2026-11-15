import inventory from "./compact-demonstrations.json";
import { getFormula } from "../demonstrator/catalog";
import { formulaKey } from "../wuji-exhibition-u8-r1/formula-key";

export interface CompactDemonstrationEntry {
  id: string;
  hash: string;
  u4Export: string;
}

function fnv32(str: string, seed: number): string {
  let h = seed >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

function hashSourceKey(key: string, id: string): string {
  return fnv32(key, 0x811c9dc5) + fnv32(`${key}|${id}`, 0x9e3779b9);
}

const rawEntries = inventory.entries as [string, string, string][];
const entries = new Map<string, CompactDemonstrationEntry>(
  rawEntries.map(([id, hash, u4Export]) => [id, { id, hash, u4Export }]),
);
const verified = new Map<string, boolean>();

export const isDemonstrationAvailable = (id: string): boolean => {
  const cached = verified.get(id);
  if (cached !== undefined) return cached;
  const f = getFormula(id);
  const e = entries.get(id);
  const ok = !!f && !!e && e.hash === hashSourceKey(formulaKey(f), id);
  verified.set(id, ok);
  return ok;
};

export const availableDemonstrationCount = rawEntries.filter(([id]) =>
  isDemonstrationAvailable(id),
).length;

export const approvedEntry = (id: string): CompactDemonstrationEntry | undefined =>
  isDemonstrationAvailable(id) ? entries.get(id) : undefined;
