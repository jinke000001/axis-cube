import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  PRODUCTION_FLOOR_RANK,
  classifySite,
  decidePublish,
} from "./publish-guard.mjs";

const argv = process.argv.slice(2);
const arg = (name) => {
  const index = argv.indexOf(name);
  return index >= 0 ? argv[index + 1] : undefined;
};
const site = arg("--site");
const production =
  argv.includes("--production") ||
  process.env.AXIS_PUBLISH_TARGET === "production" ||
  (process.env.NETLIFY === "true" && process.env.CONTEXT === "production");
const skipLive = argv.includes("--skip-live");
const liveRankArg = arg("--live-rank");

if (!site) {
  console.error("Usage: node scripts/wuji-release/refuse-older-publish.mjs --site <dir> [--production] [--skip-live] [--live-rank N]");
  process.exit(2);
}

const candidate = classifySite(resolve(site));
let liveRank = liveRankArg != null ? Number(liveRankArg) : null;
let liveNote = skipLive || liveRankArg != null ? "not fetched" : "not requested";

if (production && !skipLive && liveRankArg == null) {
  try {
    liveRank = await readLiveRank();
    liveNote = "fetched";
  } catch (error) {
    liveRank = null;
    liveNote = "fetch failed, pinned floor kept: " + (error instanceof Error ? error.message : String(error));
  }
}

const decision = production
  ? decidePublish({
      candidateRank: candidate.rank,
      floorRank: PRODUCTION_FLOOR_RANK,
      liveRank,
    })
  : {
      allow: true,
      floor: PRODUCTION_FLOOR_RANK,
      reason: "Not a production publish; classification only.",
    };

const report = {
  site: resolve(site),
  production,
  candidate,
  liveRank,
  liveNote,
  ...decision,
};
console.log(JSON.stringify(report));
if (!decision.allow) process.exit(1);

async function readLiveRank() {
  const identity = JSON.parse(
    readFileSync(new URL("../../release/axis-production-identity.json", import.meta.url), "utf8"),
  );
  const origin = identity.origin;
  const home = await fetch(origin, { signal: AbortSignal.timeout(20000) });
  if (!home.ok) throw new Error("Production home HTTP " + home.status);
  const html = await home.text();
  const shell = html.match(/src="(\/assets\/index-[^"]+\.js)"/);
  const texts = [html];
  if (shell) {
    const response = await fetch(new URL(shell[1], origin), { signal: AbortSignal.timeout(20000) });
    if (response.ok) texts.push(await response.text());
  }
  const match = texts.join("\n").match(/axis\.hero\.seen\.v(\d+)/);
  if (!match) return 9;
  return 1 + Number(match[1]);
}
