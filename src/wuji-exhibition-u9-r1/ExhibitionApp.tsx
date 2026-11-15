import{openingView}from'../wuji-exhibition-u8-r1/opening-view';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  Eye,
  Info,
  Layers3,
  Pause,
  Play,
  Repeat2,
  RotateCcw,
  Search,
  SlidersHorizontal,
  SkipBack,
  SkipForward,
  X,
} from "lucide-react";
import {
  CFOP_CASES,
  getCFOPCase,
  type CFOPCase,
  type CFOPStage,
} from "../learning/cfop-library";
import { COLOR_NAMES, DEFAULT_PALETTE, type Move } from "../core/cube";
import { buildExplainableSubstages } from "../core/cfop-case-matcher";
import { CFOPDiagram } from "../site/CFOPDiagram";
import { navigate, navigationDepth } from "../site/router";
import {
  minimizeAndroidApp,
  subscribeToAndroidBack,
  subscribeToAppState,
} from "../platform/lifecycle";
import { getCaseFormulas } from "../demonstrator/catalog";
import { availableDemonstrationCount, isDemonstrationAvailable } from "../wuji-exhibition-u8-r1/availability";
import { formulaHref, useFormulaRoute } from "../wuji-exhibition-u8-r1/routes";
import {
  DEFAULT_PREFERENCES,
  readDemoPreferences,
  saveDemoPreferences,
} from "../wuji-exhibition-u8-r1/preferences";
import TeachingStage, {
  type StageFollowMode,
  type StageLoopMode,
  type StagePlaybackMode,
} from "../wuji-exhibition-u8-r1/TeachingStage";
import { SourceAlgorithm } from "../wuji-exhibition-u8-r1/SourceAlgorithm";
import type {
  DemonstratorHandle,
  DemonstratorStatus,
  FormulaRecord,
} from "../demonstrator/types";
import "../style.css";
import "../demonstrator/demonstrator.css";
import '../wuji-exhibition-u8-r1/solve.css';
import './mobile-capture.css';
import { useRestore } from '../wuji-solve-u9-r1/use-restore';
import{exportSession}from'../core/session';
import { getShowcaseRestoreSource, getShowcaseSolveSession } from "./showcase-presets";
import { describeStepMove } from "./step-descriptions";

const LazySolveCapture = lazy(() =>
  import("../wuji-solve-v1/Capture").then((m) => ({ default: m.SolveCapture })),
);

type LearningStatus = "favorite" | "learning" | "mastered";
const LEARNING_PROGRESS_KEY = "axis.cfop-learning-progress.v1";
function loadLearningProgress(): Record<string, LearningStatus> {
  try {
    const raw = localStorage.getItem(LEARNING_PROGRESS_KEY);
    return raw ? (JSON.parse(raw) as Record<string, LearningStatus>) : {};
  } catch {
    return {};
  }
}
function saveLearningProgress(next: Record<string, LearningStatus>) {
  try {
    localStorage.setItem(LEARNING_PROGRESS_KEY, JSON.stringify(next));
  } catch {
    // ignore quota errors
  }
}
function inverseMoveNotation(move: Move): string {
  if (move.turns === 2) return move.face + "2";
  return move.turns === 3 ? move.face : move.face + "′";
}

const EMPTY_STATUS: DemonstratorStatus = {
  ready: false,
  playing: false,
  completed: 0,
  active: 0,
  phase: "准备",
  instruction: "正在准备机械展台",
  finger: "",
};
const stages: CFOPStage[] = ["F2L", "OLL", "PLL"];
const stageNames = { F2L: "前两层", OLL: "顶面定向", PLL: "顶层换位" };
const restorePhaseNames:Record<string,string>={cross:"十字",f2l:"前两层",oll:"顶面定向",pll:"顶层换位"};
const showNotation = (text: string) => text.replaceAll("'", "′");

function useCompact() {
  const [compact, setCompact] = useState(
    () => matchMedia("(max-width: 760px), (max-height: 520px) and (orientation: landscape)").matches,
  );
  useEffect(() => {
    const media = matchMedia("(max-width: 760px), (max-height: 520px) and (orientation: landscape)");
    const update = () => setCompact(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  return compact;
}

function Details({ formula }: { formula: FormulaRecord }) {
  return (
    <div className="cd-details">
      <div className="cd-detail-case">
        <CFOPDiagram example={formula.case} />
        <div>
          <span className="cd-kicker">{formula.case.sourceName}</span>
          <h2>{formula.case.name}</h2>
        </div>
      </div>
      <h3>识别情形</h3>
      <p>{formula.case.recognition}</p>
      <h3>起始拿法</h3>
      <p>{formula.case.orientation}</p>
      <h3>原表公式 · {formula.label}</h3>
      <p className="cd-original">{showNotation(formula.algorithm)}</p>
      <div className="cd-legend">
        <span className="cd-blue">蓝 · 左食指</span>
        <span className="cd-red">红 · 右拇指</span>
        <span className="cd-orange">橙 · 无名指</span>
      </div>
      <p className="cd-footnote">
        彩色字母保留原表指定手指，其余步骤结合前后握姿编排。动作组循环从该组开始前的局面重新演示。
      </p>
      <h3>完成后检查</h3>
      <p>{formula.case.check}</p>
      <h3>观察方式</h3>
      <p>
        默认近景围绕魔方、指尖末节和支撑手，M与背宽层采用相应的后侧取景，下宽层可切侧面近景，沿两层接缝看末节与释放。点视角按钮切换正面、侧面和背面；需要细看某一步时，可切侧面或复位当前视角。拖动和缩放可观察完整换握，手部透视用于辅助辨认遮挡。先对照识别图与拿法，再跟做。
      </p>
      <div className="cd-sources">
        {formula.sources.map((source, index) => (
          <a
            key={`${source.url}-${index}`}
            href={source.url}
            target="_blank"
            rel="noreferrer"
          >
            {source.title} ↗
          </a>
        ))}
      </div>
    </div>
  );
}

export default function ExhibitionApp() {
  const { formula, retired, missing, personal } = useFormulaRoute();
  const { flow, state: restore } = useRestore(personal);
  const importFile = useRef<HTMLInputElement>(null);
  const recovery = restore.recovery;
  const motionFailed = personal && !restore.source && !!recovery && restore.motionFailed;
  const source=personal?restore.source:formula;
  const compact = useCompact();
  const stage = useRef<DemonstratorHandle>(null);
  useEffect(() => {
    if (restore.capturing) stage.current?.pause();
  }, [restore.capturing]);
  const [status, setStatus] = useState(EMPTY_STATUS);
  const [filter, setFilter] = useState<CFOPStage>(formula.case.stage);
  const [categoryFilter, setCategoryFilter] = useState<string>("全部");
  const [learningProgress, setLearningProgress] = useState<Record<string, LearningStatus>>(loadLearningProgress);
  const [query, setQuery] = useState("");
  const [drawer, setDrawer] = useState<"list" | "details" | null>(null);
  const [preferences, setPreferences] = useState(DEFAULT_PREFERENCES);
  const preferenceChanges = useRef<Partial<typeof preferences>>({});
  const [preferenceWritable, setPreferenceWritable] = useState(false);
  const [preferenceNote, setPreferenceNote] = useState("");
  const [loopGroup, setLoopGroup] = useState<number | null>(null);
  const [loopMode, setLoopMode] = useState<StageLoopMode>("off");
  const [followMode, setFollowMode] = useState<StageFollowMode>("off");
  const [playbackMode, setPlaybackMode] = useState<StagePlaybackMode>("teaching");
  const [focusTarget, setFocusTarget] = useState(false);
  const [autoCamera, setAutoCamera] = useState(false);
  const [xrayMode, setXrayMode] = useState(() =>
    new URLSearchParams(window.location.search).get("xray") === "1",
  );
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
  const [toolsMenuOpen, setToolsMenuOpen] = useState(false);
  const stepsListRef = useRef<HTMLDivElement>(null);
  const [heroOpen, setHeroOpen] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("hero") === "0") return false;
    if (params.get("hero") === "1") return true;
    const p = window.location.pathname;
    const isHome = p === "/" || p === "" || p.endsWith("/index.html");
    if (!isHome) return false;
    try {
      return window.sessionStorage.getItem("axis.hero.seen.v12") !== "1";
    } catch {
      return true;
    }
  });
  const [heroShowcase, setHeroShowcase] = useState<"gan-pll-08" | "solve-54" | "gan-pll-21">("solve-54");
  const [heroCutPhase, setHeroCutPhase] = useState<
    "black" | "xray-front" | "xray-top-exploded" | "xray-side" | "solve"
  >(() => {
    const pinned = new URLSearchParams(window.location.search).get("heroCut");
    if (
      pinned === "black" ||
      pinned === "xray-front" ||
      pinned === "xray-top-exploded" ||
      pinned === "xray-side" ||
      pinned === "solve"
    ) {
      return pinned;
    }
    return prefersReducedMotion ? "solve" : "black";
  });
  const [heroFlash, setHeroFlash] = useState(false);
  const [heroSeqRun, setHeroSeqRun] = useState(0);
  const closeHero = useCallback(() => {
    try {
      window.sessionStorage.setItem("axis.hero.seen.v12", "1");
    } catch {
      // ignore storage errors
    }
    setHeroFlash(false);
    setHeroOpen(false);
  }, []);
  const reopenHero = useCallback(() => {
    setHeroCutPhase(prefersReducedMotion ? "solve" : "black");
    setHeroSeqRun((n) => n + 1);
    setHeroOpen(true);
  }, [prefersReducedMotion]);
  const [undoHint, setUndoHint] = useState("");
  const [view, setView] = useState<"solver" | "side" | "back">(()=>openingView(formula));
  const [routeNotice, setRouteNotice] = useState(
    retired
      ? "当前版本聚焦 CFOP 指法演示，原有记录已保留。"
      : missing
        ? "没有找到这个公式，已打开原表目录。"
        : "",
  );
  const dialog = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const drawerRef = useRef(drawer);
  drawerRef.current = drawer;
  const queryRef = useRef(query);
  queryRef.current = query;
  const total = source?.steps.length??0;
  const demonstrationAvailable = personal?!!restore.source:isDemonstrationAvailable(formula.id);
  const canOperate = demonstrationAvailable && status.ready;
  const currentGroup =
    source?.steps[Math.min(status.active, total - 1)]?.group ?? 0;
  const updateStatus = useCallback((value: DemonstratorStatus) => {
    setStatus(current => {
      if (value.playing && undoHint) setUndoHint("");
      return current.ready === value.ready &&
        current.playing === value.playing && current.completed === value.completed &&
        current.active === value.active && current.phase === value.phase &&
        current.stageCode === value.stageCode &&
        Math.abs((current.time ?? 0) - (value.time ?? 0)) < 0.01 &&
        current.duration === value.duration &&
        current.instruction === value.instruction && current.finger === value.finger &&
        current.error === value.error ? current : value;
    });
  }, [undoHint]);
  const categories = useMemo(
    () => [
      "全部",
      "★ 收藏",
      ...new Set(CFOP_CASES.filter((c) => c.stage === filter).map((c) => c.category)),
    ],
    [filter],
  );
  const filtered = CFOP_CASES.filter(
    (item) =>
      item.stage === filter &&
      (categoryFilter === "全部" ||
        (categoryFilter === "★ 收藏"
          ? learningProgress[item.id] === "favorite"
          : item.category === categoryFilter)) &&
      (!query.trim() ||
        `${item.stage} ${String(item.sourceNumber).padStart(2, "0")} ${item.sourceNumber} ${item.name} ${item.category} ${item.algorithm} ${item.recognition}`
          .toLowerCase()
          .includes(query.trim().toLowerCase())),
  );
  const cycleLearningStatus = (caseId: string) => {
    const current = learningProgress[caseId];
    const next: Record<string, LearningStatus> = { ...learningProgress };
    if (!current) next[caseId] = "favorite";
    else if (current === "favorite") next[caseId] = "learning";
    else if (current === "learning") next[caseId] = "mastered";
    else delete next[caseId];
    setLearningProgress(next);
    saveLearningProgress(next);
  };
  const explainableSubstages = useMemo(() => {
    if (!personal || !restore.source) return [];
    return buildExplainableSubstages(
      restore.source.states,
      restore.source.steps.map((s) => s.move),
      restore.source.session.phases,
      restore.source.palette,
    );
  }, [personal, restore.source]);
  const openDrawer = (kind: "list" | "details") => {
    opener.current = document.activeElement as HTMLElement;
    setDrawer(kind);
  };
  const choose = (item: CFOPCase, variant?: number) => {
    const selectedVariant = variant ?? getCaseFormulas(item.id).find(record => isDemonstrationAvailable(record.id))?.variant ?? 0;
    stage.current?.pause();
    setHeroOpen(false);
    setLoopGroup(null);
    setLoopMode("off");
    setUndoHint("");
    setDrawer(null);
    setRouteNotice("");
    if (formula.case.id !== item.id || formula.variant !== selectedVariant)
      navigate(formulaHref(item.id, selectedVariant));
  };

  useEffect(() => {
    let active = true;
    void readDemoPreferences()
      .then((value) => {
        if (!active) return;
        if (value) {
          const merged = { ...value, ...preferenceChanges.current };
          setPreferences(merged);
          setPreferenceWritable(true);
          if (Object.keys(preferenceChanges.current).length)
            void saveDemoPreferences(merged).catch(() => {
              if (active)
                setPreferenceNote("当前设置已生效，但未能保存到设备。");
            });
        } else
          setPreferenceNote(
            "已保存的偏好版本不同，本次设置仅在当前打开期间生效。",
          );
      })
      .catch(() => {
        if (active) setPreferenceNote("暂时无法读取偏好，本次仍可正常演示。");
      });
    return () => {
      active = false;
    };
  }, []);
  const savePreferences = (change: Partial<typeof preferences>) => {
    preferenceChanges.current = { ...preferenceChanges.current, ...change };
    const next = { ...preferences, ...change };
    setPreferences(next);
    if (preferenceWritable)
      void saveDemoPreferences(next).catch(() =>
        setPreferenceNote("当前设置已生效，但未能保存到设备。"),
      );
  };
  useEffect(() => {
    setLoopGroup(null);
    setDrawer(null);
    setFilter(formula.case.stage);
    const startView=openingView(formula);setView(startView);
    const selected = formula.case;
    const search = queryRef.current.trim().toLowerCase();
    if (search && !`${selected.stage} ${String(selected.sourceNumber).padStart(2, "0")} ${selected.sourceNumber} ${selected.name} ${selected.category} ${selected.algorithm} ${selected.recognition}`.toLowerCase().includes(search)) setQuery("");
    document.title = `${formula.case.stage} ${String(formula.case.sourceNumber).padStart(2, "0")} · CFOP 指法演示 · AXIS`;
  }, [formula]);
  useEffect(() => {
    if (retired || missing) navigate("/library", true);
  }, [retired, missing]);
  useEffect(() => {
    const subscriptions: (() => void)[] = [];
    let active = true;
    const keep = (unsubscribe: () => void) => {
      if (active) subscriptions.push(unsubscribe);
      else unsubscribe();
    };
    void subscribeToAppState((isActive) => {
      if (!isActive) stage.current?.pause();
    }).then(keep);
    void subscribeToAndroidBack(() => {
      if (drawerRef.current) setDrawer(null);
      else if (navigationDepth() > 0) history.back();
      else void minimizeAndroidApp();
    }).then(keep);
    return () => {
      active = false;
      subscriptions.forEach((unsubscribe) => unsubscribe());
    };
  }, []);
  useEffect(() => {
    if (!drawer) return;
    const frame = requestAnimationFrame(() =>
      dialog.current
        ?.querySelector<HTMLElement>('button, input, [tabindex="0"]')
        ?.focus(),
    );
    const keyboard = (event: KeyboardEvent) => {
      if (event.key === "Escape") setDrawer(null);
      if (event.key !== "Tab" || !dialog.current) return;
      const items = [
        ...dialog.current.querySelectorAll<HTMLElement>(
          'button:not(:disabled), a, input, select, [tabindex="0"]',
        ),
      ];
      const first = items[0],
        last = items.at(-1);
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener("keydown", keyboard);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("keydown", keyboard);
      opener.current?.focus({ preventScroll: true });
    };
  }, [drawer, compact]);

  useEffect(()=>{stage.current?.pause();setLoopGroup(null);setLoopMode("off");setUndoHint("");setDrawer(null);if(!personal)flow.closeCapture();document.title=personal?'还原我的魔方 · AXIS':document.title;},[personal,flow]);
  const modeTo=(own:boolean)=>{
    stage.current?.pause();
    closeHero();
    navigate(own?'/solve':formulaHref(formula.case.id,formula.variant));
  };
  const stepBackward = useCallback(() => {
    const prevIdx = Math.max(0, status.completed - 1);
    const undoneStep = source?.steps[prevIdx];
    if (undoneStep) {
      setUndoHint(`撤回第 ${prevIdx + 1} 步（${showNotation(undoneStep.move.notation)}）：实物魔方请反拧 ${inverseMoveNotation(undoneStep.move)}`);
    }
    stage.current?.seek(prevIdx);
  }, [status.completed, source]);
  const stepForward = useCallback(() => {
    setUndoHint("");
    stage.current?.seek(Math.min(total, status.completed + 1));
  }, [status.completed, total]);
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (drawer || restore.capturing) return;
      const target = event.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA", "SELECT", "BUTTON"].includes(target.tagName)) {
        if (event.key !== " " && event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
        if (["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
      }
      if (!canOperate) return;
      if (event.key === " ") {
        event.preventDefault();
        if (status.playing) stage.current?.pause();
        else stage.current?.play();
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        if (event.shiftKey) {
          stage.current?.seekTime?.(Math.max(0, (status.time ?? 0) - 0.08));
        } else if (status.completed > 0) {
          stepBackward();
        }
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        if (event.shiftKey) {
          stage.current?.seekTime?.(Math.min(status.duration ?? 0, (status.time ?? 0) + 0.08));
        } else if (status.completed < total) {
          stepForward();
        }
      } else if (event.key === "r" || event.key === "R") {
        stage.current?.resetView();
      } else if (event.key === "g" || event.key === "G") {
        savePreferences({ ghostHands: !preferences.ghostHands });
      } else if (event.key === "f" || event.key === "F") {
        setFocusTarget((v) => !v);
      } else if (event.key === "x" || event.key === "X") {
        setXrayMode((v) => !v);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [drawer, restore.capturing, canOperate, status.playing, status.time, status.duration, status.completed, total, stepBackward, stepForward, preferences.ghostHands]);
  const activePalette = personal && restore.source ? restore.source.palette : DEFAULT_PALETTE;
  const orientationSummary = personal
    ? `持方：上[${COLOR_NAMES[activePalette.U]}] · 前[${COLOR_NAMES[activePalette.F]}] · 右[${COLOR_NAMES[activePalette.R]}]`
    : "持方：上[黄] · 前[蓝] · 右[红] · 底[白]";
  const currentCaseStatus = learningProgress[formula.case.id];
  const loadSampleSolve = useCallback(async () => {
    stage.current?.pause();
    const session = getShowcaseSolveSession();
    const file = new File([JSON.stringify(session)], "axis-54-solve.json", {
      type: "application/json",
    });
    await flow.importSession(file);
  }, [flow]);
  const heroFormula = useMemo(() => {
    const targetId = heroShowcase === "gan-pll-21" ? "gan-pll-21" : "gan-pll-08";
    return getCaseFormulas(targetId)[0] ?? formula;
  }, [heroShowcase, formula]);
  const heroRestoreSource = useMemo(
    () => (heroOpen && heroShowcase === "solve-54" ? getShowcaseRestoreSource() : null),
    [heroOpen, heroShowcase],
  );
  const stageFormula = heroOpen ? heroFormula : formula;
  const stagePersonal = heroOpen ? heroShowcase === "solve-54" : personal;
  const stageRestore = heroOpen
    ? heroShowcase === "solve-54"
      ? heroRestoreSource
      : null
    : restore.source;
  const stagePlaybackMode: StagePlaybackMode = heroOpen ? "competition" : playbackMode;
  useEffect(() => {
    if (!heroOpen) {
      setHeroFlash(false);
      return;
    }
    const pinned = new URLSearchParams(window.location.search).get("heroCut");
    if (
      heroSeqRun === 0 &&
      (pinned === "black" ||
        pinned === "xray-front" ||
        pinned === "xray-top-exploded" ||
        pinned === "xray-side" ||
        pinned === "solve")
    ) {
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
    setHeroCutPhase("black");
    setHeroFlash(false);
    const timers: number[] = [];
    const pulseFlash = () => {
      setHeroFlash(true);
      timers.push(window.setTimeout(() => setHeroFlash(false), 80));
    };
    // Hard cuts spaced 800ms apart (1.25 Hz, strictly < 3 Hz photosensitivity threshold)
    timers.push(
      window.setTimeout(() => {
        pulseFlash();
        setHeroCutPhase("xray-front");
      }, 350),
    );
    timers.push(
      window.setTimeout(() => {
        pulseFlash();
        setHeroCutPhase("xray-top-exploded");
      }, 1150),
    );
    timers.push(
      window.setTimeout(() => {
        pulseFlash();
        setHeroCutPhase("xray-side");
      }, 1950),
    );
    timers.push(
      window.setTimeout(() => {
        setHeroFlash(false);
        setHeroCutPhase("solve");
        try {
          window.sessionStorage.setItem("axis.hero.seen.v12", "1");
        } catch {
          // ignore storage errors
        }
        stage.current?.seek(0);
        stage.current?.play();
      }, 2750),
    );
    return () => {
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [heroOpen, heroSeqRun, prefersReducedMotion]);
  const effectiveXrayMode = heroOpen ? heroCutPhase !== "solve" : xrayMode;
  const effectiveOrthoCut: "off" | "front" | "top" | "side" = heroOpen
    ? heroCutPhase === "black" || heroCutPhase === "xray-front"
      ? "front"
      : heroCutPhase === "xray-top-exploded"
        ? "top"
        : heroCutPhase === "xray-side"
          ? "side"
          : "off"
    : "off";
  const effectiveExplodedAmount = heroOpen
    ? heroCutPhase === "xray-top-exploded"
      ? 0.88
      : heroCutPhase === "xray-side"
        ? 0.32
        : 0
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
  const switchPlaybackMode = (nextMode: StagePlaybackMode) => {
    setPlaybackMode(nextMode);
    if (nextMode === "competition") {
      setAutoCamera(false);
      setFollowMode("off");
    }
  };
  const stepSections = useMemo(() => {
    if (personal) {
      if (!restore.source) return [];
      const allSteps = restore.source.steps;
      if (explainableSubstages.length > 0) {
        return explainableSubstages.map((sub) => ({
          id: sub.id,
          stageBadge: sub.phase.toUpperCase(),
          title: sub.title,
          detail: sub.detail,
          start: sub.start,
          end: sub.end,
          matchedCase: sub.matchedCase,
          steps: allSteps.slice(sub.start, sub.end),
        }));
      }
      const nonEmptyGroups = restore.source.groups.filter((g) => g.end > g.start);
      if (nonEmptyGroups.length > 0) {
        return nonEmptyGroups.map((g) => ({
          id: `solve-group-${g.index}`,
          stageBadge: g.text.toUpperCase(),
          title: restorePhaseNames[g.text] ?? g.text,
          detail: `第 ${g.start + 1}–${g.end} 步`,
          start: g.start,
          end: g.end,
          matchedCase: undefined,
          steps: allSteps.slice(g.start, g.end),
        }));
      }
      return allSteps.length
        ? [
            {
              id: "solve-all",
              stageBadge: "SOLVE",
              title: "完整复原序列",
              detail: `共 ${allSteps.length} 步`,
              start: 0,
              end: allSteps.length,
              matchedCase: undefined,
              steps: allSteps,
            },
          ]
        : [];
    }
    const allSteps = formula.steps;
    const nonEmptyGroups = formula.groups.filter((g) => g.end > g.start);
    if (nonEmptyGroups.length > 0) {
      return nonEmptyGroups.map((g) => ({
        id: `cfop-group-${g.index}`,
        stageBadge: `${formula.case.stage} · G${g.index + 1}`,
        title:
          nonEmptyGroups.length > 1
            ? `${stageNames[formula.case.stage]} · 第 ${g.index + 1} 组`
            : `${stageNames[formula.case.stage]} · 标准指法`,
        detail: showNotation(g.text),
        start: g.start,
        end: g.end,
        matchedCase: undefined,
        steps: allSteps.slice(g.start, g.end),
      }));
    }
    return [
      {
        id: "cfop-all",
        stageBadge: formula.case.stage,
        title: stageNames[formula.case.stage],
        detail: showNotation(formula.algorithm),
        start: 0,
        end: allSteps.length,
        matchedCase: undefined,
        steps: allSteps,
      },
    ];
  }, [personal, restore.source, explainableSubstages, formula]);

  const scrubberMarkers = useMemo(() => {
    const duration = status.duration ?? 0;
    const boundaries = status.stepBoundaries;
    return stepSections.map((sec) => {
      const boundaryTime = boundaries?.[sec.start];
      const pct =
        duration > 0 && boundaryTime !== undefined
          ? Math.max(0, Math.min(100, (boundaryTime / duration) * 100))
          : total > 0
            ? Math.max(0, Math.min(100, (sec.start / total) * 100))
            : 0;
      return {
        key: sec.id,
        step: sec.start,
        label: `${sec.title} · ${sec.detail}`,
        pct,
      };
    });
  }, [stepSections, status.duration, status.stepBoundaries, total]);

  useEffect(() => {
    const container = stepsListRef.current;
    if (!container) return;
    const activeEl = container.querySelector<HTMLElement>(
      `[data-step-index="${status.active}"]`,
    );
    if (activeEl && typeof activeEl.scrollIntoView === "function") {
      activeEl.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  }, [status.active]);

  const catalogue = (
    <>
      <div className="cd-library-title">
        <div>
          <span className="cd-kicker">FORMULA INDEX</span>
          <h2>选择情形</h2>
        </div>
        <button
          className="cd-icon"
          onClick={() => setDrawer(null)}
          aria-label="关闭公式选择"
        >
          <X size={20} />
        </button>
      </div>
      <div className="cd-tabs" aria-label="CFOP 阶段">
        {stages.map((item) => (
          <button
            key={item}
            onClick={() => {
              setFilter(item);
              setCategoryFilter("全部");
              setQuery("");
            }}
            aria-pressed={filter === item}
          >
            <b>{item}</b>
            <span>{CFOP_CASES.filter((c) => c.stage === item).length}</span>
          </button>
        ))}
      </div>
      <div className="cd-category-chips" role="group" aria-label="子分类筛选">
        {categories.map((cat) => (
          <button
            key={cat}
            type="button"
            className={`cd-chip ${categoryFilter === cat ? "is-active" : ""}`}
            aria-pressed={categoryFilter === cat}
            onClick={() => setCategoryFilter(cat)}
          >
            {cat}
          </button>
        ))}
      </div>
      <label className="cd-search">
        <Search size={16} />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="编号、情形或公式"
          aria-label="搜索公式"
        />
        {query && (
          <button onClick={() => setQuery("")} aria-label="清空搜索">
            <X size={15} />
          </button>
        )}
      </label>
      <div className="cd-list-caption">
        <span>{stageNames[filter]}{categoryFilter !== "全部" ? ` · ${categoryFilter}` : ""}</span>
        <span>{filtered.length} 个情形</span>
      </div>
      <div className="cd-case-list">
        {filtered.length ? (
          filtered.map((item) => {
            const mark = learningProgress[item.id];
            return (
              <button
                className={`cd-case ${formula.case.id === item.id ? "is-selected" : ""}`}
                key={item.id}
                onClick={() => choose(item)}
                aria-current={formula.case.id === item.id ? "true" : undefined}
                aria-label={`${item.stage} ${String(item.sourceNumber).padStart(2, "0")} ${item.name}`}
              >
                <CFOPDiagram example={item} />
                <span>
                  <small>
                    {item.stage} {String(item.sourceNumber).padStart(2, "0")}
                    {mark ? ` · ${mark === "favorite" ? "★ 收藏" : mark === "learning" ? "在练" : "✓ 已掌握"}` : ""}
                  </small>
                  <strong>{item.name}</strong>
                  <em className={getCaseFormulas(item.id).some(record => isDemonstrationAvailable(record.id)) ? "cd-availability-ready" : ""}>
                    {isDemonstrationAvailable(item.id) ? "指法演示可播放" : getCaseFormulas(item.id).some(record => isDemonstrationAvailable(record.id)) ? "替代式演示已开放" : "演示校准中"}
                    {item.alternateAlgorithms?.length ? " · 含替代公式" : ""}
                  </em>
                </span>
                <ChevronRight size={14} />
              </button>
            );
          })
        ) : (
          <p className="cd-empty">没有匹配的情形。试试切换分类或清空搜索。</p>
        )}
      </div>
      <div className="cd-library-footer">
        <span className="cd-status-dot" /> 119 情形 · {availableDemonstrationCount} 段演示
      </div>
    </>
  );

  return (
    <div className={`cd-app solve-app ${personal?"is-personal":""} ${heroOpen ? "is-hero" : ""}`}>
      <header className="cd-header">
        <a
          href="/"
          onClick={(event) => {
            event.preventDefault();
            choose(CFOP_CASES[0]);
          }}
          className="cd-brand"
          aria-label="AXIS 公式目录"
        >
          <span className="cd-brand-mark">A</span>
          <strong>AXIS</strong>
          <span>机械指法展台</span>
        </a>
        <nav className="solve-modes" aria-label="展台模式"><button aria-pressed={!personal} onClick={()=>modeTo(false)}>CFOP公式</button><button aria-pressed={personal} onClick={()=>modeTo(true)}>还原我的魔方</button></nav>
        <div className="cd-header-right">
          <button
            type="button"
            className="cd-tool cd-hero-reopen"
            onClick={reopenHero}
          >
            竞速首秀
          </button>
          <span className="cd-desktop-label">看清接触。跟上每一步。</span>
          <button hidden={personal}
            className="cd-icon"
            aria-label="查看当前情形与拿法"
            onClick={() => openDrawer("details")}
          >
            <Info size={18} />
          </button>
        </div>
      </header>
      <div className="cd-workspace">
        <main className="cd-main" aria-label="机械指法展台">
          <div className="cd-stage-column">
            {personal ? (
              <div className="cd-stage-top solve-heading">
                <div>
                  <span className="cd-kicker">YOUR CUBE / 本机处理</span>
                  <h1>还原我的魔方</h1>
                </div>
                <div className="cd-stage-top-actions">
                  <button
                    className="cd-select-button"
                    onClick={() => {
                      stage.current?.pause();
                      flow.openCapture();
                    }}
                  >
                    {recovery ? "重新录入" : "拍摄 / 导入六面"}
                  </button>
                  <button
                    className="cd-tool"
                    onClick={() => {
                      void loadSampleSolve();
                    }}
                  >
                    54步实测样片
                  </button>
                  <button
                    className="cd-tool"
                    onClick={() => importFile.current?.click()}
                  >
                    导入局面
                  </button>
                  <input
                    ref={importFile}
                    hidden
                    type="file"
                    accept=".json,application/json"
                    aria-label="导入局面文件"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        stage.current?.pause();
                        void flow.importSession(file);
                      }
                      e.target.value = "";
                    }}
                  />
                </div>
              </div>
            ) : (
              <div className="cd-stage-top">
                <div>
                  <span className="cd-kicker">
                    {formula.case.stage} /{" "}
                    {String(formula.case.sourceNumber).padStart(2, "0")}
                  </span>
                  <h1>{formula.case.name}</h1>
                </div>
                <div className="cd-stage-top-actions">
                  <button
                    type="button"
                    className={`cd-tool cd-bookmark-button ${currentCaseStatus ? "is-on" : ""}`}
                    onClick={() => cycleLearningStatus(formula.case.id)}
                    aria-label="标记当前情形学习状态"
                  >
                    {!currentCaseStatus
                      ? "☆ 收藏"
                      : currentCaseStatus === "favorite"
                        ? "★ 已收藏"
                        : currentCaseStatus === "learning"
                          ? "● 在练"
                          : "✓ 已掌握"}
                  </button>
                  <button
                    className="cd-select-button"
                    onClick={() => openDrawer("list")}
                  >
                    <Layers3 size={16} />
                    <span>选择公式</span>
                    <ChevronDown size={14} />
                  </button>
                  <button
                    className="cd-holding-button"
                    onClick={() => openDrawer("details")}
                  >
                    <CFOPDiagram example={formula.case} />
                    <span>
                      识别与拿法
                      <ChevronRight size={12} />
                    </span>
                  </button>
                </div>
              </div>
            )}
            <div
              className={`cd-viewport ${effectiveXrayMode ? "is-xray" : ""}`}
              data-low-power={isLowPowerDevice ? "true" : "false"}
              data-hero-phase={heroOpen ? heroCutPhase : "off"}
            >
              <TeachingStage
                ref={stage}
                formula={stageFormula}
                personal={stagePersonal}
                restore={stageRestore}
                onView={setView}
                speed={preferences.speed}
                ghostHands={preferences.ghostHands}
                loopGroup={loopGroup}
                loopMode={heroOpen ? "all" : loopMode}
                followMode={followMode}
                focusTarget={focusTarget}
                autoCamera={autoCamera}
                playbackMode={stagePlaybackMode}
                heroMode={heroOpen}
                autoPlay={heroOpen}
                xrayMode={effectiveXrayMode}
                explodedAmount={effectiveExplodedAmount}
                orthoCut={effectiveOrthoCut}
                onStatus={updateStatus}
              />
              {effectiveXrayMode && !isLowPowerDevice && (
                <div className="cd-xray-postprocess" aria-hidden="true">
                  <span className="cd-xray-fringe" />
                  <span className="cd-xray-grain" />
                </div>
              )}
              {heroOpen && (
                <div
                  className={`cd-hero-overlay is-phase-${heroCutPhase} ${prefersReducedMotion ? "is-reduced-motion" : ""}`}
                  role="region"
                  aria-label="AXIS 竞速首秀展台"
                  data-hero-cut={heroCutPhase}
                >
                  {heroCutPhase === "black" && (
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
                        <strong>AXIS · 灵巧手魔方竞速展台</strong>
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
                          }}
                        >
                          PLL 21 · Na-Perm
                        </button>
                      </div>
                      <button
                        type="button"
                        className="cd-hero-skip"
                        onClick={closeHero}
                        aria-label="跳过片头直接开始探索"
                      >
                        跳过片头 →
                      </button>
                    </div>
                  </div>
                  <div className="cd-hero-bottom">
                    <div className="cd-hero-copy">
                      <div className="cd-hero-badges">
                        <span className="cd-hero-pill is-accent">
                          ● 竞速 · {(status.duration ?? 0).toFixed(2)}s
                        </span>
                        <span className="cd-hero-pill">CAD X-RAY 透视切镜</span>
                        <span className="cd-hero-pill">物理限速连贯动作</span>
                        <span className="cd-hero-pill">三点真实承托 · 零穿模</span>
                      </div>
                      <h2>YOU CAN SEE EVERY TURN // 极速复原，拆解每一记指尖拨层</h2>
                      <p>
                        纯黑画布下以工程 X-Ray 透视双臂灵巧手与魔方内部结构，硬切直入约 5 秒全速复原。随时切换至分步教学原速。
                      </p>
                    </div>
                    <div className="cd-hero-actions">
                      <button
                        type="button"
                        className="cd-hero-cta"
                        onClick={closeHero}
                      >
                        开始探索
                      </button>
                      <button
                        type="button"
                        className="cd-hero-secondary"
                        onClick={() => {
                          closeHero();
                          modeTo(true);
                        }}
                      >
                        还原我的魔方 (/solve)
                      </button>
                    </div>
                  </div>
                </div>
              )}
              {!personal && !demonstrationAvailable && (
                <span className="cd-calibration-badge" role="status">
                  演示校准中
                </span>
              )}
              {(routeNotice || preferenceNote) && (
                <div className="cd-notice" role="status">
                  {routeNotice || preferenceNote}
                  <button
                    aria-label="收起提示"
                    onClick={() => {
                      setRouteNotice("");
                      setPreferenceNote("");
                    }}
                  >
                    <X size={14} />
                  </button>
                </div>
              )}
              {status.error && (
                <div className="cd-stage-error" role="alert">
                  <p>{status.error}</p>
                  <button onClick={() => openDrawer("details")}>
                    查看情形图和原表公式
                  </button>
                </div>
              )}
              {personal && !restore.source && (
                <div className="solve-empty">
                  {motionFailed && recovery ? (
                    <>
                      <h2>复原演示暂时无法显示</h2>
                      <p role="alert">局面、配色和解序已保留。可重试演示或下载局面。</p>
                      <div className="solve-recovery-actions">
                        <button className="cd-play" onClick={flow.retryMotion}>
                          重试演示
                        </button>
                        <button className="cd-tool" onClick={() => exportSession(recovery)}>
                          下载局面
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <span className="cd-kicker">从你手中的魔方开始</span>
                      <h2>录入六个面，看完整复原</h2>
                      <p>连续拍摄或导入照片，逐格核对后再计算。照片仅在本机处理。</p>
                      <div className="solve-empty-actions">
                        <button className="cd-play" onClick={flow.openCapture}>
                          拍摄 / 导入六面
                        </button>
                        <button
                          type="button"
                          className="cd-tool solve-sample-button"
                          onClick={() => void loadSampleSolve()}
                        >
                          54步实测样片
                        </button>
                      </div>
                      <small>颜色草稿可保存在本机；刷新后需重新导入照片。</small>
                    </>
                  )}
                </div>
              )}
              <span className="cd-stage-caption">
                {status.playing
                  ? "MECHANICAL DEMONSTRATION"
                  : "拖动观察 · 双指缩放"}
              </span>
              <span className="cd-orientation-pill" aria-label="实物魔方当前持方中心色">
                {orientationSummary}
              </span>
            </div>
            <section className="cd-player cd-stage-transport" aria-label="播放与视角控制">
              <div className="cd-current">
                <span
                  className={`cd-phase-dot ${status.playing ? "is-playing" : ""}`}
                />
                <span className="cd-finger">
                  {personal && !restore.source
                    ? motionFailed
                      ? "等待重试"
                      : "等待录入"
                    : !demonstrationAvailable
                      ? "资料预览"
                      : status.completed === total
                        ? personal
                          ? "复原完成"
                          : "本段完成"
                        : status.finger || "起始拿法"}
                </span>
                <p>
                  {undoHint ? (
                    <span className="cd-undo-cue">{undoHint}</span>
                  ) : personal && !restore.source ? (
                    motionFailed ? "当前解序可直接恢复。" : "先录入并核对六面颜色。"
                  ) : !demonstrationAvailable ? (
                    <>
                      演示校准中，可先对照原表。{" "}
                      <button
                        className="cd-inline-link"
                        onClick={() => openDrawer("details")}
                      >
                        识别与拿法
                      </button>
                    </>
                  ) : status.completed === total ? (
                    personal
                      ? "六面已还原，可倒退到任一步重新观察。"
                      : "核对目标块与已完成部分，再从头跟做。"
                  ) : (
                    status.instruction
                  )}
                </p>
                <span className="cd-phase">
                  {personal && !restore.source
                    ? motionFailed
                      ? "恢复"
                      : "录入"
                    : demonstrationAvailable
                      ? status.phase
                      : "校准中"}
                </span>
              </div>
              <div className="cd-transport-bar">
                <div className="cd-transport">
                  <button
                    className="cd-icon"
                    onClick={stepBackward}
                    disabled={!canOperate || status.completed === 0}
                    aria-label="上一步"
                    title="上一步 (←)"
                  >
                    <SkipBack size={18} />
                  </button>
                  <button
                    className="cd-play"
                    disabled={!canOperate || (personal && total === 0)}
                    aria-label={
                      personal && !restore.source
                        ? motionFailed
                          ? "复原演示不可用"
                          : "请先录入"
                        : !demonstrationAvailable
                          ? "演示校准中"
                          : status.playing
                            ? "暂停演示"
                            : status.completed === total
                              ? "重新播放"
                              : "播放演示"
                    }
                    onClick={() => {
                      setUndoHint("");
                      if (status.playing) stage.current?.pause();
                      else stage.current?.play();
                    }}
                  >
                    {status.playing ? (
                      <Pause size={18} fill="currentColor" />
                    ) : (
                      <Play size={18} fill="currentColor" />
                    )}
                    <span>
                      {personal && !restore.source
                        ? motionFailed
                          ? "等待重试"
                          : "等待录入"
                        : !demonstrationAvailable
                          ? "校准中"
                          : status.playing
                            ? "暂停"
                            : status.completed === total
                              ? "重播"
                              : "播放"}
                    </span>
                  </button>
                  <button
                    className="cd-icon"
                    onClick={stepForward}
                    disabled={!canOperate || status.completed === total}
                    aria-label="下一步"
                    title="下一步 (→)"
                  >
                    <SkipForward size={18} />
                  </button>
                </div>
                <div className="cd-scrubber">
                  <div className="cd-scrubber-track-wrap">
                    <input
                      type="range"
                      className="cd-timeline-range"
                      aria-label="动作时间轴进度"
                      min={0}
                      max={Math.max(0.01, status.duration ?? 0.01)}
                      step={0.01}
                      value={Math.min(
                        status.time ?? 0,
                        Math.max(0.01, status.duration ?? 0.01),
                      )}
                      disabled={!canOperate || (personal && total === 0)}
                      onChange={(event) => {
                        setUndoHint("");
                        stage.current?.seekTime?.(Number(event.target.value));
                      }}
                    />
                    {scrubberMarkers.length > 1 && (
                      <div className="cd-scrubber-markers" aria-hidden="true">
                        {scrubberMarkers.map((m) => (
                          <span
                            key={m.key}
                            className="cd-scrubber-marker"
                            style={{ left: `${m.pct}%` }}
                            title={m.label}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                  <span className="cd-scrubber-time">
                    {(status.time ?? 0).toFixed(1)}s / {(status.duration ?? 0).toFixed(1)}s
                  </span>
                </div>
                <div className="cd-mode-switch" role="group" aria-label="演示节奏模式">
                  <button
                    type="button"
                    className={playbackMode === "teaching" ? "is-on" : ""}
                    aria-pressed={playbackMode === "teaching"}
                    onClick={() => switchPlaybackMode("teaching")}
                  >
                    教学原速
                  </button>
                  <button
                    type="button"
                    className={playbackMode === "competition" ? "is-on" : ""}
                    aria-pressed={playbackMode === "competition"}
                    onClick={() => switchPlaybackMode("competition")}
                  >
                    竞速
                  </button>
                  {playbackMode === "competition" && (
                    <span className="cd-competition-duration" aria-label="当前竞速实测时长">
                      {(status.duration ?? 0).toFixed(2)}s
                    </span>
                  )}
                </div>
                <div className="cd-tools-menu-wrap">
                  <button
                    type="button"
                    className={`cd-tool cd-xray-quick ${xrayMode ? "is-on" : ""}`}
                    aria-pressed={xrayMode}
                    aria-label="切换 X 光工程透视模式"
                    title="X 光蓝图轮廓透视 (X)"
                    onClick={() => setXrayMode((v) => !v)}
                  >
                    <span>X-RAY 透视</span>
                  </button>
                  <button
                    type="button"
                    className={`cd-tool cd-tools-trigger ${toolsMenuOpen ? "is-on" : ""}`}
                    aria-expanded={toolsMenuOpen}
                    aria-label="展开视图与辅助控制菜单"
                    title="视角、透视、目标高亮、速度与循环设置"
                    onClick={() => setToolsMenuOpen((v) => !v)}
                  >
                    <SlidersHorizontal size={15} />
                    <span>视图与设置</span>
                  </button>
                  <div
                    className={`cd-view-tools cd-tools-popover ${toolsMenuOpen ? "is-open" : ""}`}
                    role="group"
                    aria-label="舞台观察与播放辅助设置"
                  >
                    <button
                      className="cd-tool"
                      aria-label="切换观察视角"
                      title="在持方正面、侧面与背面视角间切换"
                      onClick={() => {
                        const next =
                          view === "solver"
                            ? "side"
                            : view === "side"
                              ? "back"
                              : "solver";
                        setView(next);
                        stage.current?.setView(next);
                      }}
                    >
                      <Eye size={15} />
                      <span>
                        {view === "solver"
                          ? "持方视角"
                          : view === "side"
                            ? "侧面视角"
                            : "背面视角"}
                      </span>
                    </button>
                    <button
                      className="cd-tool"
                      aria-label="复位视角"
                      title="复位相机观察角度 (R)"
                      onClick={() => {
                        stage.current?.resetView();
                      }}
                    >
                      <RotateCcw size={14} />
                      <span>复位视角</span>
                    </button>
                    <button
                      className={`cd-tool ${preferences.ghostHands ? "is-on" : ""}`}
                      aria-pressed={preferences.ghostHands}
                      title="半透明显示灵巧手以看清被遮挡块 (G)"
                      onClick={() =>
                        savePreferences({ ghostHands: !preferences.ghostHands })
                      }
                    >
                      手部透视
                    </button>
                    <button
                      type="button"
                      className={`cd-tool ${xrayMode ? "is-on" : ""}`}
                      aria-pressed={xrayMode}
                      title="工程蓝图发光轮廓与色散颗粒透视 (X)"
                      onClick={() => setXrayMode((v) => !v)}
                    >
                      X光蓝图
                    </button>
                    <button
                      className={`cd-tool ${focusTarget ? "is-on" : ""}`}
                      aria-pressed={focusTarget}
                      title="高亮当前阶段目标块并压暗无关块 (F)"
                      onClick={() => setFocusTarget((v) => !v)}
                    >
                      聚焦目标
                    </button>
                    <button
                      className={`cd-tool ${autoCamera && playbackMode === "teaching" ? "is-on" : ""}`}
                      aria-pressed={autoCamera && playbackMode === "teaching"}
                      disabled={playbackMode === "competition"}
                      title="教学模式下根据手指拨层位置自动切换视角"
                      onClick={() => setAutoCamera((v) => !v)}
                    >
                      智能跟拍
                    </button>
                    <label className="cd-speed" title="调整教学原速倍率">
                      <span>速度</span>
                      <select
                        aria-label="演示速度"
                        disabled={
                          !demonstrationAvailable || playbackMode === "competition"
                        }
                        value={preferences.speed}
                        onChange={(event) =>
                          savePreferences({ speed: Number(event.target.value) })
                        }
                      >
                        <option value={1}>教学1×</option>
                        <option value={0.6}>慢放0.6×</option>
                        <option value={0.35}>细看0.35×</option>
                        <option value={2}>快速2×</option>
                      </select>
                    </label>
                    <button
                      type="button"
                      className={`cd-tool cd-follow-toggle ${followMode !== "off" && playbackMode === "teaching" ? "is-on" : ""}`}
                      disabled={
                        !canOperate ||
                        (personal && total === 0) ||
                        playbackMode === "competition"
                      }
                      aria-pressed={
                        followMode !== "off" && playbackMode === "teaching"
                      }
                      aria-label="跟做自动停稳模式"
                      title="切换连续播放、每步停顿或每组停顿"
                      onClick={() =>
                        setFollowMode((cur) =>
                          cur === "off" ? "step" : cur === "step" ? "group" : "off",
                        )
                      }
                    >
                      <span>
                        {playbackMode === "competition" || followMode === "off"
                          ? "跟做:连续"
                          : followMode === "step"
                            ? "跟做:单步停"
                            : "跟做:按组停"}
                      </span>
                    </button>
                    <button
                      className={`cd-tool cd-loop ${loopGroup !== null || loopMode !== "off" ? "is-on" : ""}`}
                      disabled={!canOperate || (personal && total === 0)}
                      aria-pressed={loopGroup !== null || loopMode !== "off"}
                      aria-label={
                        loopGroup !== null || loopMode !== "off"
                          ? "切换或取消循环模式"
                          : "循环当前动作组"
                      }
                      title="切换分组循环、单步循环或整式循环"
                      onClick={() => {
                        if (loopGroup === null && loopMode === "off") {
                          setLoopGroup(currentGroup);
                          setLoopMode("group");
                        } else if (loopMode === "group") {
                          setLoopGroup(null);
                          setLoopMode("step");
                        } else if (loopMode === "step") {
                          setLoopGroup(null);
                          setLoopMode("all");
                        } else {
                          setLoopGroup(null);
                          setLoopMode("off");
                        }
                      }}
                    >
                      <Repeat2 size={15} />
                      <span>
                        {loopGroup !== null
                          ? `第 ${loopGroup + 1} 组`
                          : loopMode === "step"
                            ? "单步循环"
                            : loopMode === "all"
                              ? "整式循环"
                              : "循环组"}
                      </span>
                    </button>
                    {personal && restore.source && (
                      <button
                        type="button"
                        className="cd-tool"
                        title="导出当前魔方六面配色与复原序列 JSON"
                        onClick={() => exportSession(restore.source!.session)}
                      >
                        下载局面
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </section>
          </div>

          <aside
            className="cd-steps-panel"
            aria-label={personal ? "复原步骤与阶段拆解" : "公式步骤与阶段拆解"}
          >
            <div className="cd-steps-header">
              <div className="cd-steps-title-row">
                <div>
                  <span className="cd-kicker">
                    {personal
                      ? "CFOP STAGE BREAKDOWN"
                      : `${formula.case.stage} · ${formula.case.category}`}
                  </span>
                  <h2>{personal ? "分阶段复原步骤" : "分步动作拆解"}</h2>
                </div>
                <span className="cd-counter" aria-label="已完成步数与总步数">
                  {(demonstrationAvailable ? status.completed : 0)
                    .toString()
                    .padStart(2, "0")}{" "}
                  <i>/ {total.toString().padStart(2, "0")}</i>
                </span>
              </div>

              {!personal && (
                <>
                  {getCaseFormulas(formula.case.id).length > 1 && (
                    <div className="cd-variants">
                      {getCaseFormulas(formula.case.id).map((record) => (
                        <button
                          key={record.id}
                          aria-pressed={formula.id === record.id}
                          aria-label={`${record.label}，${isDemonstrationAvailable(record.id) ? "可播放" : "演示校准中"}`}
                          onClick={() => choose(record.case, record.variant)}
                        >
                          {record.variant === 0
                            ? "主公式"
                            : `替代式 ${record.variant}`}{" "}
                          · {isDemonstrationAvailable(record.id) ? "可播放" : "校准中"}
                        </button>
                      ))}
                    </div>
                  )}
                  <SourceAlgorithm
                    formula={formula}
                    active={status.active}
                    completed={status.completed}
                    loopGroup={loopGroup}
                    playable={canOperate}
                    onSeek={(step) => {
                      setLoopGroup(null);
                      setUndoHint("");
                      stage.current?.seek(step);
                    }}
                  />
                </>
              )}

              {personal && restore.source && (
                <div className="solve-phases" role="group" aria-label="CFOP 阶段快速跳转">
                  {restore.source.groups
                    .filter((g) => g.end > g.start)
                    .map((g) => (
                      <button
                        key={g.index}
                        disabled={!canOperate || (personal && total === 0)}
                        aria-pressed={currentGroup === g.index}
                        onClick={() => {
                          setLoopGroup(null);
                          setUndoHint("");
                          stage.current?.seek(g.start);
                        }}
                      >
                        {restorePhaseNames[g.text] ?? g.text}
                      </button>
                    ))}
                  <button
                    type="button"
                    onClick={() => exportSession(restore.source!.session)}
                  >
                    下载局面
                  </button>
                </div>
              )}
              {personal && restore.notice && (
                <p className="solve-record-note" role="status">
                  {restore.notice}
                </p>
              )}
              {personal && restore.error && !restore.capturing && (
                <p className="solve-record-error" role="alert">
                  {restore.error}
                </p>
              )}
            </div>

            <div
              ref={stepsListRef}
              className="cd-steps-scroll"
              aria-label={personal ? "真实解序" : "原表分步列表"}
            >
              {personal && !restore.source ? (
                <div className="cd-steps-empty">
                  <p>
                    {motionFailed
                      ? "当前解序已保留，点击重试即可恢复完整步骤列表。"
                      : "录入 → 校正 → 核对 → 生成十字 / F2L / OLL / PLL 分阶段复原步骤"}
                  </p>
                  <div className="cd-steps-empty-actions">
                    <button
                      type="button"
                      className="cd-tool"
                      onClick={() => void loadSampleSolve()}
                    >
                      载入 54 步实测样片预览
                    </button>
                  </div>
                </div>
              ) : personal && total === 0 ? (
                <div className="cd-steps-empty">
                  <p>输入局面已经还原，无需转层。</p>
                </div>
              ) : (
                stepSections.map((sec) => {
                  const isSectionActive =
                    status.active >= sec.start &&
                    status.active < sec.end &&
                    status.completed < total;
                  return (
                    <section
                      key={sec.id}
                      className={`cd-stage-section ${isSectionActive ? "is-active" : ""}`}
                    >
                      <header className="cd-stage-section-header">
                        <button
                          type="button"
                          className="cd-stage-section-jump"
                          disabled={!canOperate}
                          onClick={() => {
                            setLoopGroup(null);
                            setUndoHint("");
                            stage.current?.seek(sec.start);
                          }}
                        >
                          <span className="cd-stage-badge">{sec.stageBadge}</span>
                          <div className="cd-stage-section-titles">
                            <strong>{sec.title}</strong>
                            <span>{sec.detail}</span>
                          </div>
                          <span className="cd-stage-range">
                            {String(sec.start + 1).padStart(2, "0")}–
                            {String(sec.end).padStart(2, "0")}
                          </span>
                        </button>
                        {sec.matchedCase && (
                          <button
                            type="button"
                            className="solve-substage-link"
                            onClick={() => {
                              const matched = getCFOPCase(sec.matchedCase!.id);
                              if (matched) choose(matched);
                            }}
                            aria-label={`对照标准库 ${sec.matchedCase.code}`}
                          >
                            标准库 {sec.matchedCase.code} ↗
                          </button>
                        )}
                      </header>
                      <div className="cd-stage-steps">
                        {sec.steps.map((step) => {
                          const idx = step.index;
                          const isCurrent =
                            status.active === idx && status.completed < total;
                          const isDone = idx < status.completed;
                          return (
                            <button
                              key={idx}
                              type="button"
                              data-step-index={idx}
                              disabled={!canOperate || (personal && total === 0)}
                              aria-current={status.active === idx ? "step" : undefined}
                              aria-label={
                                personal
                                  ? `定位到复原第 ${idx + 1} 个动作 ${showNotation(step.move.notation)} 前`
                                  : `定位到原表第 ${idx + 1} 个动作 ${showNotation(step.move.notation)} 前`
                              }
                              className={`cd-step-row ${isCurrent ? "is-current" : ""} ${isDone ? "is-done" : ""}`}
                              onClick={() => {
                                setLoopGroup(null);
                                setUndoHint("");
                                stage.current?.seek(idx);
                              }}
                            >
                              <span className="cd-step-num">
                                {String(idx + 1).padStart(2, "0")}
                              </span>
                              <code
                                className={`cd-step-notation ${step.hint?.color ? `cd-${step.hint.color}` : ""}`}
                              >
                                {showNotation(step.move.notation)}
                              </code>
                              <span className="cd-step-desc">
                                {describeStepMove(step.move, step.hint)}
                              </span>
                              {sec.matchedCase && idx === sec.start && (
                                <span className="cd-step-case-badge">
                                  {sec.matchedCase.code}
                                </span>
                              )}
                              {isCurrent && (
                                <span className="cd-step-live">
                                  {status.finger || status.phase}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </section>
                  );
                })
              )}
            </div>
          </aside>
        </main>
      </div>
      {!personal && drawer && (
        <div className="cd-modal">
          <button
            className="cd-scrim"
            tabIndex={-1}
            onClick={() => setDrawer(null)}
            aria-label="关闭面板"
          />
          <div
            ref={dialog}
            className={`cd-drawer ${drawer === "details" ? "cd-info-drawer" : ""}`}
            role="dialog"
            aria-modal="true"
            aria-label={drawer === "list" ? "选择公式" : "当前情形与拿法"}
          >
            {drawer === "list" ? (
              catalogue
            ) : (
              <>
                <div className="cd-drawer-heading">
                  <button
                    className="cd-icon"
                    aria-label="返回展台"
                    onClick={() => setDrawer(null)}
                  >
                    <ArrowLeft size={19} />
                  </button>
                  <span>情形与拿法</span>
                  <button
                    className="cd-icon"
                    aria-label="关闭说明"
                    onClick={() => setDrawer(null)}
                  >
                    <X size={19} />
                  </button>
                </div>
                <Details formula={formula} />
              </>
            )}
          </div>
        </div>
      )}
      {personal&&restore.capturing&&(
        <div className="solve-capture-modal" role="dialog" aria-modal="true" aria-label="录入我的魔方">
          <Suspense fallback={<div className="solve-capture-loading" role="status">正在加载六面录入工作台…</div>}>
            <LazySolveCapture
              onImport={file=>flow.importSession(file)}
              onRestart={flow.inputChanged}
              onClose={flow.closeCapture}
              onChange={flow.inputChanged}
              onAccept={(state,palette)=>void flow.submit(state,palette)}
              busy={restore.busy}
              externalError={restore.error}
              onCancelSolve={flow.cancel}
            />
          </Suspense>
        </div>
      )}
    </div>
  );
}
