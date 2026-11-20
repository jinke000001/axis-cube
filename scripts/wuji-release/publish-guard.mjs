import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

/** Competitive debut currently on https://axis-cube-jinke.netlify.app/ . */
export const PRODUCTION_FLOOR_RANK = 13;

const FROZEN_RANKS = {
  "axis-u8-r1": 8,
  "axis-u9-r1": 9,
  "axis-u10-r1": 10,
  "axis-u13-r1": 13,
};

export function productionFloorRank() {
  return PRODUCTION_FLOOR_RANK;
}

export function frozenReleaseRank(version) {
  const rank = FROZEN_RANKS[version];
  if (rank == null) throw new Error("Unknown release version: " + version);
  return rank;
}

function heroRank(text) {
  const match = text.match(/axis\.hero\.seen\.v(\d+)/);
  if (!match) return null;
  return 1 + Number(match[1]);
}

/**
 * Rank a built site directory.
 * Frozen release.json wins when present, so an older package cannot pass by
 * containing a copied hero string. A Vite debut build has no release.json and
 * is recognized from the shell marker `axis.hero.seen.v12` (rank 13).
 */
export function classifySite(dir) {
  const indexPath = join(dir, "index.html");
  if (!existsSync(indexPath)) {
    return { rank: 0, kind: "missing-index", releaseVersion: null };
  }
  const index = readFileSync(indexPath, "utf8");
  const texts = [index];
  let releaseVersion = null;
  const releasePath = join(dir, "release.json");
  if (existsSync(releasePath)) {
    try {
      const parsed = JSON.parse(readFileSync(releasePath, "utf8"));
      releaseVersion = typeof parsed.version === "string" ? parsed.version : null;
    } catch {
      releaseVersion = null;
    }
  }
  for (const match of index.matchAll(/src="(?:\.\/|\/)?(assets\/[^"]+\.js)"/g)) {
    const file = join(dir, match[1]);
    if (!existsSync(file)) continue;
    if (statSync(file).size > 2_000_000) continue;
    texts.push(readFileSync(file, "utf8"));
  }
  const blob = texts.join("\n");
  if (releaseVersion && FROZEN_RANKS[releaseVersion] != null) {
    return {
      rank: FROZEN_RANKS[releaseVersion],
      kind: releaseVersion,
      releaseVersion,
    };
  }
  const fromHero = heroRank(blob);
  if (fromHero != null) {
    return {
      rank: fromHero,
      kind: fromHero >= PRODUCTION_FLOOR_RANK ? "competitive-debut" : "pre-debut-hero",
      releaseVersion,
    };
  }
  if (/assets\/exhibition-/.test(blob)) {
    return { rank: 9, kind: "exhibition-shell", releaseVersion };
  }
  return { rank: 0, kind: "unknown", releaseVersion };
}

/**
 * Live rank can raise the floor after production moves forward.
 * It never lowers the pinned floor, so a site already rolled back to U9
 * still rejects another U9 publish.
 */
export function decidePublish({ candidateRank, floorRank = PRODUCTION_FLOOR_RANK, liveRank = null }) {
  const floor = Math.max(floorRank, liveRank ?? floorRank);
  if (!Number.isFinite(candidateRank) || candidateRank < floor) {
    return {
      allow: false,
      floor,
      reason:
        "Refusing to publish rank " +
        candidateRank +
        " over production floor " +
        floor +
        ". The current production identity is the competitive debut (axis-u13-r1).",
    };
  }
  return { allow: true, floor, reason: "Candidate is not older than the production floor." };
}
