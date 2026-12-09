import { openingView } from "../wuji-exhibition-u8-r1/opening-view";
import { useCallback, useEffect, useRef, useState } from "react";
import { Moon, Pause, Play, Repeat2, RotateCcw, SkipBack, SkipForward, Sun, X } from "lucide-react";
import { CFOP_CASES, type CFOPCase, type CFOPStage } from "../learning/cfop-library";
import { navigate, navigationDepth } from "../site/router";
import { minimizeAndroidApp, subscribeToAndroidBack, subscribeToAppState } from "../platform/lifecycle";
import { getCaseFormulas } from "../demonstrator/catalog";
import { isDemonstrationAvailable } from "../wuji-exhibition-u8-r1/availability";
import { formulaHref, useFormulaRoute } from "../wuji-exhibition-u8-r1/routes";
import { DEFAULT_PREFERENCES, readDemoPreferences, saveDemoPreferences } from "../wuji-exhibition-u8-r1/preferences";
import TeachingStage from "./TeachingStage";
import { SourceAlgorithm } from "../wuji-exhibition-u8-r1/SourceAlgorithm";
import type { DemonstratorHandle, DemonstratorStatus } from "../demonstrator/types";
import "../style.css";
import "../wuji-exhibition-u8-r1/solve.css";
import "../wuji-exhibition-u9-r1/mobile-capture.css";
import "./liquid-glass.css";
import "./exhibition.css";
import { CatalogueOverlay } from "./CatalogueOverlay";
import { CuratorDrawer } from "./CuratorDrawer";
import { curatorCopy, speedText } from "./curator-copy";
import type { Edition, GalleryTheme } from "./materials";
import { useRestore } from "../wuji-solve-u9-r1/use-restore";
import { SolveCapture } from "../wuji-solve-v1/Capture";
import { exportSession } from "../core/session";

const EMPTY_STATUS: DemonstratorStatus = {
  ready: false,
  playing: false,
  completed: 0,
  active: 0,
  phase: "准备",
  instruction: "正在布置展台",
  finger: "",
};
const restorePhaseNames: Record<string, string> = { cross: "十字", f2l: "前两层", oll: "顶面定向", pll: "顶层换位" };
const showNotation = (text: string) => text.replaceAll("'", "′");
const focusable = 'button:not(:disabled):not([tabindex="-1"]), a[href], input, select, [tabindex="0"]';

function readLook(): { theme: GalleryTheme; edition: Edition } {
  try {
    const parsed = JSON.parse(sessionStorage.getItem("axis.u11.look") ?? "") as { theme?: string; edition?: string };
    return {
      theme: parsed.theme === "glacier" ? "glacier" : "obsidian",
      edition: parsed.edition === "atelier" ? "atelier" : "mercury",
    };
  } catch {
    return { theme: "obsidian", edition: "mercury" };
  }
}

function useMedia(query: string) {
  const [matches, setMatches] = useState(() => typeof matchMedia === "function" && matchMedia(query).matches);
  useEffect(() => {
    const media = matchMedia(query);
    const update = () => setMatches(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, [query]);
  return matches;
}

export default function ExhibitionApp() {
  const { formula, retired, missing, personal } = useFormulaRoute();
  const { flow, state: restore } = useRestore();
  const importFile = useRef<HTMLInputElement>(null);
  const recovery = restore.recovery;
  const motionFailed = personal && !restore.source && !!recovery && restore.motionFailed;
  const stage = useRef<DemonstratorHandle>(null);
  const root = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const speedDialog = useRef<HTMLDivElement>(null);
  const speedButton = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const [status, setStatus] = useState(EMPTY_STATUS);
  const [filter, setFilter] = useState<CFOPStage>(formula.case.stage);
  const [query, setQuery] = useState("");
  const [panel, setPanel] = useState<"catalogue" | "curator" | null>(null);
  const [speedOpen, setSpeedOpen] = useState(false);
  const [preferences, setPreferences] = useState(DEFAULT_PREFERENCES);
  const preferenceChanges = useRef<Partial<typeof preferences>>({});
  const [preferenceWritable, setPreferenceWritable] = useState(false);
  const [preferenceNote, setPreferenceNote] = useState("");
  const [loopGroup, setLoopGroup] = useState<number | null>(null);
  const [look, setLook] = useState(readLook);
  const [view, setView] = useState<"solver" | "side" | "back">(() => openingView(formula));
  const [routeNotice, setRouteNotice] = useState(
    retired ? "当前版本聚焦 CFOP 指法演示，原有记录已保留。" : missing ? "没有找到这个公式，已打开展品目录。" : "",
  );
  const reducedTransparency = useMedia("(prefers-reduced-transparency: reduce)");
  const panelRef = useRef(panel);
  panelRef.current = panel;
  const speedRef = useRef(speedOpen);
  speedRef.current = speedOpen;
  const queryRef = useRef(query);
  queryRef.current = query;
  const source = personal ? restore.source : formula;
  const total = source?.steps.length ?? 0;
  const demonstrationAvailable = personal ? !!restore.source : isDemonstrationAvailable(formula.id);
  const canOperate = demonstrationAvailable && status.ready;
  const currentGroup = source?.steps[Math.min(status.active, total - 1)]?.group ?? 0;
  const updateStatus = useCallback((value: DemonstratorStatus) => {
    setStatus((current) => current.ready === value.ready &&
      current.playing === value.playing && current.completed === value.completed &&
      current.active === value.active && current.phase === value.phase &&
      current.instruction === value.instruction && current.finger === value.finger &&
      current.error === value.error ? current : value);
  }, []);
  const openPanel = (kind: "catalogue" | "curator") => {
    opener.current = document.activeElement as HTMLElement;
    setSpeedOpen(false);
    setPanel(kind);
  };
  const choose = useCallback((item: CFOPCase, variant?: number) => {
    const selectedVariant = variant ?? getCaseFormulas(item.id).find((record) => isDemonstrationAvailable(record.id))?.variant ?? 0;
    stage.current?.pause();
    setLoopGroup(null);
    setPanel(null);
    setRouteNotice("");
    if (formula.case.id !== item.id || formula.variant !== selectedVariant) navigate(formulaHref(item.id, selectedVariant));
  }, [formula]);
  const saveLook = (change: Partial<typeof look>) => {
    const next = { ...look, ...change };
    setLook(next);
    try { sessionStorage.setItem("axis.u11.look", JSON.stringify(next)); } catch { /* the look still applies this visit */ }
  };
  const savePreferences = (change: Partial<typeof preferences>) => {
    preferenceChanges.current = { ...preferenceChanges.current, ...change };
    const next = { ...preferences, ...change };
    setPreferences(next);
    if (preferenceWritable) {
      void saveDemoPreferences(next).catch(() => setPreferenceNote("当前设置已生效，但未能保存到设备。"));
    }
  };
  const setViewMode = (next: "solver" | "side" | "back") => {
    setView(next);
    stage.current?.setView(next);
  };

  useEffect(() => {
    const host = root.current;
    if (!host) return;
    const move = (event: PointerEvent) => {
      const spot = (event.target as HTMLElement | null)?.closest?.(".lg-spot");
      if (!(spot instanceof HTMLElement)) return;
      const rect = spot.getBoundingClientRect();
      spot.style.setProperty("--gx", `${event.clientX - rect.left}px`);
      spot.style.setProperty("--gy", `${event.clientY - rect.top}px`);
    };
    host.addEventListener("pointermove", move);
    return () => host.removeEventListener("pointermove", move);
  }, []);
  useEffect(() => {
    let active = true;
    void readDemoPreferences().then((value) => {
      if (!active) return;
      if (value) {
        const merged = { ...value, ...preferenceChanges.current };
        setPreferences(merged);
        setPreferenceWritable(true);
        if (Object.keys(preferenceChanges.current).length) {
          void saveDemoPreferences(merged).catch(() => {
            if (active) setPreferenceNote("当前设置已生效，但未能保存到设备。");
          });
        }
      } else setPreferenceNote("已保存的偏好版本不同，本次设置仅在当前打开期间生效。");
    }).catch(() => {
      if (active) setPreferenceNote("暂时无法读取偏好，本次仍可正常演示。");
    });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    setLoopGroup(null);
    setPanel(null);
    setFilter(formula.case.stage);
    const startView = openingView(formula);
    setView(startView);
    const selected = formula.case;
    const search = queryRef.current.trim().toLowerCase();
    if (search && !`${selected.stage} ${String(selected.sourceNumber).padStart(2, "0")} ${selected.sourceNumber} ${selected.name} ${selected.category} ${selected.algorithm} ${selected.recognition}`.toLowerCase().includes(search)) setQuery("");
    if (!personal) document.title = `${formula.case.stage} ${String(formula.case.sourceNumber).padStart(2, "0")} · AXIS 展厅`;
  }, [formula, personal]);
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
      if (speedRef.current) setSpeedOpen(false);
      else if (panelRef.current) setPanel(null);
      else if (navigationDepth() > 0) history.back();
      else void minimizeAndroidApp();
    }).then(keep);
    return () => {
      active = false;
      subscriptions.forEach((unsubscribe) => unsubscribe());
    };
  }, []);
  useEffect(() => {
    if (!panel) return;
    const node = dialog.current;
    const frame = requestAnimationFrame(() => node?.querySelector<HTMLElement>("[data-autofocus], " + focusable)?.focus());
    const keyboard = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (speedRef.current) setSpeedOpen(false);
        else setPanel(null);
        return;
      }
      if (event.key !== "Tab" || !node) return;
      const items = [...node.querySelectorAll<HTMLElement>(focusable)];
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
  }, [panel]);
  useEffect(() => {
    if (!speedOpen) return;
    const frame = requestAnimationFrame(() => speedDialog.current?.querySelector<HTMLElement>("button")?.focus());
    const keyboard = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setSpeedOpen(false);
        speedButton.current?.focus();
      }
    };
    document.addEventListener("keydown", keyboard);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("keydown", keyboard);
    };
  }, [speedOpen]);
  useEffect(() => {
    stage.current?.pause();
    setLoopGroup(null);
    setPanel(null);
    if (!personal) flow.closeCapture();
    if (personal) document.title = "个人复原 · AXIS 展厅";
  }, [personal, flow]);
  useEffect(() => {
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", look.theme === "glacier" ? "#e6edf4" : "#07080c");
  }, [look.theme]);

  const modeTo = (own: boolean) => {
    stage.current?.pause();
    navigate(own ? "/solve" : formulaHref(formula.case.id, formula.variant));
  };
  const playLabel = personal && !restore.source
    ? (motionFailed ? curatorCopy.waitingRetry : curatorCopy.waitingCapture)
    : !demonstrationAvailable ? curatorCopy.calibrating
      : status.playing ? curatorCopy.pause
        : status.completed === total ? curatorCopy.replay : curatorCopy.play;
  const notice = routeNotice || preferenceNote;
  const variants = personal ? [] : getCaseFormulas(formula.case.id);

  return (
    <div ref={root} className="u11" data-theme={look.theme} data-edition={look.edition}>
      <svg className="u11-filters" aria-hidden="true" focusable="false">
        <filter id="u11-edge" x="-30%" y="-30%" width="160%" height="160%" colorInterpolationFilters="sRGB">
          <feTurbulence type="fractalNoise" baseFrequency="0.012" numOctaves="2" seed="4" result="n" />
          <feDisplacementMap in="SourceGraphic" in2="n" scale="6" xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </svg>
      <TeachingStage
        ref={stage}
        formula={formula}
        personal={personal}
        restore={restore.source}
        edition={look.edition}
        theme={look.theme}
        onView={setView}
        speed={preferences.speed}
        ghostHands={preferences.ghostHands}
        loopGroup={loopGroup}
        onStatus={updateStatus}
      />
      <p className="u11-sr" aria-live="polite">{status.instruction}</p>
      <header className="u11-top">
        <a href="/" className="lg-control lg-spot u11-brand" aria-label={curatorCopy.brandLabel} onClick={(event) => { event.preventDefault(); choose(CFOP_CASES[0]); }}>
          <span className="u11-mark" aria-hidden="true"><i /><i /><i /></span>
          <strong>{curatorCopy.brand}</strong>
          <small>{curatorCopy.brandSub}</small>
        </a>
        <nav className="lg-group lg-spot u11-modes" aria-label={curatorCopy.modesLabel}>
          <button aria-pressed={!personal} onClick={() => modeTo(false)}>{curatorCopy.library}</button>
          <button aria-pressed={personal} onClick={() => modeTo(true)}>{curatorCopy.solve}</button>
        </nav>
        <div className="u11-tools">
          <div className="lg-group lg-spot" role="group" aria-label={curatorCopy.editionLabel}>
            <button aria-pressed={look.edition === "mercury"} onClick={() => saveLook({ edition: "mercury" })}>{curatorCopy.mercury}</button>
            <button aria-pressed={look.edition === "atelier"} onClick={() => saveLook({ edition: "atelier" })}>{curatorCopy.atelier}</button>
          </div>
          <button className="lg-control lg-spot u11-icon" aria-label={look.theme === "obsidian" ? curatorCopy.themeToLight : curatorCopy.themeToDark} onClick={() => saveLook({ theme: look.theme === "obsidian" ? "glacier" : "obsidian" })}>
            {look.theme === "obsidian" ? <Sun size={16} /> : <Moon size={16} />}
          </button>
          {!personal && (
            <button className="lg-control lg-spot" onClick={() => openPanel("curator")}>{curatorCopy.curator}</button>
          )}
          {personal && (
            <button className="lg-control lg-spot" onClick={() => { stage.current?.pause(); flow.openCapture(); }}>{restore.source ? curatorCopy.recapture : curatorCopy.capture}</button>
          )}
        </div>
      </header>
      <div className="u11-corner">
        {personal ? (
          <>
            <span className="u11-kicker">SOLVE</span>
            <h1>{curatorCopy.solveTitle}</h1>
          </>
        ) : (
          <>
            <span className="u11-kicker">{formula.case.stage} · {String(formula.case.sourceNumber).padStart(3, "0")}</span>
            <h1>{formula.case.name}</h1>
            <button className="lg-control lg-spot" onClick={() => openPanel("catalogue")}>{curatorCopy.catalogue}</button>
          </>
        )}
      </div>
      <div className="lg-group lg-spot u11-views" role="group" aria-label={curatorCopy.viewsLabel}>
        <button aria-pressed={view === "solver"} onClick={() => setViewMode("solver")}>{curatorCopy.front}</button>
        <button aria-pressed={view === "side"} onClick={() => setViewMode("side")}>{curatorCopy.side}</button>
        <button aria-pressed={view === "back"} onClick={() => setViewMode("back")}>{curatorCopy.back}</button>
        <button
          aria-pressed={preferences.ghostHands}
          aria-label={curatorCopy.crystalLabel}
          title={reducedTransparency ? curatorCopy.crystalReduced : undefined}
          onClick={() => savePreferences({ ghostHands: !preferences.ghostHands })}
        >
          {curatorCopy.crystal}
        </button>
        <button aria-label={curatorCopy.resetView} onClick={() => stage.current?.resetView()}>
          <RotateCcw size={15} />
        </button>
      </div>
      {notice && (
        <div className="lg-card u11-notice" role="status">
          <p>{notice}</p>
          <button aria-label={curatorCopy.dismiss} onClick={() => { setRouteNotice(""); setPreferenceNote(""); }}><X size={14} /></button>
        </div>
      )}
      {status.error && (
        <div className="lg-card u11-notice u11-alert" role="alert">
          <p>{status.error}</p>
          {!personal && <button onClick={() => openPanel("curator")}>{curatorCopy.previewLink}</button>}
        </div>
      )}
      {!personal && !demonstrationAvailable && <span className="u11-badge" role="status">{curatorCopy.calibratingBadge}</span>}
      {personal && !restore.source && (
        <section className="lg-card u11-empty">
          {motionFailed && recovery ? (
            <>
              <h2>{curatorCopy.failedTitle}</h2>
              <p role="alert">{curatorCopy.failedBody}</p>
              <div className="u11-empty-actions">
                <button className="u11-solid" onClick={flow.retryMotion}>{curatorCopy.retry}</button>
                <button className="u11-solid u11-solid-quiet" onClick={() => exportSession(recovery)}>{curatorCopy.download}</button>
              </div>
            </>
          ) : (
            <>
              <span className="u11-kicker">{curatorCopy.emptyKicker}</span>
              <h2>{curatorCopy.emptyTitle}</h2>
              <p>{curatorCopy.emptyBody}</p>
              <button className="u11-solid" onClick={flow.openCapture}>{curatorCopy.emptyAction}</button>
              <small>{curatorCopy.emptyNote}</small>
            </>
          )}
        </section>
      )}
      <div className="u11-bottom">
        <div className="lg-spot u11-formula" aria-label={personal ? "复原步骤" : "原表公式"}>
          {!personal && variants.length > 1 && (
            <div className="u11-variants">
              {variants.map((record) => (
                <button
                  key={record.id}
                  aria-pressed={formula.id === record.id}
                  aria-label={`${record.label}，${isDemonstrationAvailable(record.id) ? curatorCopy.playable : curatorCopy.calibrating}`}
                  onClick={() => choose(record.case, record.variant)}
                >
                  {record.variant === 0 ? curatorCopy.primaryFormula : `${curatorCopy.alternateFormula} ${record.variant}`}
                </button>
              ))}
            </div>
          )}
          {personal ? (
            <div className="u11-solve-sequence">
              {restore.source ? (
                <>
                  <div className="solve-phases">
                    {restore.source.groups.filter((group) => group.end > group.start).map((group) => (
                      <button key={group.index} disabled={!canOperate || total === 0} aria-pressed={currentGroup === group.index} onClick={() => { setLoopGroup(null); stage.current?.seek(group.start); }}>
                        {restorePhaseNames[group.text] ?? group.text}
                      </button>
                    ))}
                    <button onClick={() => exportSession(restore.source!.session)}>{curatorCopy.download}</button>
                  </div>
                  <div className="solve-tokens" aria-label="真实解序">
                    {restore.source.steps.map((step, index) => (
                      <button key={index} disabled={!canOperate || total === 0} aria-label={`定位到复原第 ${index + 1} 个动作 ${showNotation(step.move.notation)} 前`} aria-current={status.active === index ? "step" : undefined} className={index < status.completed ? "is-done" : ""} onClick={() => { setLoopGroup(null); stage.current?.seek(index); }}>
                        {showNotation(step.move.notation)}
                      </button>
                    ))}
                  </div>
                  {total === 0 && <p>{curatorCopy.solvedCube}</p>}
                </>
              ) : <p>{motionFailed ? "当前解序可直接恢复。" : "先录入并核对六面颜色。"}</p>}
              {restore.notice && <p className="solve-record-note" role="status">{restore.notice}</p>}
              {restore.error && !restore.capturing && <p role="alert">{restore.error}</p>}
            </div>
          ) : (
            <SourceAlgorithm
              formula={formula}
              active={status.active}
              completed={status.completed}
              loopGroup={loopGroup}
              playable={canOperate}
              onSeek={(step) => { setLoopGroup(null); stage.current?.seek(step); }}
            />
          )}
        </div>
        <div className="u11-dock">
          <div className="lg-group lg-spot u11-transport" aria-label="播放">
            <button aria-label={curatorCopy.previous} disabled={!canOperate || status.completed === 0} onClick={() => stage.current?.seek(Math.max(0, status.completed - 1))}>
              <SkipBack size={18} />
            </button>
            <button className="u11-play" disabled={!canOperate || (personal && total === 0)} aria-label={playLabel} onClick={() => { if (status.playing) stage.current?.pause(); else stage.current?.play(); }}>
              {status.playing ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" />}
              <span>{playLabel}</span>
            </button>
            <button aria-label={curatorCopy.next} disabled={!canOperate || status.completed === total} onClick={() => stage.current?.seek(Math.min(total, status.completed + 1))}>
              <SkipForward size={18} />
            </button>
          </div>
          <div className="lg-group lg-spot u11-options">
            <button ref={speedButton} aria-expanded={speedOpen} aria-haspopup="dialog" disabled={!demonstrationAvailable} onClick={() => setSpeedOpen((open) => !open)}>
              {speedText(preferences.speed)}
            </button>
            <button
              aria-pressed={loopGroup !== null}
              aria-label={loopGroup !== null ? curatorCopy.loopOn : curatorCopy.loopOff}
              disabled={!canOperate || (personal && total === 0)}
              onClick={() => setLoopGroup(loopGroup === null ? currentGroup : null)}
            >
              <Repeat2 size={15} />
              <span>{loopGroup === null ? curatorCopy.loop : curatorCopy.looping}</span>
            </button>
            <span className="u11-count">{(demonstrationAvailable ? status.completed : 0).toString().padStart(2, "0")}<i>/{total.toString().padStart(2, "0")}</i></span>
          </div>
        </div>
        <span className="u11-phase">{status.finger ? `${status.finger} · ${status.phase}` : status.phase}</span>
      </div>
      {speedOpen && (
        <>
          <button className="u11-speed-scrim" tabIndex={-1} aria-label={curatorCopy.closeSpeed} onClick={() => setSpeedOpen(false)} />
          <div ref={speedDialog} className="lg-overlay u11-speed-pop" role="dialog" aria-label={curatorCopy.speedLabel}>
            {curatorCopy.speeds.map((item) => (
              <button key={item.value} className="u11-plain" aria-pressed={preferences.speed === item.value} onClick={() => { savePreferences({ speed: item.value }); setSpeedOpen(false); speedButton.current?.focus(); }}>
                {item.label}
              </button>
            ))}
          </div>
        </>
      )}
      {personal && (
        <button className="lg-control lg-spot u11-import" onClick={() => importFile.current?.click()}>{curatorCopy.importScene}</button>
      )}
      <input ref={importFile} hidden type="file" accept=".json,application/json" aria-label={curatorCopy.importFile} onChange={(event) => {
        const file = event.target.files?.[0];
        if (file) {
          stage.current?.pause();
          void flow.importSession(file);
        }
        event.target.value = "";
      }} />
      <span className="u11-hint">{status.playing ? curatorCopy.playingHint : curatorCopy.dragHint}</span>
      {panel && (
        <div ref={dialog}>
          {panel === "catalogue" ? (
            <CatalogueOverlay
              filter={filter}
              query={query}
              selectedCaseId={formula.case.id}
              onFilter={(item) => { setFilter(item); setQuery(""); }}
              onQuery={setQuery}
              onChoose={choose}
              onClose={() => setPanel(null)}
            />
          ) : (
            <CuratorDrawer formula={formula} onClose={() => setPanel(null)} />
          )}
        </div>
      )}
      {personal && restore.capturing && (
        <div className="solve-capture-modal" role="dialog" aria-modal="true" aria-label="录入我的魔方">
          <SolveCapture onImport={(file) => flow.importSession(file)} onRestart={flow.inputChanged} onClose={flow.closeCapture} onChange={flow.inputChanged} onAccept={(state, palette) => void flow.submit(state, palette)} busy={restore.busy} externalError={restore.error} onCancelSolve={flow.cancel} />
        </div>
      )}
    </div>
  );
}
