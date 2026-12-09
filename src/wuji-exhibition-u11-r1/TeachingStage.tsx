import gsap from "gsap";
import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { Group, Quaternion, Vector3 } from "three";
import { advancePlayback } from "../wuji-exhibition-u8-r1/playback-clock";
import { openingView } from "../wuji-exhibition-u8-r1/opening-view";
import { teachingWording as motionWording } from "../wuji-exhibition-u8-r1/teaching-wording";
import { DEFAULT_PALETTE, snapshots } from "../core/cube";
import type { DemonstratorHandle, FormulaRecord } from "../demonstrator/types";
import type { TeachingStageProps as BaseProps } from "../demonstrator/TeachingStage";
import type { RestoreSource } from "../wuji-solve-v1/input";
import type { FingerProgram } from "../scene/finger-program";
import { isDemonstrationAvailable } from "../wuji-exhibition-u8-r1/availability";
import {
  createApprovedProgram,
  sourceBoundary,
} from "../wuji-exhibition-u8-r1/program";
import { createLru } from "../wuji-exhibition-u10-r1/program-cache";
import { keepFrameLoop, writePoseProbe } from "./frame-budget";
import { StageView } from "./stage-view";
import type { CameraPreset, StageEdition, ThemeMode } from "./types";

export interface U11StageProps extends BaseProps {
  personal: boolean;
  restore: RestoreSource | null;
  edition: StageEdition;
  theme: ThemeMode;
  onView?: (view: CameraPreset) => void;
}

type Source = Pick<FormulaRecord, "id" | "steps" | "groups" | "initialState">;

interface Runtime extends DemonstratorHandle {
  select(
    f: FormulaRecord,
    personal: boolean,
    restore: RestoreSource | null,
  ): void;
  ghost(v: boolean): void;
  setVisuals(edition: StageEdition, theme: ThemeMode, personal: boolean): void;
  setPlaybackOptions(speed: number, loopGroup: number | null): void;
  dispose(): void;
}

const programs = createLru<FingerProgram>(12);
const settled = new Quaternion();

function approvedProgram(id: string) {
  return programs.get(id, () => createApprovedProgram(id));
}

function prefersReducedMotion(): boolean {
  return (
    typeof matchMedia === "function" &&
    matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

const fingerNames = ["", "拇指", "食指", "中指", "无名指", "小指"];
const phaseNames: Record<string, string> = {
  TRANSFER: "换握",
  CONTACT: "触达",
  TURN: "转层",
  RELEASE: "释放",
  HOLD: "稳持",
  APPROACH: "近位",
};

const TeachingStage = forwardRef<DemonstratorHandle, U11StageProps>(
  function U11GalleryStage(props, ref) {
    const host = useRef<HTMLDivElement>(null);
    const runtime = useRef<Runtime | null>(null);
    const latest = useRef(props);
    latest.current = props;
    const [ready, setReady] = useState(false);
    const [failure, setFailure] = useState("");

    useImperativeHandle(
      ref,
      () => ({
        play: () => runtime.current?.play(),
        pause: () => runtime.current?.pause(),
        seek: (i) => runtime.current?.seek(i),
        resetView: () => runtime.current?.resetView(),
        setView: (v) => runtime.current?.setView(v),
      }),
      [],
    );

    useEffect(() => {
      const element = host.current;
      if (!element) return;
      let view: StageView;
      try {
        view = new StageView(element);
        view.renderer.domElement.style.width = "100%";
        view.renderer.domElement.style.height = "100%";
      } catch {
        const error = "当前设备暂不支持三维渲染，情形图与原表资料仍可完整浏览。";
        setFailure(error);
        latest.current.onStatus({
          ready: false,
          playing: false,
          completed: 0,
          active: 0,
          phase: "三维不可用",
          finger: "",
          instruction: "",
          error,
        });
        return;
      }

      let selected: Source = latest.current.formula;
      let personal = false;
      let empty = false;
      let sourceKey = "";
      let program: FingerProgram | undefined;
      let states: string[] = [];
      let time = 0;
      let playing = false;
      let loaded = false;
      let disposed = false;
      let dirty = true;
      let parallaxSettling = false;
      let pointerDragging = false;
      let last = performance.now();
      let frameId = 0;
      let generation = 0;
      let renderCount = 0;
      let lastEmit = 0;
      let error = "";
      let viewName: CameraPreset = "solver";
      let fittedFront = false;
      let fittedLeft = false;
      let fittedForwardTop = false;
      let fittedMiddleWhole = false;
      let fittedMiddleTip = false;
      let fittedRing = false;
      let fittedLower = false;
      let fittedBack: false | "upper" | "lower" = false;
      let playbackSpeed = latest.current.speed;
      let playbackLoop: number | null = null;
      let loopCycles = 0;
      let lastDelta = 0;
      let looping = false;
      let cameraTween: gsap.core.Tween | null = null;
      let hasOpenedOnce = false;

      const cache = new Map<
        string,
        {
          key: string;
          time: number;
          view: CameraPreset;
          camera: number[];
          target: number[];
          fov: number;
          loop: number | null;
        }
      >();

      const available = () =>
        !empty && (personal || isDemonstrationAvailable(selected.id));
      const canPlay = () => loaded && !!program && !error && available();
      const currentFrame = () => program?.sample(time);

      const emit = (force = false) => {
        if (disposed || (!force && performance.now() - lastEmit < 70)) return;
        lastEmit = performance.now();
        const f = currentFrame();
        const n = selected.steps.length;
        const active = f ? Math.min(f.index, n) : 0;
        const availableNow = available();
        const ok = canPlay();
        setReady(ok);
        setFailure(error);
        const digit = f?.activeFinger;
        const side = f?.active === "left" ? "左" : "右";
        latest.current.onStatus({
          ready: ok,
          playing: ok && playing,
          completed: active,
          active,
          phase: error
            ? "暂不可播"
            : empty
              ? "等待录入"
              : !availableNow
                ? "校准中"
                : !loaded
                  ? "载入雕塑"
                  : phaseNames[f?.stage ?? ""] ?? "待命",
          instruction: empty
            ? "导入或拍摄六面，生成专属机械复原演出。"
            : !availableNow
              ? "动作资料校准中，可先查阅情形与原表。"
              : f
                ? motionWording(f.phase, program?.steps[f.index]?.move)
                : "正在初始化机械雕塑",
          finger: f?.active
            ? side +
              "手" +
              (digit
                ? fingerNames[digit]
                : f?.stage === "TURN"
                  ? "转腕"
                  : "换握")
            : "",
          ...(error ? { error } : {}),
        });
      };

      const handsVisible = (show: boolean) => {
        for (const child of view.scene.children) {
          if (
            child instanceof Group &&
            child !== view.cube.root &&
            child.name !== "u11-studio-plinth"
          ) {
            child.visible = show;
          }
        }
      };

      const computeFittedFov = () => {
        if (
          fittedFront ||
          fittedLeft ||
          fittedForwardTop ||
          fittedMiddleWhole ||
          fittedMiddleTip ||
          fittedRing ||
          fittedLower ||
          fittedBack
        ) {
          const wideThumb = program?.segments.some(
            (s) =>
              s.stage === "TURN" &&
              s.finger === 1 &&
              s.active === "right" &&
              program!.steps[s.index].move.kind === "wide" &&
              program!.steps[s.index].move.face === "F",
          );
          const [minimum, vertical, horizontal] = fittedMiddleWhole
            ? [36, 0.23, 0.29]
            : fittedMiddleTip
              ? [39, 0.291593, 0.275037]
              : fittedBack
                ? fittedBack === "upper"
                  ? [49, 0.33909, 0.388091]
                  : [46, 0.338462, 0.359714]
                : fittedLower
                  ? [44, 0.333107, 0.342451]
                  : fittedRing
                    ? [43, 0.280172, 0.331598]
                    : fittedForwardTop
                      ? [44, 0.302, 0.335]
                      : fittedLeft
                        ? [42, 0.294405, 0.321447]
                        : [47, 0.343, wideThumb ? 0.407 : 0.372];
          return Math.max(
            minimum,
            (2 *
              Math.atan(Math.max(vertical, horizontal / view.camera.aspect)) *
              180) /
              Math.PI +
              6,
          );
        }
        const distance = view.camera.position.distanceTo(view.controls.target);
        // Slightly fuller framing for full-bleed gallery stage
        return Math.max(
          34,
          (2 * Math.atan(0.29 / (2 * distance * view.camera.aspect)) * 180) /
            Math.PI,
        );
      };

      const fit = () => {
        if (
          fittedFront ||
          fittedLeft ||
          fittedForwardTop ||
          fittedMiddleWhole ||
          fittedMiddleTip ||
          fittedRing ||
          fittedLower ||
          fittedBack
        ) {
          const fov = computeFittedFov();
          if (Math.abs(fov - view.camera.fov) > 1e-6) {
            view.camera.fov = fov;
            view.camera.updateProjectionMatrix();
          }
        }
      };

      const fitNormal = () => {
        const fov = computeFittedFov();
        if (Math.abs(fov - view.camera.fov) > 1e-6) {
          view.camera.fov = fov;
          view.camera.updateProjectionMatrix();
        }
      };

      const stopCameraTween = () => {
        if (cameraTween) {
          cameraTween.kill();
          cameraTween = null;
        }
      };

      const applyView = (name: CameraPreset, animate = false) => {
        stopCameraTween();
        viewName = name;
        fittedFront = false;
        fittedLeft = false;
        fittedForwardTop = false;
        fittedMiddleWhole = false;
        fittedMiddleTip = false;
        fittedRing = false;
        fittedLower = false;
        fittedBack = false;

        const prevPos = view.camera.position.clone();
        const prevTarget = view.controls.target.clone();
        const prevFov = view.camera.fov;

        view.camera.fov = 36;
        view.camera.updateProjectionMatrix();
        view.reset(
          name === "solver" ? "front" : name === "back" ? "rear" : "side",
        );

        if (name === "solver") {
          view.camera.position.set(0.155, 0.59, 0.375);
          view.controls.target.set(0, 0.352, 0);
        }
        if (name === "back") {
          view.camera.position.set(0.16, 0.49, -0.34);
          view.controls.target.set(0, 0.355, 0);
        }
        if (
          name === "back" &&
          selected.steps.some(
            (s) => s.move.kind === "slice" || s.move.face === "D",
          )
        ) {
          view.camera.position.set(0.16, 0.22, -0.32);
          view.controls.target.set(0, 0.33, 0);
        }
        if (
          name === "back" &&
          program?.steps.some(
            (s) => s.move.kind === "slice" && s.move.notation === "M",
          )
        ) {
          fittedMiddleWhole = true;
          view.camera.position.set(0.1, 0.24, -0.34);
          view.controls.target.set(0, 0.33, 0);
        }
        if (
          name === "side" &&
          program?.segments.some(
            (s) =>
              s.stage === "TURN" &&
              s.finger === 1 &&
              s.active === "right" &&
              ["F'", "f'"].includes(program!.steps[s.index].move.notation),
          )
        ) {
          fittedFront = true;
          view.camera.position.set(0.1, 0.06, 0.12);
          view.controls.target.set(0.01944, 0.34411, -0.00487);
        }
        if (
          name === "side" &&
          program?.segments.some(
            (s) =>
              s.stage === "TURN" &&
              s.finger === 2 &&
              s.active === "left" &&
              ["F'", "f'"].includes(program!.steps[s.index].move.notation),
          )
        ) {
          fittedFront = false;
          fittedLeft = true;
          view.camera.position.set(-0.12, 0.62, 0.16);
          view.controls.target.set(
            -0.01332625848337611,
            0.3385671279823719,
            -0.006782047651280071,
          );
        }
        const forwardThumb = program?.segments.some(
          (s) =>
            s.stage === "TURN" &&
            s.finger === 1 &&
            s.active === "right" &&
            program!.steps[s.index].move.notation === "F",
        );
        if (
          name === "side" &&
          forwardThumb &&
          program!.steps[
            Math.min(currentFrame()?.index ?? 0, program!.steps.length - 1)
          ]?.move.notation === "F"
        ) {
          fittedFront = false;
          fittedLeft = false;
          fittedForwardTop = true;
          view.camera.position.set(0.12, 0.62, 0.16);
          view.controls.target.set(
            0.017381142192165605,
            0.3370667676544447,
            -0.006787757514487458,
          );
        }
        const step = Math.min(
          currentFrame()?.index ?? 0,
          selected.steps.length - 1,
        );
        const move = program?.steps[step]?.move;
        const turn = program?.segments.find(
          (s) => s.index === step && s.stage === "TURN",
        );
        if (
          name === "side" &&
          turn?.active === "right" &&
          turn.finger === 4 &&
          move?.notation === "M"
        ) {
          fittedFront = false;
          fittedLeft = false;
          fittedForwardTop = false;
          fittedMiddleTip = true;
          view.camera.position.set(
            0.21650635094610965,
            0.55,
            -0.12500000000000003,
          );
          view.controls.target.set(
            0.00298340502464242,
            0.3370872043189616,
            0.000204205202151975,
          );
        }
        if (
          name === "side" &&
          turn?.active === "right" &&
          turn.finger === 4 &&
          move?.face === "F" &&
          move.turns === 3
        ) {
          fittedFront = false;
          fittedLeft = false;
          fittedForwardTop = false;
          fittedRing = true;
          view.camera.position.set(0.16, 0.08, 0.18);
          view.controls.target.set(
            0.0187048683065,
            0.3403295068445,
            -0.0145873418951,
          );
        }
        if (
          name === "side" &&
          turn?.active === "left" &&
          move?.kind === "wide" &&
          move.face === "D"
        ) {
          fittedFront = false;
          fittedLeft = false;
          fittedForwardTop = false;
          fittedLower = false;
          if (turn.finger === 2) {
            view.camera.position.set(
              -0.21650635094610965,
              0.1,
              0.12500000000000003,
            );
          } else {
            view.camera.position.set(0.16, 0.22, -0.32);
          }
          view.controls.target.set(0, 0.33, 0);
        }
        if (
          name === "side" &&
          turn?.active === "right" &&
          (move?.kind === "wide" || personal) &&
          move?.face === "B"
        ) {
          const upper = turn.finger === 1;
          fittedFront = false;
          fittedLeft = false;
          fittedForwardTop = false;
          fittedBack = upper ? "upper" : "lower";
          view.camera.position.set(0.16, upper ? 0.6 : 0.08, -0.18);
          view.controls.target.set(
            upper ? 0.0383357503254 : 0.0336320658518,
            upper ? 0.327630860816 : 0.35472907108,
            upper ? 0.01134487809 : 0.004810937779,
          );
        }
        if (
          personal &&
          name === "side" &&
          move?.face === "F" &&
          turn?.active === "right"
        ) {
          fittedFront = false;
          fittedLeft = false;
          fittedForwardTop = false;
          fittedMiddleWhole = false;
          fittedMiddleTip = false;
          fittedRing = false;
          fittedLower = false;
          fittedBack = false;
          if (turn.finger === 1) {
            fittedFront = true;
            view.camera.position.set(0.1, 0.06, 0.12);
            view.controls.target.set(0.01944, 0.34411, -0.00487);
          } else {
            fittedForwardTop = true;
            view.camera.position.set(0.12, 0.62, 0.16);
            view.controls.target.set(
              0.017381142192165605,
              0.3370667676544447,
              -0.006787757514487458,
            );
          }
        }
        if (personal && name === "side" && move?.face === "D") {
          view.camera.position.set(0.16, 0.22, -0.32);
          view.controls.target.set(0, 0.33, 0);
        }
        if (personal && name === "side" && move?.face === "U") {
          view.camera.position.set(0.16, 0.49, -0.34);
          view.controls.target.set(0, 0.355, 0);
        }

        const nextPos = view.camera.position.clone();
        const nextTarget = view.controls.target.clone();
        const nextFov = computeFittedFov();

        if (animate && !prefersReducedMotion()) {
          const rig = {
            px: prevPos.x,
            py: prevPos.y,
            pz: prevPos.z,
            tx: prevTarget.x,
            ty: prevTarget.y,
            tz: prevTarget.z,
            fov: prevFov,
          };
          view.camera.position.copy(prevPos);
          view.controls.target.copy(prevTarget);
          view.camera.fov = prevFov;
          view.camera.updateProjectionMatrix();
          view.controls.update();

          cameraTween = gsap.to(rig, {
            px: nextPos.x,
            py: nextPos.y,
            pz: nextPos.z,
            tx: nextTarget.x,
            ty: nextTarget.y,
            tz: nextTarget.z,
            fov: nextFov,
            duration: 0.56,
            ease: "power3.out",
            onUpdate: () => {
              view.camera.position.set(rig.px, rig.py, rig.pz);
              view.controls.target.set(rig.tx, rig.ty, rig.tz);
              view.camera.fov = rig.fov;
              view.camera.updateProjectionMatrix();
              view.controls.update();
              dirty = true;
              kick();
            },
            onComplete: () => {
              cameraTween = null;
              dirty = true;
              kick();
            },
          });
        } else {
          view.camera.position.copy(nextPos);
          view.controls.target.copy(nextTarget);
          view.camera.fov = nextFov;
          view.camera.updateProjectionMatrix();
          view.controls.update();
        }

        dirty = true;
        latest.current.onView?.(name);
        kick();
      };

      const playOpeningChoreography = () => {
        if (hasOpenedOnce || prefersReducedMotion()) return;
        hasOpenedOnce = true;
        const endPos = view.camera.position.clone();
        const startPos = endPos
          .clone()
          .add(new Vector3(0.055, 0.045, 0.085));
        const rig = { x: startPos.x, y: startPos.y, z: startPos.z };
        view.camera.position.copy(startPos);
        view.controls.update();
        cameraTween = gsap.to(rig, {
          x: endPos.x,
          y: endPos.y,
          z: endPos.z,
          duration: 0.72,
          ease: "power3.out",
          onUpdate: () => {
            view.camera.position.set(rig.x, rig.y, rig.z);
            view.controls.update();
            dirty = true;
            kick();
          },
          onComplete: () => {
            cameraTween = null;
            dirty = true;
            kick();
          },
        });
      };

      const draw = () => {
        const f = currentFrame();
        fit();
        handsVisible(canPlay());
        if (f && loaded && program) {
          const i = Math.min(f.index, program.steps.length);
          view.update(
            f,
            states[i],
            f.complete ? undefined : program.steps[i].move,
          );
        } else {
          view.cube.update(selected.initialState, view.palette, settled);
        }
        view.cube.root.visible = !empty;
        view.render();
        renderCount++;

        element.dataset.mode = personal ? "personal" : "cfop";
        element.dataset.edition = latest.current.edition;
        element.dataset.theme = latest.current.theme;
        element.dataset.sourceKey = sourceKey;
        element.dataset.duration = String(program?.duration ?? 0);
        element.dataset.time = String(time);
        element.dataset.speed = String(playbackSpeed);
        element.dataset.loopCycles = String(loopCycles);
        element.dataset.lastDelta = String(lastDelta);
        element.dataset.view = viewName;
        element.dataset.formula = selected.id;
        element.dataset.step = String(
          f ? Math.min(f.index, selected.steps.length) : 0,
        );
        element.dataset.state = f
          ? states[Math.min(f.index, states.length - 1)]
          : selected.initialState;
        element.dataset.angle = String(f?.angle ?? 0);
        element.dataset.phase = f?.stage ?? "CALIBRATING";
        element.dataset.playing = String(playing && canPlay());
        element.dataset.availability = canPlay()
          ? "available"
          : available()
            ? "loading"
            : "calibrating";
        element.dataset.contexts = "1";
        element.dataset.generation = String(generation);
        element.dataset.renderCount = String(renderCount);

        if (writePoseProbe(playing)) {
          element.dataset.palette = JSON.stringify(view.palette);
          element.dataset.camera = JSON.stringify([
            ...view.camera.matrixWorld.elements,
            ...view.camera.projectionMatrix.elements,
          ]);
          if (f) {
            element.dataset.pose = JSON.stringify(
              (["left", "right"] as const).map((s) => {
                const p = f[s];
                return [
                  p.position.toArray(),
                  p.quaternion.toArray(),
                  p.joints,
                ];
              }),
            );
          } else {
            delete element.dataset.pose;
          }
        } else if (element.dataset.pose || element.dataset.camera) {
          delete element.dataset.pose;
          delete element.dataset.camera;
        }
        dirty = false;
      };

      const advanceTo = (now: number) => {
        const delta = Math.max(0, (now - last) / 1000);
        last = now;
        lastDelta = delta;

        if (parallaxSettling) {
          parallaxSettling = view.stepParallax(delta);
          dirty = true;
        }

        if (!playing || !program || !canPlay()) return;
        const g = selected.groups.find((group) => group.index === playbackLoop);
        const next = advancePlayback(
          time,
          delta,
          playbackSpeed,
          program.duration,
          g
            ? {
                start: sourceBoundary(program, g.start),
                end: sourceBoundary(program, g.end),
              }
            : undefined,
        );
        time = next.time;
        playing = next.playing;
        loopCycles += next.cycles;
        dirty = true;
        emit(!playing || next.cycles > 0);
      };

      const pause = () => {
        advanceTo(performance.now());
        playing = false;
        dirty = true;
        emit(true);
        kick();
      };

      const onControlStart = () => {
        pointerDragging = true;
        stopCameraTween();
      };
      const onControlEnd = () => {
        pointerDragging = false;
      };
      const change = () => {
        dirty = true;
        kick();
      };

      view.controls.addEventListener("start", onControlStart);
      view.controls.addEventListener("end", onControlEnd);
      view.controls.addEventListener("change", change);

      const onPointerMove = (event: PointerEvent) => {
        if (
          pointerDragging ||
          event.pointerType === "touch" ||
          prefersReducedMotion()
        ) {
          return;
        }
        const rect = element.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const nx = ((event.clientX - rect.left) / rect.width) * 2 - 1;
        const ny = ((event.clientY - rect.top) / rect.height) * 2 - 1;
        view.setPointerTarget(nx, ny);
        parallaxSettling = true;
        last = performance.now();
        kick();
      };

      const onPointerLeave = () => {
        if (prefersReducedMotion()) return;
        view.setPointerTarget(0, 0);
        parallaxSettling = true;
        last = performance.now();
        kick();
      };

      element.addEventListener("pointermove", onPointerMove, { passive: true });
      element.addEventListener("pointerleave", onPointerLeave, {
        passive: true,
      });

      const resize = new ResizeObserver(() => {
        fitNormal();
        dirty = true;
        kick();
      });
      resize.observe(element);

      const hidden = () => {
        if (document.hidden) pause();
      };
      document.addEventListener("visibilitychange", hidden);
      window.addEventListener("axis:app-pause", pause);

      const contextLost = (e: Event) => {
        e.preventDefault();
        error = "三维画布暂时中断，请刷新继续；公式与记录已保留。";
        pause();
      };
      view.renderer.domElement.addEventListener(
        "webglcontextlost",
        contextLost,
      );

      const controller: Runtime = {
        select(f, own, restore) {
          const key = own ? (restore?.key ?? "empty") : f.id;
          if (sourceKey === key && personal === own) return;
          if (sourceKey) {
            cache.set(personal ? "personal" : "cfop", {
              key: sourceKey,
              time,
              view: viewName,
              camera: view.camera.position.toArray(),
              target: view.controls.target.toArray(),
              fov: view.camera.fov,
              loop: playbackLoop,
            });
          }
          generation++;
          personal = own;
          empty = own && !restore;
          sourceKey = key;
          selected = own && restore ? restore : f;
          view.palette = own && restore ? restore.palette : DEFAULT_PALETTE;
          view.applyVisualMode(
            latest.current.edition,
            latest.current.theme,
            own,
          );
          view.cube.root.visible = false;
          time = 0;
          playing = false;
          playbackLoop = null;
          loopCycles = 0;
          last = performance.now();
          program = undefined;
          states = [];
          error = "";
          handsVisible(false);
          dirty = true;

          try {
            if (own && restore) {
              program = restore.program;
              states = [...restore.states];
            } else if (!own && isDemonstrationAvailable(f.id)) {
              program = approvedProgram(f.id);
              if (
                program.steps.length !== f.steps.length ||
                program.steps.some(
                  (s, i) =>
                    JSON.stringify(s.move) !== JSON.stringify(f.steps[i].move),
                )
              ) {
                throw new Error("原表步骤与动作不一致");
              }
              states = snapshots(
                f.initialState,
                f.steps.map((s) => s.move),
              );
            }
          } catch {
            program = undefined;
            error = "动作资料加载失败，已暂停三维演出；输入资料完整保留。";
          }

          const saved = cache.get(own ? "personal" : "cfop");
          applyView(own ? "solver" : openingView(f), false);
          if (saved?.key === key) {
            time = saved.time;
            playbackLoop = null;
            applyView(saved.view, false);
            view.camera.position.fromArray(saved.camera);
            view.controls.target.fromArray(saved.target);
            view.camera.fov = saved.fov;
            view.camera.updateProjectionMatrix();
            view.controls.update();
          }
          emit(true);
          kick();
        },
        play() {
          if (!canPlay() || !program) return;
          const g = selected.groups.find(
            (group) => group.index === playbackLoop,
          );
          if (
            g &&
            (time < sourceBoundary(program, g.start) ||
              time >= sourceBoundary(program, g.end))
          ) {
            time = sourceBoundary(program, g.start);
          }
          if (time >= program.duration) time = 0;
          playing = true;
          last = performance.now();
          emit(true);
          kick();
        },
        pause,
        seek(i) {
          if (!canPlay() || !program) return;
          playing = false;
          time = sourceBoundary(program, i);
          dirty = true;
          emit(true);
          kick();
        },
        setPlaybackOptions(speed, loopGroup) {
          advanceTo(performance.now());
          playbackSpeed = speed;
          playbackLoop = loopGroup;
          dirty = true;
          emit(true);
          kick();
        },
        setView(nextView) {
          applyView(nextView, true);
        },
        resetView() {
          applyView(viewName, true);
        },
        ghost(v) {
          if (loaded) view.ghost(v);
          dirty = true;
          kick();
        },
        setVisuals(edition, theme, isPersonal) {
          view.applyVisualMode(edition, theme, isPersonal);
          dirty = true;
          kick();
        },
        dispose() {
          disposed = true;
          stopCameraTween();
          cancelAnimationFrame(frameId);
          resize.disconnect();
          element.removeEventListener("pointermove", onPointerMove);
          element.removeEventListener("pointerleave", onPointerLeave);
          view.controls.removeEventListener("start", onControlStart);
          view.controls.removeEventListener("end", onControlEnd);
          view.controls.removeEventListener("change", change);
          document.removeEventListener("visibilitychange", hidden);
          window.removeEventListener("axis:app-pause", pause);
          view.renderer.domElement.removeEventListener(
            "webglcontextlost",
            contextLost,
          );
          view.dispose();
          view.renderer.forceContextLoss();
          view.renderer.domElement.remove();
        },
      };

      runtime.current = controller;
      controller.select(
        latest.current.formula,
        latest.current.personal,
        latest.current.restore,
      );
      controller.setVisuals(
        latest.current.edition,
        latest.current.theme,
        latest.current.personal,
      );

      void view
        .load()
        .then(() => {
          if (disposed) {
            view.dispose();
            return;
          }
          loaded = true;
          view.ghost(latest.current.ghostHands);
          view.applyVisualMode(
            latest.current.edition,
            latest.current.theme,
            latest.current.personal,
          );
          dirty = true;
          emit(true);
          playOpeningChoreography();
          kick();
        })
        .catch(() => {
          if (!disposed) {
            error = "机械雕塑资源未能载入，请重新加载。";
            pause();
          }
        });

      function kick() {
        if (disposed || looping) return;
        looping = true;
        frameId = requestAnimationFrame(animate);
      }

      function animate(now: number) {
        if (disposed) {
          looping = false;
          return;
        }
        advanceTo(now);
        if (dirty) {
          try {
            draw();
          } catch {
            error = "三维画面暂时中断，请刷新继续。";
            playing = false;
            dirty = false;
            emit(true);
          }
        }
        if (!disposed && keepFrameLoop(playing, dirty, parallaxSettling)) {
          frameId = requestAnimationFrame(animate);
        } else {
          looping = false;
          frameId = 0;
        }
      }

      kick();
      return () => {
        runtime.current = null;
        controller.dispose();
      };
    }, []);

    useLayoutEffect(() => {
      runtime.current?.select(props.formula, props.personal, props.restore);
    }, [props.formula, props.personal, props.restore]);

    useLayoutEffect(() => {
      runtime.current?.setPlaybackOptions(props.speed, props.loopGroup);
    }, [props.speed, props.loopGroup]);

    useEffect(() => {
      runtime.current?.ghost(props.ghostHands);
    }, [props.ghostHands]);

    useEffect(() => {
      runtime.current?.setVisuals(props.edition, props.theme, props.personal);
    }, [props.edition, props.theme, props.personal]);

    return (
      <div
        ref={host}
        className="u11-stage-host"
        style={{ position: "absolute", inset: 0, overflow: "hidden" }}
      >
        {!ready &&
          !failure &&
          (props.personal
            ? !!props.restore
            : isDemonstrationAvailable(props.formula.id)) && (
            <div role="status" className="u11-stage-loader">
              <span className="u11-loader-orb" aria-hidden="true" />
              <span>INITIALIZING SCULPTURE</span>
            </div>
          )}
      </div>
    );
  },
);

export default TeachingStage;
