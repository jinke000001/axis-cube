import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { SOLVED } from "../core/cube";
import type { DemonstratorHandle, DemonstratorStatus, FormulaRecord } from "../demonstrator/types";
import TeachingStage, { type StageOrthoCut } from "../wuji-exhibition-u8-r1/TeachingStage";
import HeroPoster from "./HeroPoster";
import { isSolidHeroFrame } from "./hero-poster";
import { preloadWujiHandsModel } from "../wuji-samples/view";
import type { HeroStageRestoreSource } from "./hero-solve54-data";
import {
  type HeroCutPhase,
  createInitialHeroTimerState,
  formatHeroTimerDisplay,
  isHeroCutPhase,
  scheduleHeroIntroSequence,
  shouldAutoStartHeroSolve,
  stepHeroLiveTimer,
} from "./hero-intro";

const LazyXrayPostprocess = lazy(() => import("./XrayPostprocess"));

type HeroShowcaseKey = "solve-54" | "gan-pll-08" | "gan-pll-21";

const HERO_EMPTY_STATUS: DemonstratorStatus = {
  ready: false,
  playing: false,
  completed: 0,
  active: 0,
  phase: "准备",
  instruction: "正在准备机械展台",
  finger: "",
};

const HERO_SOLVE54_PLACEHOLDER_FORMULA: FormulaRecord = {
  id: "hero-solve-54",
  case: {
    id: "gan-pll-08",
    sourceNumber: 8,
    sourceName: "GAN CFOP",
    stage: "PLL",
    name: "全复原 · 54步",
    category: "Adjacent Corner Swap",
    recognition: "",
    orientation: "",
    algorithm: "",
    setup: "",
    check: "",
    lessonId: "hero-solve-54",
    sourceUrl: "",
    recognitionFixture: { kind: "pll", cycles: [] },
    usesWholeCubeOrSlice: false,
  },
  variant: 0,
  label: "主演示",
  algorithm: "",
  steps: [],
  groups: [],
  initialState: SOLVED,
  sources: [],
};

let solve54Promise: Promise<HeroStageRestoreSource> | null = null;
function loadHeroSolve54Data(): Promise<HeroStageRestoreSource> {
  return (solve54Promise ??= import("./hero-solve54-data").then((m) =>
    m.getHeroSolve54RestoreSource(),
  ));
}

function resolveInitialCutPhase(runKey: number, prefersReducedMotion: boolean): HeroCutPhase {
  if (runKey === 0) {
    const pinned = new URLSearchParams(window.location.search).get("heroCut");
    if (isHeroCutPhase(pinned)) {
      return pinned;
    }
  }
  return prefersReducedMotion ? "solve" : "black";
}

export interface ShowcaseHeroAppProps {
  runKey: number;
  onExitToLibrary: () => void;
  onExitToSolve: () => void;
}

export default function ShowcaseHeroApp({
  runKey,
  onExitToLibrary,
  onExitToSolve,
}: ShowcaseHeroAppProps) {
  const stage = useRef<DemonstratorHandle>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const [posterOn, setPosterOn] = useState(true);
  const [adoptedPoster] = useState(
    () => typeof document !== "undefined" && document.getElementById("axis-boot-poster") != null,
  );
  const [status, setStatus] = useState<DemonstratorStatus>(HERO_EMPTY_STATUS);
  const [heroShowcase, setHeroShowcase] = useState<HeroShowcaseKey>("solve-54");
  const [solve54Restore, setSolve54Restore] = useState<HeroStageRestoreSource | null>(null);
  const [presetFormulas, setPresetFormulas] = useState<
    Partial<Record<"gan-pll-08" | "gan-pll-21", FormulaRecord>>
  >({});

  useEffect(() => {
    document.title = "AXIS 双臂魔方";
  }, []);

  useLayoutEffect(() => {
    const boot = document.getElementById("axis-boot-poster");
    const viewport = viewportRef.current;
    if (!boot || !viewport || boot.parentElement === viewport) return;
    boot.classList.add("cd-hero-poster");
    viewport.appendChild(boot);
  }, []);

  useEffect(() => {
    if (!posterOn) document.getElementById("axis-boot-poster")?.remove();
  }, [posterOn]);

  useEffect(() => {
    if (!posterOn) return;
    if (status.error) {
      setPosterOn(false);
      return;
    }
    let frame = 0;
    const tick = () => {
      const host = viewportRef.current?.querySelector<HTMLElement>(".cfop-teaching-stage");
      if (host && isSolidHeroFrame(host.dataset)) {
        setPosterOn(false);
        return;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [posterOn, status.error]);

  const prefersReducedMotion = useMemo(
    () =>
      typeof window !== "undefined" &&
      (window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false),
    [],
  );

  const isLowPowerDevice = useMemo(() => {
    if (typeof window === "undefined") return false;
    const cores = navigator.hardwareConcurrency ?? 8;
    const mobile = /iPhone|Android/i.test(navigator.userAgent ?? "");
    return cores <= 4 || mobile || prefersReducedMotion;
  }, [prefersReducedMotion]);

  const [heroCutPhase, setHeroCutPhase] = useState<HeroCutPhase>(() =>
    resolveInitialCutPhase(runKey, prefersReducedMotion),
  );
  const [heroFlash, setHeroFlash] = useState(false);
  const [timerResetGen, setTimerResetGen] = useState(0);
  const [heroTimerState, setHeroTimerState] = useState(() =>
    createInitialHeroTimerState(heroCutPhase, heroShowcase),
  );

  useEffect(() => {
    setHeroTimerState((prev) =>
      stepHeroLiveTimer(prev, {
        phase: heroCutPhase,
        showcase: heroShowcase,
        time: status.time ?? 0,
        duration: status.duration ?? 0,
        resetGeneration: timerResetGen,
      }),
    );
  }, [heroCutPhase, heroShowcase, status.time, status.duration, timerResetGen]);

  const heroTimerDisplay = formatHeroTimerDisplay(heroTimerState.displayTime);

  useEffect(() => {
    preloadWujiHandsModel();
    let active = true;
    void loadHeroSolve54Data().then((source) => {
      if (active) setSolve54Restore(source);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (heroShowcase === "solve-54" || presetFormulas[heroShowcase]) return;
    let active = true;
    const key = heroShowcase;
    void import("./hero-cfop-loader").then((m) => {
      if (!active) return;
      const loaded = m.getHeroPresetFormula(key);
      if (loaded) {
        setPresetFormulas((prev) => ({ ...prev, [key]: loaded }));
      }
    });
    return () => {
      active = false;
    };
  }, [heroShowcase, presetFormulas]);

  const updateStatus = useCallback((value: DemonstratorStatus) => {
    setStatus((current) => {
      return current.ready === value.ready &&
        current.playing === value.playing &&
        current.completed === value.completed &&
        current.active === value.active &&
        current.phase === value.phase &&
        current.stageCode === value.stageCode &&
        Math.abs((current.time ?? 0) - (value.time ?? 0)) < 0.01 &&
        current.duration === value.duration &&
        current.instruction === value.instruction &&
        current.finger === value.finger &&
        current.error === value.error
        ? current
        : value;
    });
  }, []);

  const prefetchedLibrary = useRef(false);
  useEffect(() => {
    if (prefetchedLibrary.current) return;
    if (!status.playing || (status.time ?? 0) <= 0) return;
    prefetchedLibrary.current = true;
    const run = () => {
      void import("./ExhibitionApp");
    };
    const host = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof host.requestIdleCallback === "function") {
      const id = host.requestIdleCallback(run, { timeout: 1200 });
      return () => host.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(run, 250);
    return () => window.clearTimeout(timer);
  }, [status.playing, status.time]);

  const solveAutoStartedRef = useRef(false);

  useEffect(() => {
    const pinned = new URLSearchParams(window.location.search).get("heroCut");
    if (runKey === 0 && isHeroCutPhase(pinned)) {
      setHeroCutPhase(pinned);
      return;
    }
    if (prefersReducedMotion) {
      setHeroCutPhase("solve");
      setHeroFlash(false);
      try {
        window.sessionStorage.setItem("axis.hero.seen.v12", "1");
      } catch {
        // ignore storage errors
      }
      return;
    }
    solveAutoStartedRef.current = false;
    setHeroCutPhase("black");
    setHeroFlash(false);
    const flashTimers: number[] = [];
    const pulseFlash = () => {
      setHeroFlash(true);
      flashTimers.push(window.setTimeout(() => setHeroFlash(false), 80));
    };
    const cancelIntro = scheduleHeroIntroSequence({
      onCut: (phase) => {
        pulseFlash();
        setHeroCutPhase(phase);
      },
      onComplete: () => {
        setHeroFlash(false);
        setHeroCutPhase("solve");
        try {
          window.sessionStorage.setItem("axis.hero.seen.v12", "1");
        } catch {
          // ignore storage errors
        }
        stage.current?.seek(0);
        stage.current?.play();
      },
    });
    return () => {
      cancelIntro();
      flashTimers.forEach((id) => window.clearTimeout(id));
    };
  }, [runKey, prefersReducedMotion]);

  useEffect(() => {
    const pinned = new URLSearchParams(window.location.search).get("heroCut");
    const isPinned = runKey === 0 && isHeroCutPhase(pinned);
    if (!isPinned && heroCutPhase !== "solve" && status.error) {
      // Never remain trapped on an X-ray ortho cut if the stage reports a runtime error.
      setHeroFlash(false);
      setHeroCutPhase("solve");
      return;
    }
    if (heroCutPhase !== "solve") {
      solveAutoStartedRef.current = false;
      return;
    }
    if (
      shouldAutoStartHeroSolve({
        phase: heroCutPhase,
        pinned: isPinned,
        ready: status.ready,
        playing: status.playing,
        error: status.error,
        autoStarted: solveAutoStartedRef.current,
      })
    ) {
      solveAutoStartedRef.current = true;
      stage.current?.seek(0);
      stage.current?.play();
    }
  }, [runKey, heroCutPhase, status.ready, status.playing, status.error]);

  const effectiveXrayMode = heroCutPhase !== "solve";
  const effectiveOrthoCut: StageOrthoCut =
    heroCutPhase === "black" || heroCutPhase === "xray-front"
      ? "front"
      : heroCutPhase === "xray-top-exploded"
        ? "top"
        : heroCutPhase === "xray-side"
          ? "side"
          : "off";
  const effectiveExplodedAmount =
    heroCutPhase === "xray-top-exploded"
      ? 0.88
      : heroCutPhase === "xray-side"
        ? 0.32
        : 0;
  const heroTelemetryLabel =
    heroCutPhase === "black"
      ? "INIT 00 // CAD-XRAY BOOT [00:00]"
      : heroCutPhase === "xray-front"
        ? "VIEW 01 // ORTHO FRONT [1:1] · X-RAY WIREFRAME"
        : heroCutPhase === "xray-top-exploded"
          ? "VIEW 02 // ORTHO TOP · EXPLODED ASSEMBLY [Δ=0.88]"
          : heroCutPhase === "xray-side"
            ? "VIEW 03 // ORTHO SIDE · CROSS-SECTION [Δ=0.32]"
            : "LIVE 04 // PRO SPEED SOLVE · 54 STEPS";

  const selectedPreset = heroShowcase === "solve-54" ? null : presetFormulas[heroShowcase] ?? null;
  const stagePersonal = heroShowcase === "solve-54" || !selectedPreset;
  const stageFormula = selectedPreset ?? HERO_SOLVE54_PLACEHOLDER_FORMULA;
  const stageRestore = heroShowcase === "solve-54" ? solve54Restore : null;

  return (
    <div className="cd-app solve-app is-hero">
      <div className="cd-workspace">
        <main className="cd-main" aria-label="机械指法展台">
          <div className="cd-stage-column">
            <div
              ref={viewportRef}
              className={`cd-viewport ${effectiveXrayMode ? "is-xray" : ""}`}
              data-low-power={isLowPowerDevice ? "true" : "false"}
              data-hero-phase={heroCutPhase}
              data-hero-poster={posterOn ? "visible" : "hidden"}
            >
              <TeachingStage
                ref={stage}
                formula={stageFormula}
                personal={stagePersonal}
                restore={stagePersonal ? solve54Restore : stageRestore}
                speed={1}
                ghostHands={false}
                loopGroup={null}
                loopMode="all"
                followMode="off"
                focusTarget={false}
                autoCamera={false}
                playbackMode="competition"
                heroMode={true}
                autoPlay={true}
                xrayMode={effectiveXrayMode}
                explodedAmount={effectiveExplodedAmount}
                orthoCut={effectiveOrthoCut}
                onStatus={updateStatus}
              />
              {effectiveXrayMode && !isLowPowerDevice && (
                <Suspense fallback={null}>
                  <LazyXrayPostprocess />
                </Suspense>
              )}
              {posterOn && !adoptedPoster && <HeroPoster />}
              <div
                className={`cd-hero-overlay is-phase-${heroCutPhase} ${prefersReducedMotion ? "is-reduced-motion" : ""}`}
                role="region"
                aria-label="AXIS 竞速首秀展台"
                data-hero-cut={heroCutPhase}
              >
                {heroCutPhase === "black" && !posterOn && (
                  <div className="cd-hero-blackout" aria-hidden="true">
                    <span className="cd-hero-blackout-code">AXIS // WUJI-HAND // CAD-XRAY [00:00]</span>
                  </div>
                )}
                {heroFlash && !prefersReducedMotion && !isLowPowerDevice && (
                  <div className="cd-hero-cut-flash" aria-hidden="true" />
                )}
                <div className="cd-hero-reticle" aria-hidden="true">
                  <span className="cd-reticle-corner is-tl">+</span>
                  <span className="cd-reticle-corner is-tr">+</span>
                  <span className="cd-reticle-corner is-bl">+</span>
                  <span className="cd-reticle-corner is-br">+</span>
                </div>
                <div className="cd-hero-top">
                  <div className="cd-hero-brand">
                    <span className="cd-brand-mark">A</span>
                    <div>
                      <strong>AXIS 双臂魔方</strong>
                      <span>{heroTelemetryLabel}</span>
                    </div>
                  </div>
                  <div className="cd-hero-top-controls">
                    <div className="cd-hero-cuts" role="group" aria-label="正交透视机位切镜">
                      <button
                        type="button"
                        className={heroCutPhase === "xray-front" ? "is-active" : ""}
                        onClick={() => setHeroCutPhase("xray-front")}
                      >
                        正视 X-RAY
                      </button>
                      <button
                        type="button"
                        className={heroCutPhase === "xray-top-exploded" ? "is-active" : ""}
                        onClick={() => setHeroCutPhase("xray-top-exploded")}
                      >
                        顶视爆炸
                      </button>
                      <button
                        type="button"
                        className={heroCutPhase === "xray-side" ? "is-active" : ""}
                        onClick={() => setHeroCutPhase("xray-side")}
                      >
                        侧视剖面
                      </button>
                      <button
                        type="button"
                        className={heroCutPhase === "solve" ? "is-active" : ""}
                        onClick={() => {
                          setHeroCutPhase("solve");
                          setTimerResetGen((n) => n + 1);
                          stage.current?.seek(0);
                          stage.current?.play();
                        }}
                      >
                        竞速实演
                      </button>
                    </div>
                    <div className="cd-hero-Presets" role="group" aria-label="首秀演示切换">
                      <button
                        type="button"
                        className={heroShowcase === "solve-54" ? "is-active" : ""}
                        aria-pressed={heroShowcase === "solve-54"}
                        onClick={() => {
                          setHeroShowcase("solve-54");
                          setHeroCutPhase("solve");
                          setTimerResetGen((n) => n + 1);
                        }}
                      >
                        全复原 · 54步
                      </button>
                      <button
                        type="button"
                        className={heroShowcase === "gan-pll-08" ? "is-active" : ""}
                        aria-pressed={heroShowcase === "gan-pll-08"}
                        onClick={() => {
                          setHeroShowcase("gan-pll-08");
                          setHeroCutPhase("solve");
                          setTimerResetGen((n) => n + 1);
                        }}
                      >
                        PLL 08 · T-Perm
                      </button>
                      <button
                        type="button"
                        className={heroShowcase === "gan-pll-21" ? "is-active" : ""}
                        aria-pressed={heroShowcase === "gan-pll-21"}
                        onClick={() => {
                          setHeroShowcase("gan-pll-21");
                          setHeroCutPhase("solve");
                          setTimerResetGen((n) => n + 1);
                        }}
                      >
                        PLL 21 · Na-Perm
                      </button>
                    </div>
                    <button
                      type="button"
                      className="cd-hero-skip"
                      onClick={onExitToLibrary}
                      aria-label="跳过片头直接开始探索"
                    >
                      跳过片头 →
                    </button>
                  </div>
                </div>
                <div className="cd-hero-bottom">
                  <div className="cd-hero-copy">
                    <div className="cd-hero-timer" aria-label={`竞速计时 ${heroTimerDisplay}`}>
                      <span className="cd-hero-timer-label">
                        <span
                          className={`cd-hero-live-dot ${heroTimerState.completedHold ? "is-held" : ""}`}
                          aria-hidden="true"
                        />
                        <span>竞速 LIVE</span>
                      </span>
                      <span className="cd-hero-timer-value">{heroTimerDisplay}</span>
                    </div>
                    <div className="cd-hero-headline-group">
                      <h2>YOU CAN SEE EVERY TURN</h2>
                      <p className="cd-hero-subtitle">极速复原，拆解每一记指尖拨层</p>
                    </div>
                    <p className="cd-hero-desc">双臂灵巧手实时复原 · 可切换分步教学</p>
                  </div>
                  <div className="cd-hero-actions">
                    <button type="button" className="cd-hero-cta" onClick={onExitToLibrary}>
                      开始探索
                    </button>
                    <a
                      href="/solve"
                      className="cd-hero-secondary"
                      onClick={(event) => {
                        if (
                          event.metaKey ||
                          event.ctrlKey ||
                          event.shiftKey ||
                          event.altKey ||
                          event.button !== 0
                        ) {
                          return;
                        }
                        event.preventDefault();
                        onExitToSolve();
                      }}
                    >
                      还原我的魔方 →
                    </a>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
