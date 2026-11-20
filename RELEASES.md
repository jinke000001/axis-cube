# AXIS release checkpoints

## 2026-11-20 · AXIS U13 r1 production identity

The live site is the competitive debut, not U9. Homepage copy is the full-screen solve showcase. 「开始探索」 enters the two-column teaching stage. The white Wuji hand and the library counts (119 cases, 121 demonstrations) are unchanged. PLL 01 and PLL 02 previously failed to load in the async player: an M-slice handoff read F2L 40 reference segments 4 and 9 when that list had not been loaded. A missing pose now means "not this grip" instead of throwing, and those two demonstrations load the reference they need.

| Release record | Value |
| --- | --- |
| Generation | `axis-u13-r1` (rank 13) |
| Source commit | `65d9c4aa135ad14b9a2b66b428a51a43f0563dc4` on `feat/axis-u13-load-speed` |
| Production deploy | `6af95a8f24692ada5d5b6ad6` |
| Build that matches production | `npm run build` from that commit |
| What does not match | `node scripts/wuji-release/build.mjs --version axis-u9-r1` |
| `main` at the time of this note | `a03d44c96e3f3569ecebb05a17158bc16559f00b` (U9) |
| Normalized index SHA-256 | `164bc109571aab690dc035a2aec3b45d824dc8958154c4c1ab9e3ae3eefaa5f3` |

[Production](https://axis-cube-jinke.netlify.app/) · [Identity pin](release/axis-production-identity.json) · [U9 rollback permalink](https://6af3ed7a8b9473f03eb957d0--axis-cube-jinke.netlify.app/)

On 2026-11-20 the production homepage and deploy permalink `6af95a8f24692ada5d5b6ad6` served the same index. A clean `npm run build` of `65d9c4a` reproduced the shell, hero, teaching stage, library chunks, CSS, icon, and `wuji-teaching-hands.glb` byte for byte. `/release.json` is not part of this deploy (HTTP 404). The U13 branch's previous README, RELEASES, and `netlify.toml` still named `axis-u9-r1`; that label was stale. `main` can still build the frozen U9 artifact, and publishing it to the apex domain would replace the debut.

The publish guard refuses that rollback. `netlify.toml` builds `dist` and runs `scripts/wuji-release/refuse-older-publish.mjs --production`. A frozen U8, U9, or U10 package, or any site without the `axis.hero.seen.v12` debut marker, fails the check. `build.mjs` also throws immediately when Netlify's production context asks for those older versions. Historical deploys stay on their permalinks. This note does not deploy or merge to `main`.

Same-session return to F2L 01 after the debut is the existing session flag `axis.hero.seen.v12`: `/` then opens the teaching stage on the first formula. 「竞速首秀」 plays the homepage again.


## 2026-11-11 · AXIS U9 r1

Mobile capture keeps the camera, shutter, and photo import controls within reach in portrait and landscape. Longer messages can scroll while the controls stay in place. A valid cube state, palette, and solution can be downloaded if motion preparation fails. Retrying uses the retained solution. A newly entered session follows the usual save flow once its motion is ready.

| Release record | Value |
| --- | --- |
| Version and Git tag | `axis-u9-r1` |
| Production deploy | `6af3ed7a8b9473f03eb957d0` |
| Accepted preview deploy | `6af3ec10e767c5524b1d72d2` |
| Previous production deploy | `6af3c7841b3aa36b2577957c` |
| Artifact SHA-256 identity | `56ef96cdfe5544253b0d6062271acf8883ed05ee93631775cd562c43152f3337` |
| Package | 42 files, 21,017,408 bytes |

[Production](https://axis-cube-jinke.netlify.app/) · [Personal restore](https://axis-cube-jinke.netlify.app/solve) · [Previous production](https://6af3c7841b3aa36b2577957c--axis-cube-jinke.netlify.app)

Targeted independent acceptance covered 390×844, 320×568, and 844×390 Chrome viewports, long messages and camera denial, actual downloads after injected compiler failures, and recovery from retained data. Development checks also exercised simulated camera interruption, retry after a failed recognition worker, and the six-photo flow through one-cell correction and a 63-move solution. The short personal solve, F2L40 single U, and PLL01 double flick played in the fixed HTTPS preview.

Production verification matched 40 served files and 131 routes. The formal domain passed resumed capture, camera denial, short personal playback, F2L40, and preservation of six existing records in an isolated profile. The build uses the accepted white Wuji hand, C5, C114 motion, and 119 cases with 121 demonstrations. The [U9 input manifest](release/axis-u9-r1-sources.json) pins the exact shipped artifact. A clean source export reproduced both U9 and U8, passed TypeScript and four focused recovery tests.

The previous Netlify deployment remains available as the rollback target. Real iPhone Safari capture, photo library import, landscape use, and return from an interrupted camera session are pending device validation.


## 2026-11-11 · AXIS U8 r1

C114 r1 and U8 r1 were published on the existing Netlify site. The release includes 119 cases, 121 mechanical fingering demonstrations and personal cube restoration from six photos. The white Wuji hand and the original formula notation and fingering annotations carry through to the current exhibition.

| Release record | Value |
| --- | --- |
| Version | `axis-u8-r1` |
| Production deploy | `6af3c7841b3aa36b2577957c` |
| Accepted preview deploy | `6af3bdb58649921f2cff317d` |
| Previous production deploy | `6ae91f01555fc0c83f131871` |
| Artifact SHA-256 identity | `8439ce3191eeb4663bc2cf977d6410c0750a7e9a7a05079376a5800008fbf675` |
| Package | 42 files, 21,014,873 bytes |

[Production](https://axis-cube-jinke.netlify.app/) · [Personal restore](https://axis-cube-jinke.netlify.app/solve) · [Previous production](https://6ae91f01555fc0c83f131871--axis-cube-jinke.netlify.app)

Independent preview acceptance covered real six-photo recognition, narrow viewport, alternate formulas, legacy storage and a short solve at 2×. Production verification matched 40 served files and 131 routes, including deep links and reloads. It also confirmed F2L40 playback, 54 recognized stickers, a 63-move solve, a short playback to the solved state and six preserved legacy records in an isolated browser profile.

The source checkpoint uses the versioned build instructions in [README.md](README.md) and the input hashes in [the source manifest](release/axis-u8-r1-sources.json). The 247 focused motion and formula checks are reproducible from the tracked sources. iPhone camera and touch interaction, user learning outcomes and robot hardware remain pending real-world validation.


## 2026-11-03: CFOP web, first 54 demonstrations

Final source checkpoint: `axis-web-cfop-54-2026-11-03-r2`. The follow-up packaging commit excludes a local dependency-directory symlink; runtime files are unchanged.

Production: https://axis-cube-jinke.netlify.app/
Netlify deploy: `6ae91f01555fc0c83f131871`.
119 cases and 121 source algorithms retained; 54 validated mechanical demonstrations enabled, 67 marked as calibrating. Web only; native projects are preserved but no new APK or iOS build is included.

Source and motion assets match the sealed candidate 33 (source digest `3fc604b6e2c6d4ae91edaa8fe0a82db86332ab51a696f45daade1df9af45bf46`), except updated README and omitted Blender recovery copy. Native project sources, this release note, and ignore rules are also preserved. Generated chart-verification fixtures are included for reproducible tests; original chart images, private photos and acceptance records are excluded.

Validated before release: 1208 existing checks, 14 affected UI/router checks, 15 packaging fixtures, independent motion evidence and stage/data review. Production checked 144 assets, 54 motion identities, 12 legacy routes and responsive browser interactions. Real phone performance and human learning outcomes remain untested.

## History audit on 2026-11-03

Before this checkpoint, local and GitHub history contained only `dc38f2d852e6ec61ab08ce1f210a25df1a06d1ea`, the initial release. No intermediate version commits or tags existed. Initial commit remains an ancestor; this checkpoint does not rewrite history.

Three local source archives remain readable: before beginner-site changes, before museum changes, and before the CFOP refactor. They are local backups, not Git history, and are not published because they contain private project records. Former production deploy `6ae6da002fd1851b13234e30` remains the rollback deployment. Full recovery and audit records stay local.
