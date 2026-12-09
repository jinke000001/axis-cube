import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  BookOpen,
  Camera,
  ChevronDown,
  Eye,
  FolderOpen,
  Layers3,
  Moon,
  Pause,
  Play,
  Repeat2,
  RotateCcw,
  SkipBack,
  SkipForward,
  Sparkles,
  Sun,
  X,
} from "lucide-react";
import {
  CFOP_CASES,
  type CFOPCase,
  type CFOPStage,
} from "../learning/cfop-library";
import { CFOPDiagram } from "../site/CFOPDiagram";
import { navigate, navigationDepth } from "../site/router";
import {
  minimizeAndroidApp,
  subscribeToAndroidBack,
  subscribeToAppState,
} from "../platform/lifecycle";
import { getCaseFormulas } from "../demonstrator/catalog";
import { isDemonstrationAvailable } from "../wuji-exhibition-u8-r1/availability";
import { openingView } from "../wuji-exhibition-u8-r1/opening-view";
import { formulaHref, useFormulaRoute } from "../wuji-exhibition-u8-r1/routes";
import {
  DEFAULT_PREFERENCES,
  readDemoPreferences,
  saveDemoPreferences,
} from "../wuji-exhibition-u8-r1/preferences";
import { SourceAlgorithm } from "../wuji-exhibition-u8-r1/SourceAlgorithm";
import type { DemonstratorHandle, DemonstratorStatus } from "../demonstrator/types";
import { useRestore } from "../wuji-solve-u9-r1/use-restore";
import { SolveCapture } from "../wuji-solve-v1/Capture";
import { exportSession } from "../core/session";
import "../wuji-exhibition-u9-r1/mobile-capture.css";
import "./liquid-glass.css";
import "./exhibition.css";
import { AxisMark } from "./AxisMark";
import TeachingStage from "./TeachingStage";
import { CatalogueOverlay } from "./CatalogueOverlay";
import { CuratorDrawer } from "./CuratorDrawer";
import {
  readVisualPreferences,
  saveVisualPreferences,
} from "./visual-preferences";
import type { CameraPreset, StageEdition, ThemeMode } from "./types";

const EMPTY_STATUS: DemonstratorStatus = {
  ready: false,
  playing: false,
  completed: 0,
  active: 0,
  phase: "待命",
  instruction: "正在初始化机械雕塑",
  finger: "",
};

const RESTORE_PHASE_NAMES: Record<string, string> = {
  cross: "十字",
  f2l: "前两层",
  oll: "顶面定向",
  pll: "顶层换位",
};

const SPEED_OPTIONS = [
  { value: 0.35, label: "精微细看", code: "0.35×" },
  { value: 0.6, label: "优雅慢放", code: "0.6×" },
  { value: 1, label: "标准演出", code: "1×" },
  { value: 2, label: "高速运转", code: "2×" },
] as const;

const VIEW_LABELS: Record<CameraPreset, string> = {
  solver: "持方机位",
  side: "侧景近观",
  back: "背向透视",
};

const showNotation = (text: string) => text.replaceAll("'", "′");

/** Updates radial specular catch-light position only while hovering a glass surface (zero idle cost). */
function trackGlassSheen(event: ReactPointerEvent<HTMLElement>) {
  if (event.pointerType === "touch") return;
  const el = event.currentTarget;
  const rect = el.getBoundingClientRect();
  el.style.setProperty("--mx", `${event.clientX - rect.left}px`);
  el.style.setProperty("--my", `${event.clientY - rect.top}px`);
}

export default function ExhibitionApp() {
  const { formula, retired, missing, personal } = useFormulaRoute();
  const { flow, state: restore } = useRestore();
  const importFile = useRef<HTMLInputElement>(null);
  const stage = useRef<DemonstratorHandle>(null);

  const recovery = restore.recovery;
  const motionFailed =
    personal && !restore.source && !!recovery && restore.motionFailed;

  const [status, setStatus] = useState(EMPTY_STATUS);
  const [filter, setFilter] = useState<CFOPStage>(formula.case.stage);
  const [query, setQuery] = useState("");
  const [drawer, setDrawer] = useState<"list" | "details" | null>(null);
  const [speedOpen, setSpeedOpen] = useState(false);

  const [visual, setVisual] = useState(readVisualPreferences);
  const [preferences, setPreferences] = useState(DEFAULT_PREFERENCES);
  const preferenceChanges = useRef<Partial<typeof preferences>>({});
  const [preferenceWritable, setPreferenceWritable] = useState(false);
  const [preferenceNote, setPreferenceNote] = useState("");
  const [loopGroup, setLoopGroup] = useState<number | null>(null);
  const [view, setView] = useState<CameraPreset>(() => openingView(formula));
  const [routeNotice, setRouteNotice] = useState(
    retired
      ? "已切换至 AXIS 数字展厅，原有个人记录已完整保留。"
      : missing
        ? "未检索到该编号，已为你展示默认展品。"
        : "",
  );

  const dialog = useRef<HTMLDivElement>(null);
  const speedAnchor = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const drawerRef = useRef(drawer);
  drawerRef.current = drawer;
  const queryRef = useRef(query);
  queryRef.current = query;

  const source = personal ? restore.source : formula;
  const total = source?.steps.length ?? 0;
  const demonstrationAvailable = personal
    ? !!restore.source
    : isDemonstrationAvailable(formula.id);
  const canOperate = demonstrationAvailable && status.ready;
  const currentGroup =
    source?.steps[Math.min(status.active, Math.max(0, total - 1))]?.group ?? 0;

  // Synchronize document theme attribute and browser chrome theme-color
  useEffect(() => {
    document.documentElement.dataset.theme = visual.theme;
    const meta = document.querySelector<HTMLMetaElement>(
      'meta[name="theme-color"]',
    );
    if (meta) {
      meta.content = visual.theme === "dark" ? "#07090d" : "#e7edf4";
    }
    saveVisualPreferences(visual);
  }, [visual]);

  const toggleEdition = () => {
    setVisual((cur) => ({
      ...cur,
      edition: (cur.edition === "mercury" ? "atelier" : "mercury") as StageEdition,
    }));
  };

  const toggleTheme = () => {
    setVisual((cur) => ({
      ...cur,
      theme: (cur.theme === "dark" ? "light" : "dark") as ThemeMode,
    }));
  };

  const updateStatus = useCallback((value: DemonstratorStatus) => {
    setStatus((current) =>
      current.ready === value.ready &&
      current.playing === value.playing &&
      current.completed === value.completed &&
      current.active === value.active &&
      current.phase === value.phase &&
      current.instruction === value.instruction &&
      current.finger === value.finger &&
      current.error === value.error
        ? current
        : value,
    );
  }, []);

  const openDrawer = (kind: "list" | "details") => {
    opener.current = document.activeElement as HTMLElement;
    setSpeedOpen(false);
    setDrawer(kind);
  };

  const closeDrawer = useCallback(() => setDrawer(null), []);

  const choose = useCallback(
    (item: CFOPCase, variant?: number) => {
      const selectedVariant =
        variant ??
        getCaseFormulas(item.id).find((rec) => isDemonstrationAvailable(rec.id))
          ?.variant ??
        0;
      stage.current?.pause();
      setLoopGroup(null);
      setDrawer(null);
      setSpeedOpen(false);
      setRouteNotice("");
      if (formula.case.id !== item.id || formula.variant !== selectedVariant) {
        navigate(formulaHref(item.id, selectedVariant));
      }
    },
    [formula],
  );

  const onFilter = useCallback((item: CFOPStage) => {
    setFilter(item);
    setQuery("");
  }, []);

  // Load persisted playback preferences safely (compatible with U8/U9/U10 schema)
  useEffect(() => {
    let active = true;
    void readDemoPreferences()
      .then((value) => {
        if (!active) return;
        if (value) {
          const merged = { ...value, ...preferenceChanges.current };
          setPreferences(merged);
          setPreferenceWritable(true);
          if (Object.keys(preferenceChanges.current).length) {
            void saveDemoPreferences(merged).catch(() => {
              if (active) setPreferenceNote("偏好已生效，但未能写入本机存储。");
            });
          }
        } else {
          setPreferenceNote("检测到不同版本偏好记录，本次调整仅在当前会话生效。");
        }
      })
      .catch(() => {
        if (active) setPreferenceNote("暂时无法读取本地偏好，展台仍可正常运行。");
      });
    return () => {
      active = false;
    };
  }, []);

  const savePreferences = (change: Partial<typeof preferences>) => {
    preferenceChanges.current = { ...preferenceChanges.current, ...change };
    const next = { ...preferences, ...change };
    setPreferences(next);
    if (preferenceWritable) {
      void saveDemoPreferences(next).catch(() =>
        setPreferenceNote("偏好已生效，但未能写入本机存储。"),
      );
    }
  };

  useEffect(() => {
    setLoopGroup(null);
    setDrawer(null);
    setSpeedOpen(false);
    setFilter(formula.case.stage);
    const startView = openingView(formula);
    setView(startView);
    const selected = formula.case;
    const search = queryRef.current.trim().toLowerCase();
    if (
      search &&
      !`${selected.stage} ${String(selected.sourceNumber).padStart(2, "0")} ${selected.sourceNumber} ${selected.name} ${selected.category} ${selected.algorithm} ${selected.recognition}`
        .toLowerCase()
        .includes(search)
    ) {
      setQuery("");
    }
    if (!personal) {
      document.title = `${formula.case.stage} ${String(formula.case.sourceNumber).padStart(2, "0")} · AXIS Exhibition`;
    }
  }, [formula, personal]);

  useEffect(() => {
    if (retired || missing) navigate("/library", true);
  }, [retired, missing]);

  // Mobile lifecycle hooks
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

  // Modal focus trap & Esc dismissal for Catalogue / Curator Drawers
  useEffect(() => {
    if (!drawer) return;
    const frame = requestAnimationFrame(() =>
      dialog.current
        ?.querySelector<HTMLElement>('button, input, [tabindex="0"]')
        ?.focus(),
    );
    const keyboard = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setDrawer(null);
      }
      if (event.key !== "Tab" || !dialog.current) return;
      const items = [
        ...dialog.current.querySelectorAll<HTMLElement>(
          'button:not(:disabled), a, input, select, [tabindex="0"]',
        ),
      ];
      const first = items[0];
      const last = items.at(-1);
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
  }, [drawer]);

  // Outside-click & Esc dismissal for Speed Popover
  useEffect(() => {
    if (!speedOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (
        speedAnchor.current &&
        !speedAnchor.current.contains(event.target as Node)
      ) {
        setSpeedOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setSpeedOpen(false);
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [speedOpen]);

  // Zero-animation-tax stage keyboard controls (Space / Left / Right)
  useEffect(() => {
    if (drawer || restore.capturing) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        ["INPUT", "TEXTAREA", "SELECT", "BUTTON", "A"].includes(target.tagName)
      ) {
        return;
      }
      if (!canOperate || (personal && total === 0)) return;
      if (event.code === "Space") {
        event.preventDefault();
        if (status.playing) stage.current?.pause();
        else stage.current?.play();
      } else if (event.key === "ArrowLeft" && status.completed > 0) {
        event.preventDefault();
        stage.current?.seek(Math.max(0, status.completed - 1));
      } else if (event.key === "ArrowRight" && status.completed < total) {
        event.preventDefault();
        stage.current?.seek(Math.min(total, status.completed + 1));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [drawer, restore.capturing, canOperate, personal, total, status.playing, status.completed]);

  useEffect(() => {
    stage.current?.pause();
    setLoopGroup(null);
    setDrawer(null);
    setSpeedOpen(false);
    if (!personal) flow.closeCapture();
    if (personal) document.title = "个人魔方复原 · AXIS Exhibition";
  }, [personal, flow]);

  const modeTo = (own: boolean) => {
    stage.current?.pause();
    navigate(own ? "/solve" : formulaHref(formula.case.id, formula.variant));
  };

  const activeSpeedLabel =
    SPEED_OPTIONS.find((opt) => opt.value === preferences.speed)?.code ?? "1×";

  const variants = !personal ? getCaseFormulas(formula.case.id) : [];

  return (
    <div
      className={`u11-app ${personal ? "is-personal" : ""}`}
      data-theme={visual.theme}
      data-edition={visual.edition}
    >
      <div className="u11-atmosphere" aria-hidden="true" />

      {/* 100svh Full-Bleed 3D Sculptural Stage */}
      <main className="u11-stage-layer" aria-label="AXIS 机械雕塑三维展台">
        <TeachingStage
          ref={stage}
          formula={formula}
          personal={personal}
          restore={restore.source}
          edition={visual.edition}
          theme={visual.theme}
          onView={setView}
          speed={preferences.speed}
          ghostHands={preferences.ghostHands}
          loopGroup={loopGroup}
          onStatus={updateStatus}
        />
      </main>

      {/* Edge-Floating Liquid Glass Chrome */}
      <div className="u11-chrome">
        {/* Top Floating Bar */}
        <header className="u11-topbar">
          <div className="u11-topbar-left">
            <a
              href="/"
              className="lg-pill u11-brand-pill"
              onPointerMove={trackGlassSheen}
              onClick={(event) => {
                event.preventDefault();
                choose(CFOP_CASES[0]);
              }}
              aria-label="AXIS 数字展厅首页"
            >
              <AxisMark className="u11-brand-mark" />
              <span className="u11-brand-word">AXIS</span>
              <span className="u11-brand-sub">KINETIC GALLERY</span>
            </a>
          </div>

          <div className="u11-topbar-center">
            <nav
              className="lg-group u11-mode-tabs u11-interactive"
              aria-label="展厅模式"
              onPointerMove={trackGlassSheen}
              style={{ "--seg-index": personal ? 1 : 0 } as CSSProperties}
            >
              <span className="u11-mode-lens" aria-hidden="true" />
              <button
                type="button"
                aria-pressed={!personal}
                onClick={() => modeTo(false)}
              >
                展品库
              </button>
              <button
                type="button"
                aria-pressed={personal}
                onClick={() => modeTo(true)}
              >
                个人复原
              </button>
            </nav>
          </div>

          <div className="u11-topbar-right">
            <div
              className="lg-group u11-interactive"
              role="group"
              aria-label="材质与界面外观"
              onPointerMove={trackGlassSheen}
            >
              <button
                type="button"
                className="lg-group-item"
                onClick={toggleEdition}
                aria-label={
                  visual.edition === "mercury"
                    ? "当前为液态汞银版，点击切换精工瓷釉版"
                    : "当前为精工瓷釉版，点击切换液态汞银版"
                }
                title="切换 3D 策展材质（液态汞银 / 精工瓷釉）"
              >
                <span
                  className={`u11-edition-dot ${visual.edition === "atelier" ? "is-atelier" : ""}`}
                  aria-hidden="true"
                />
                <span className="u11-edition-label">
                  {visual.edition === "mercury" ? "液态汞银" : "精工瓷釉"}
                </span>
              </button>
              <span className="lg-group-divider" aria-hidden="true" />
              <button
                type="button"
                className="lg-group-item"
                onClick={toggleTheme}
                aria-label={
                  visual.theme === "dark"
                    ? "切换至冷白冰川浅色态"
                    : "切换至黑曜石深色态"
                }
                title={visual.theme === "dark" ? "冷白浅色态" : "黑曜石深色态"}
              >
                {visual.theme === "dark" ? (
                  <Sun size={15} />
                ) : (
                  <Moon size={15} />
                )}
              </button>
              {!personal && (
                <>
                  <span className="lg-group-divider" aria-hidden="true" />
                  <button
                    type="button"
                    className="lg-group-item"
                    onClick={() => openDrawer("details")}
                    aria-label="查看构型档案与原表注记"
                    title="构型档案与原表注记"
                  >
                    <BookOpen size={15} />
                  </button>
                </>
              )}
            </div>
          </div>
        </header>

        {/* Middle Band: Editorial Specimen Corner & Stage Optical Controls */}
        <div className="u11-middle">
          {personal ? (
            <div className="u11-corner-meta">
              <div className="u11-kicker-row">
                <span className="u11-kicker">YOUR CUBE · LOCAL SOLVER</span>
                {restore.source && (
                  <span className="u11-live-badge">
                    <span
                      className={`u11-live-dot ${status.playing ? "is-playing" : ""}`}
                    />
                    {status.playing ? "RUNNING" : status.phase}
                  </span>
                )}
              </div>
              <h1 className="u11-exhibit-title">个人魔方复原</h1>
              <div className="u11-corner-actions">
                <button
                  type="button"
                  className="lg-pill"
                  onPointerMove={trackGlassSheen}
                  onClick={() => {
                    stage.current?.pause();
                    flow.openCapture();
                  }}
                >
                  <Camera size={15} />
                  <span>{recovery ? "重新录入" : "拍摄 / 导入六面"}</span>
                </button>
                <button
                  type="button"
                  className="lg-pill"
                  onPointerMove={trackGlassSheen}
                  onClick={() => importFile.current?.click()}
                >
                  <FolderOpen size={15} />
                  <span>导入局面</span>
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
            <div className="u11-corner-meta">
              <div className="u11-kicker-row">
                <span className="u11-kicker">
                  {formula.case.stage} ·{" "}
                  {String(formula.case.sourceNumber).padStart(2, "0")}
                </span>
                <span className="u11-live-badge">
                  <span
                    className={`u11-live-dot ${status.playing ? "is-playing" : ""}`}
                  />
                  {status.playing
                    ? status.finger || "PLAYING"
                    : status.completed === total && total > 0
                      ? "COMPLETE"
                      : visual.edition === "mercury"
                        ? "MERCURY"
                        : "ATELIER"}
                </span>
              </div>
              <h1 className="u11-exhibit-title">{formula.case.name}</h1>
              <div className="u11-corner-actions">
                <button
                  type="button"
                  className="lg-pill"
                  onPointerMove={trackGlassSheen}
                  onClick={() => openDrawer("list")}
                >
                  <Layers3 size={15} />
                  <span>档案目录</span>
                  <ChevronDown size={14} />
                </button>
                <button
                  type="button"
                  className="lg-pill u11-specimen-pill"
                  onPointerMove={trackGlassSheen}
                  onClick={() => openDrawer("details")}
                  aria-label="查看构型识别图与原表注记"
                >
                  <CFOPDiagram example={formula.case} />
                  <span>构型注记</span>
                </button>
              </div>
            </div>
          )}

          {/* Stage Camera & Optical Glass Hand Shared Capsule */}
          <div className="u11-stage-tools">
            <div
              className="lg-group u11-interactive"
              role="group"
              aria-label="三维视角与光学透视"
              onPointerMove={trackGlassSheen}
            >
              <button
                type="button"
                className="lg-group-item"
                aria-label="切换观察机位"
                onClick={() => {
                  const next: CameraPreset =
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
                <span>{VIEW_LABELS[view]}</span>
              </button>
              <span className="lg-group-divider" aria-hidden="true" />
              <button
                type="button"
                className={`lg-group-item ${preferences.ghostHands ? "is-active" : ""}`}
                aria-pressed={preferences.ghostHands}
                onClick={() =>
                  savePreferences({ ghostHands: !preferences.ghostHands })
                }
              >
                <Sparkles size={14} />
                <span>晶透手</span>
              </button>
              <span className="lg-group-divider" aria-hidden="true" />
              <button
                type="button"
                className="lg-group-item"
                aria-label="复位视角"
                title="复位当前机位"
                onClick={() => stage.current?.resetView()}
              >
                <RotateCcw size={15} />
              </button>
            </div>
            <span className="u11-stage-hint">
              {status.playing
                ? "KINETIC SEQUENCE ACTIVE"
                : "DRAG TO ORBIT · SCROLL TO ZOOM"}
            </span>
          </div>
        </div>

        {/* Bottom Floating Dock */}
        <section className="u11-dock" aria-label="序列与演出控制">
          {/* Single-row Frosted Formula Capsule */}
          {(!personal || restore.source || restore.notice || restore.error) && (
            <div className="u11-formula-bar u11-interactive">
              {variants.length > 1 && (
                <div className="u11-formula-variants" role="group" aria-label="公式变式">
                  {variants.map((record) => (
                    <button
                      type="button"
                      key={record.id}
                      aria-pressed={formula.id === record.id}
                      onClick={() => choose(record.case, record.variant)}
                    >
                      {record.variant === 0 ? "主式" : `变式 ${record.variant}`}
                    </button>
                  ))}
                </div>
              )}

              <div className="u11-formula-scroll">
                {personal ? (
                  <div className="u11-solve-bar">
                    {restore.source ? (
                      <>
                        <div className="u11-solve-phases">
                          {restore.source.groups
                            .filter((g) => g.end > g.start)
                            .map((g) => (
                              <button
                                type="button"
                                key={g.index}
                                disabled={!canOperate || total === 0}
                                aria-pressed={currentGroup === g.index}
                                onClick={() => {
                                  setLoopGroup(null);
                                  stage.current?.seek(g.start);
                                }}
                              >
                                {RESTORE_PHASE_NAMES[g.text] ?? g.text}
                              </button>
                            ))}
                          <button
                            type="button"
                            onClick={() =>
                              exportSession(restore.source!.session)
                            }
                          >
                            导出局面
                          </button>
                        </div>
                        <div className="u11-solve-tokens" aria-label="复原序列">
                          {restore.source.steps.map((s, i) => (
                            <button
                              type="button"
                              key={i}
                              disabled={!canOperate || total === 0}
                              aria-label={`定位到第 ${i + 1} 步 ${showNotation(s.move.notation)}`}
                              aria-current={
                                status.active === i ? "step" : undefined
                              }
                              className={i < status.completed ? "is-done" : ""}
                              onClick={() => {
                                setLoopGroup(null);
                                stage.current?.seek(i);
                              }}
                            >
                              {showNotation(s.move.notation)}
                            </button>
                          ))}
                        </div>
                        {total === 0 && (
                          <span className="u11-kicker">已处于还原终态</span>
                        )}
                      </>
                    ) : null}
                    {restore.notice && (
                      <span className="u11-kicker" role="status">
                        {restore.notice}
                      </span>
                    )}
                    {restore.error && !restore.capturing && (
                      <span className="u11-kicker" role="alert">
                        {restore.error}
                      </span>
                    )}
                  </div>
                ) : (
                  <SourceAlgorithm
                    formula={formula}
                    active={status.active}
                    completed={status.completed}
                    loopGroup={loopGroup}
                    playable={canOperate}
                    onSeek={(step) => {
                      setLoopGroup(null);
                      stage.current?.seek(step);
                    }}
                  />
                )}
              </div>
            </div>
          )}

          {/* Primary Transport & Options Shared Capsules (>= 10px safe separation) */}
          <div className="u11-dock-row">
            <div
              className="lg-group u11-transport-group u11-interactive"
              role="group"
              aria-label="播放控制"
              onPointerMove={trackGlassSheen}
            >
              <button
                type="button"
                className="lg-group-item"
                onClick={() =>
                  stage.current?.seek(Math.max(0, status.completed - 1))
                }
                disabled={!canOperate || status.completed === 0}
                aria-label="上一步"
              >
                <SkipBack size={17} />
              </button>

              <button
                type="button"
                className="lg-metal-btn"
                disabled={!canOperate || (personal && total === 0)}
                aria-label={
                  personal && !restore.source
                    ? motionFailed
                      ? "复原演出暂不可用"
                      : "请先录入六面"
                    : !demonstrationAvailable
                      ? "校准中"
                      : status.playing
                        ? "暂停演出"
                        : status.completed === total
                          ? "重新播放"
                          : "播放演出"
                }
                onClick={() => {
                  if (status.playing) stage.current?.pause();
                  else stage.current?.play();
                }}
              >
                {status.playing ? (
                  <Pause size={17} fill="currentColor" />
                ) : (
                  <Play size={17} fill="currentColor" />
                )}
                <span>
                  {personal && !restore.source
                    ? motionFailed
                      ? "待重试"
                      : "待录入"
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
                type="button"
                className="lg-group-item"
                onClick={() =>
                  stage.current?.seek(Math.min(total, status.completed + 1))
                }
                disabled={!canOperate || status.completed === total}
                aria-label="下一步"
              >
                <SkipForward size={17} />
              </button>
            </div>

            <div
              className="lg-group u11-options-group u11-interactive"
              role="group"
              aria-label="速度与循环选项"
              onPointerMove={trackGlassSheen}
            >
              {/* Concentric Liquid Glass Speed Popover */}
              <div className="u11-popover-anchor" ref={speedAnchor}>
                <button
                  type="button"
                  className={`lg-group-item ${speedOpen ? "is-active" : ""}`}
                  disabled={!demonstrationAvailable}
                  aria-haspopup="menu"
                  aria-expanded={speedOpen}
                  aria-label={`演出倍速，当前 ${activeSpeedLabel}`}
                  onClick={() => setSpeedOpen((open) => !open)}
                >
                  <span>{activeSpeedLabel}</span>
                  <ChevronDown size={13} />
                </button>
                {speedOpen && (
                  <div
                    className="lg-popover u11-speed-popover"
                    role="menu"
                    aria-label="选择演出倍速"
                  >
                    {SPEED_OPTIONS.map((opt) => (
                      <button
                        type="button"
                        key={opt.value}
                        role="menuitemradio"
                        aria-checked={preferences.speed === opt.value}
                        className="u11-popover-item"
                        onClick={() => {
                          savePreferences({ speed: opt.value });
                          setSpeedOpen(false);
                        }}
                      >
                        <span>{opt.label}</span>
                        <span>{opt.code}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <span className="lg-group-divider" aria-hidden="true" />

              <button
                type="button"
                className={`lg-group-item ${loopGroup !== null ? "is-active" : ""}`}
                disabled={!canOperate || (personal && total === 0)}
                aria-pressed={loopGroup !== null}
                aria-label={
                  loopGroup !== null ? "取消动作组循环" : "循环当前动作组"
                }
                onClick={() =>
                  setLoopGroup(loopGroup === null ? currentGroup : null)
                }
              >
                <Repeat2 size={15} />
                <span>
                  {loopGroup === null ? "循环组" : `第 ${loopGroup + 1} 组`}
                </span>
              </button>

              <span className="lg-group-divider" aria-hidden="true" />

              <span className="u11-step-counter" aria-label="步骤进度">
                {(demonstrationAvailable ? status.completed : 0)
                  .toString()
                  .padStart(2, "0")}{" "}
                <i>/ {total.toString().padStart(2, "0")}</i>
              </span>
            </div>
          </div>
        </section>
      </div>

      {/* Lightweight Toast / Status Notice */}
      {(routeNotice || preferenceNote) && (
        <div className="lg-pill u11-floating-notice" role="status">
          <span>{routeNotice || preferenceNote}</span>
          <button
            type="button"
            aria-label="关闭提示"
            onClick={() => {
              setRouteNotice("");
              setPreferenceNote("");
            }}
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Stage Render Error Fallback */}
      {status.error && (
        <div className="lg-overlay u11-center-card" role="alert">
          <span className="u11-kicker">STAGE NOTICE</span>
          <h2>三维画面暂时不可用</h2>
          <p>{status.error}</p>
          <div className="u11-center-actions">
            <button
              type="button"
              className="lg-metal-btn"
              onClick={() => openDrawer("details")}
            >
              查看构型图与原表
            </button>
          </div>
        </div>
      )}

      {/* /solve Showcase Empty / Recovery Concentric Card */}
      {personal && !restore.source && !status.error && (
        <div className="lg-overlay u11-center-card">
          {motionFailed && recovery ? (
            <>
              <span className="u11-kicker">SESSION RETAINED</span>
              <h2>复原演出暂时未能就绪</h2>
              <p role="alert">
                你的六面颜色与求解步骤已完整保留，可直接重试生成或导出局面文件。
              </p>
              <div className="u11-center-actions">
                <button
                  type="button"
                  className="lg-metal-btn"
                  onClick={flow.retryMotion}
                >
                  重试演出
                </button>
                <button
                  type="button"
                  className="lg-pill"
                  onPointerMove={trackGlassSheen}
                  onClick={() => exportSession(recovery)}
                >
                  导出局面
                </button>
              </div>
            </>
          ) : (
            <>
              <span className="u11-kicker">PERSONAL RESTORE</span>
              <h2>录入你的三阶魔方</h2>
              <p>
                拍摄或导入六面照片，逐格核对准确配色后，即可在液态金属展台上观看双手机械完整复原。
              </p>
              <div className="u11-center-actions">
                <button
                  type="button"
                  className="lg-metal-btn"
                  onClick={flow.openCapture}
                >
                  <Camera size={16} />
                  <span>拍摄 / 导入六面</span>
                </button>
              </div>
              <small>全部图像识别均在浏览器本机完成，不上传云端。</small>
            </>
          )}
        </div>
      )}

      {/* On-Demand Concentric Tier 4 Floating Drawers */}
      {!personal && drawer && (
        <div className={`u11-modal-root ${drawer === "list" ? "is-left" : ""}`}>
          <button
            type="button"
            className="u11-scrim"
            tabIndex={-1}
            onClick={closeDrawer}
            aria-label="关闭浮层"
          />
          <div
            ref={dialog}
            className="lg-overlay u11-drawer-panel"
            role="dialog"
            aria-modal="true"
            aria-label={
              drawer === "list" ? "机械指法档案目录" : "构型档案与原表注记"
            }
          >
            {drawer === "list" ? (
              <CatalogueOverlay
                filter={filter}
                query={query}
                selectedCaseId={formula.case.id}
                onFilter={onFilter}
                onQuery={setQuery}
                onChoose={choose}
                onClose={closeDrawer}
              />
            ) : (
              <CuratorDrawer formula={formula} onClose={closeDrawer} />
            )}
          </div>
        </div>
      )}

      {/* /solve Six-Face Capture & Verification Modal */}
      {personal && restore.capturing && (
        <div
          className="solve-capture-modal"
          role="dialog"
          aria-modal="true"
          aria-label="录入我的魔方"
        >
          <SolveCapture
            onImport={(file) => flow.importSession(file)}
            onRestart={flow.inputChanged}
            onClose={flow.closeCapture}
            onChange={flow.inputChanged}
            onAccept={(state, palette) => void flow.submit(state, palette)}
            busy={restore.busy}
            externalError={restore.error}
            onCancelSolve={flow.cancel}
          />
        </div>
      )}
    </div>
  );
}
