import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import assert from "node:assert/strict";
import { classifySite, decidePublish, frozenReleaseRank } from "./publish-guard.mjs";

const repo = fileURLToPath(new URL("../..", import.meta.url));

function site(files) {
  const dir = mkdtempSync(join(tmpdir(), "axis-guard-"));
  for (const [name, body] of Object.entries(files)) {
    const path = join(dir, name);
    mkdirSync(join(path, ".."), { recursive: true });
    writeFileSync(path, body);
  }
  return dir;
}

test("frozen U9 and U8 ranks stay below the competitive debut", () => {
  assert.equal(frozenReleaseRank("axis-u8-r1"), 8);
  assert.equal(frozenReleaseRank("axis-u9-r1"), 9);
  assert.equal(frozenReleaseRank("axis-u10-r1"), 10);
  assert.equal(decidePublish({ candidateRank: 9 }).allow, false);
  assert.equal(decidePublish({ candidateRank: 13 }).allow, true);
  assert.equal(decidePublish({ candidateRank: 13, liveRank: 14 }).allow, false);
  assert.equal(decidePublish({ candidateRank: 13, liveRank: 9 }).allow, true);
});

test("a frozen release.json cannot pass by copying the hero marker", () => {
  const dir = site({
    "index.html": '<script type="module" src="/assets/index-old.js"></script>',
    "assets/index-old.js": "axis.hero.seen.v12",
    "release.json": JSON.stringify({ version: "axis-u9-r1" }),
  });
  try {
    assert.equal(classifySite(dir).rank, 9);
    assert.equal(decidePublish({ candidateRank: classifySite(dir).rank }).allow, false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the competitive debut shell is not older than production", () => {
  const dir = site({
    "index.html": '<script type="module" src="/assets/index-HI-nbhw1.js"></script>',
    "assets/index-HI-nbhw1.js": 'const key="axis.hero.seen.v12";',
  });
  try {
    const classified = classifySite(dir);
    assert.equal(classified.kind, "competitive-debut");
    assert.equal(classified.rank, 13);
    assert.equal(decidePublish({ candidateRank: classified.rank }).allow, true);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("an exhibition shell without the debut marker is refused", () => {
  const dir = site({
    "index.html": '<script type="module" src="/assets/exhibition-DWKhClOR.js"></script>',
  });
  try {
    assert.equal(classifySite(dir).rank, 9);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the CLI refuses a U9 directory and accepts the debut", () => {
  const older = site({
    "index.html": "<title>old</title>",
    "release.json": JSON.stringify({ version: "axis-u9-r1" }),
  });
  const current = site({
    "index.html": '<script src="/assets/index.js"></script>',
    "assets/index.js": "axis.hero.seen.v12",
  });
  try {
    const refused = spawnSync(
      process.execPath,
      ["scripts/wuji-release/refuse-older-publish.mjs", "--site", older, "--production", "--skip-live"],
      { cwd: repo, encoding: "utf8" },
    );
    assert.equal(refused.status, 1, refused.stdout + refused.stderr);
    assert.match(refused.stdout, /Refusing to publish/);
    const allowed = spawnSync(
      process.execPath,
      ["scripts/wuji-release/refuse-older-publish.mjs", "--site", current, "--production", "--skip-live"],
      { cwd: repo, encoding: "utf8" },
    );
    assert.equal(allowed.status, 0, allowed.stdout + allowed.stderr);
    assert.match(allowed.stdout, /"allow":true/);
  } finally {
    rmSync(older, { recursive: true, force: true });
    rmSync(current, { recursive: true, force: true });
  }
});

test("Netlify production context refuses the frozen U9 build command", () => {
  const result = spawnSync(
    process.execPath,
    ["scripts/wuji-release/build.mjs", "--version", "axis-u9-r1"],
    {
      cwd: repo,
      encoding: "utf8",
      env: { ...process.env, NETLIFY: "true", CONTEXT: "production" },
    },
  );
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Refusing to publish older release axis-u9-r1/);
});
