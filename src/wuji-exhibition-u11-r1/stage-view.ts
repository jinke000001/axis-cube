import {
  ACESFilmicToneMapping,
  AmbientLight,
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Object3D,
  PerspectiveCamera,
  Quaternion,
  Scene,
  Vector3,
  WebGLRenderer,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { MechanicalArm } from "../scene/arm";
import { DEFAULT_PALETTE, type Move, type Palette } from "../core/cube";
import {
  CENTER,
  type HandPose,
  type MotionFrame,
  type Side,
} from "../scene/motion";
import metadata from "../scene/finger-rig.json";
import { fingerJoints } from "../scene/finger-rig";
import { SculpturalCubeModel } from "./cube-model";
import {
  createStudioEnvironments,
  createStudioPlinth,
  type StudioEnvironments,
  type StudioPlinth,
} from "./studio-env";
import { stagePixelRatio } from "./frame-budget";
import type { StageEdition, ThemeMode } from "./types";

interface HandMaterialRecord {
  material: MeshPhysicalMaterial;
  isShell: boolean;
  baseColor: Color;
  baseRoughness: number;
  baseMetalness: number;
}

/**
 * U11 gallery-grade 3D StageView.
 * Preserves 100% of U8/U9/U10 calibrated hand poses and cube-turn geometry while
 * upgrading lighting (PMREM studio IBL), plinth, metallic arms, dual-edition
 * hand/cube materials (Mercury & Atelier), crystal glass X-ray mode, and
 * zero-idle-cost pointer specular parallax.
 */
export class StageView {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(36, 1, 0.01, 12);
  readonly renderer = new WebGLRenderer({
    antialias: true,
    alpha: true,
    powerPreference: "high-performance",
  });
  readonly cube = new SculpturalCubeModel();
  readonly controls: OrbitControls;
  palette: Palette = DEFAULT_PALETTE;

  private observer: ResizeObserver;
  private envs: StudioEnvironments;
  private plinth: StudioPlinth;
  private model?: Group;
  private roots = {} as Record<Side, Object3D>;
  private joints = new Map<
    string,
    {
      node: Object3D;
      base: Quaternion;
      axis: Vector3;
      lower: number;
      upper: number;
    }
  >();
  private arms = {
    left: new MechanicalArm("left"),
    right: new MechanicalArm("right"),
  };
  private armMaterials = {
    chrome: new MeshPhysicalMaterial({
      color: "#e6edf5",
      metalness: 0.97,
      roughness: 0.09,
      clearcoat: 0.8,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.65,
    }),
    shroud: new MeshPhysicalMaterial({
      color: "#bcc8d6",
      metalness: 0.92,
      roughness: 0.16,
      clearcoat: 0.85,
      clearcoatRoughness: 0.1,
      envMapIntensity: 1.45,
    }),
    titanium: new MeshPhysicalMaterial({
      color: "#1f2630",
      metalness: 0.86,
      roughness: 0.26,
      clearcoat: 0.35,
      envMapIntensity: 1.25,
    }),
    rubber: new MeshStandardMaterial({
      color: "#11161c",
      metalness: 0.15,
      roughness: 0.65,
    }),
    accent: new MeshPhysicalMaterial({
      color: "#dce5f0",
      metalness: 0.98,
      roughness: 0.1,
      clearcoat: 0.9,
      envMapIntensity: 1.8,
    }),
  };

  private handRecords: HandMaterialRecord[] = [];
  private highlight = new Map<Side, Map<number, HandMaterialRecord[]>>();
  private readonly jointTurn = new Quaternion();
  private highlightKey = "";

  private ambientLight: AmbientLight;
  private hemiLight: HemisphereLight;
  private keyLight: DirectionalLight;
  private rimLight: DirectionalLight;
  private kickLight: DirectionalLight;

  private edition: StageEdition = "mercury";
  private theme: ThemeMode = "dark";
  private ghostEnabled = false;

  // Pointer-driven specular light sweep (sleeps when settled for 0% idle GPU)
  private pointerTarget = { x: 0, y: 0 };
  private pointerCurrent = { x: 0, y: 0 };

  constructor(readonly host: HTMLElement) {
    this.applyPixelRatio();
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.16;
    this.renderer.domElement.setAttribute("role", "img");
    this.renderer.domElement.setAttribute(
      "aria-label",
      "AXIS 双手机械魔方三维雕塑展台，支持拖动旋转与缩放",
    );
    host.append(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.copy(CENTER);
    this.controls.enablePan = false;
    this.controls.enableDamping = false;
    this.controls.minDistance = 0.25;
    this.controls.maxDistance = 1.8;
    this.controls.maxPolarAngle = Math.PI * 0.88;

    this.envs = createStudioEnvironments(this.renderer);
    this.scene.environment = this.envs.dark.texture;

    this.ambientLight = new AmbientLight("#dce7f5", 0.35);
    this.hemiLight = new HemisphereLight("#d8e9ff", "#121720", 1.15);
    this.keyLight = new DirectionalLight("#f5f7ff", 2.35);
    this.keyLight.position.set(0.65, 1.15, 0.8);
    this.rimLight = new DirectionalLight("#9bcbf4", 1.85);
    this.rimLight.position.set(-0.75, 0.85, -0.45);
    this.kickLight = new DirectionalLight("#f2e4d8", 1.1);
    this.kickLight.position.set(0.25, 0.3, -0.75);

    this.scene.add(
      this.ambientLight,
      this.hemiLight,
      this.keyLight,
      this.rimLight,
      this.kickLight,
    );

    this.upgradeArmMaterials(this.arms.left.root);
    this.upgradeArmMaterials(this.arms.right.root);
    this.scene.add(this.cube.root, this.arms.left.root, this.arms.right.root);

    this.plinth = createStudioPlinth();
    this.scene.add(this.plinth.root);

    this.applyVisualMode(this.edition, this.theme, false);

    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(host);
    this.resize();
    this.reset("front");
  }

  /**
   * Non-destructively swaps MechanicalArm's cloned flat materials with U11
   * physical liquid-chrome and anodized-titanium materials by matching source color luminance.
   */
  private upgradeArmMaterials(armRoot: Group) {
    armRoot.traverse((node) => {
      if (!(node instanceof Mesh)) return;
      const mat = node.material;
      if (!(mat instanceof MeshStandardMaterial)) return;
      const hex = mat.color.getHexString().toLowerCase();
      if (hex === "d3a46d") {
        node.material = this.armMaterials.accent;
      } else if (hex === "dedfd5") {
        node.material = this.armMaterials.shroud;
      } else if (hex === "b8c0c0") {
        node.material = this.armMaterials.chrome;
      } else if (hex === "151b1b") {
        node.material = this.armMaterials.rubber;
      } else {
        node.material = this.armMaterials.titanium;
      }
    });
  }

  async load() {
    const gltf = await new GLTFLoader().loadAsync(
      "/models/wuji-teaching/wuji-teaching-hands.glb",
    );
    this.model = gltf.scene;
    this.scene.add(this.model);

    for (const side of ["left", "right"] as const) {
      const root = this.model.getObjectByName(`${side}_wuji`);
      if (!root) throw new Error("机械手三维资源不完整");
      this.roots[side] = root;

      for (const definition of metadata.sides[side].joints) {
        if (definition.type === "fixed") continue;
        const node = this.model.getObjectByName(definition.name);
        if (!node) throw new Error(`缺少关节节点 ${definition.name}`);
        this.joints.set(definition.name, {
          node,
          base: node.quaternion.clone(),
          axis: new Vector3().fromArray(definition.axis).normalize(),
          lower: definition.lower,
          upper: definition.upper,
        });
      }

      const perFinger = new Map<number, HandMaterialRecord[]>();
      this.highlight.set(side, perFinger);

      root.traverse((node) => {
        if (!(node instanceof Mesh)) return;
        const originals = Array.isArray(node.material)
          ? node.material
          : [node.material];
        let parent: Object3D | null = node;
        let digit = 0;
        while (parent) {
          const match = parent.name.match(/finger(\d)/);
          if (match) {
            digit = +match[1];
            break;
          }
          parent = parent.parent;
        }

        const upgraded = originals.map((orig) => {
          const baseColor =
            orig instanceof MeshStandardMaterial
              ? orig.color.clone()
              : new Color("#e6e9ed");
          const lum =
            baseColor.r * 0.299 + baseColor.g * 0.587 + baseColor.b * 0.114;
          const isShell = lum > 0.42;

          const phys = new MeshPhysicalMaterial({
            color: baseColor,
            map: orig instanceof MeshStandardMaterial ? orig.map : null,
            normalMap:
              orig instanceof MeshStandardMaterial ? orig.normalMap : null,
            metalness: isShell ? 0.96 : 0.85,
            roughness: isShell ? 0.085 : 0.25,
            clearcoat: isShell ? 1.0 : 0.35,
            clearcoatRoughness: isShell ? 0.06 : 0.2,
            envMapIntensity: isShell ? 1.7 : 1.25,
          });
          const record: HandMaterialRecord = {
            material: phys,
            isShell,
            baseColor,
            baseRoughness:
              orig instanceof MeshStandardMaterial ? orig.roughness : 0.3,
            baseMetalness:
              orig instanceof MeshStandardMaterial ? orig.metalness : 0.1,
          };
          this.handRecords.push(record);
          if (digit) {
            if (!perFinger.has(digit)) perFinger.set(digit, []);
            perFinger.get(digit)!.push(record);
          }
          return phys;
        });

        node.material = Array.isArray(node.material) ? upgraded : upgraded[0];
      });
    }

    this.applyHandMaterials();
  }

  applyVisualMode(
    edition: StageEdition,
    theme: ThemeMode,
    highAccuracyCube = false,
  ) {
    this.edition = edition;
    this.theme = theme;

    const isDark = theme === "dark";
    const isMercury = edition === "mercury";

    this.scene.environment = isDark
      ? this.envs.dark.texture
      : this.envs.light.texture;
    this.renderer.toneMappingExposure = isDark
      ? isMercury
        ? 1.18
        : 1.12
      : isMercury
        ? 1.06
        : 1.04;

    // Studio light tuning per theme & edition
    this.ambientLight.color.set(isDark ? "#d6e4f4" : "#eef3f8");
    this.ambientLight.intensity = isDark ? 0.32 : 0.62;

    this.hemiLight.color.set(isDark ? "#dcecff" : "#ffffff");
    this.hemiLight.groundColor.set(isDark ? "#0d131c" : "#c7d1dc");
    this.hemiLight.intensity = isDark ? 1.1 : 1.35;

    this.keyLight.color.set(isDark ? "#f8fbff" : "#fffbf5");
    this.keyLight.intensity = isDark ? 2.4 : 2.1;

    this.rimLight.color.set(isDark ? "#9ad0fa" : "#a9c9e8");
    this.rimLight.intensity = isDark ? 1.95 : 1.35;

    this.kickLight.color.set(isDark ? "#f0e1d4" : "#dde8f5");
    this.kickLight.intensity = isDark ? 1.15 : 0.9;

    // Arm materials adapt between Mercury liquid chrome and Atelier satin porcelain + chrome
    if (isMercury) {
      this.armMaterials.chrome.color.set("#edf3fa");
      this.armMaterials.chrome.roughness = 0.08;
      this.armMaterials.chrome.envMapIntensity = isDark ? 1.75 : 1.45;

      this.armMaterials.shroud.color.set(isDark ? "#b8c7d8" : "#c6d2df");
      this.armMaterials.shroud.metalness = 0.94;
      this.armMaterials.shroud.roughness = 0.13;
      this.armMaterials.shroud.clearcoat = 0.95;
      this.armMaterials.shroud.envMapIntensity = isDark ? 1.6 : 1.35;

      this.armMaterials.titanium.color.set(isDark ? "#1a2029" : "#2d3642");
      this.armMaterials.accent.color.set("#e2ebf5");
    } else {
      this.armMaterials.chrome.color.set("#dde5ee");
      this.armMaterials.chrome.roughness = 0.13;
      this.armMaterials.chrome.envMapIntensity = isDark ? 1.45 : 1.2;

      this.armMaterials.shroud.color.set("#eef1f5");
      this.armMaterials.shroud.metalness = 0.12;
      this.armMaterials.shroud.roughness = 0.2;
      this.armMaterials.shroud.clearcoat = 0.9;
      this.armMaterials.shroud.envMapIntensity = isDark ? 1.05 : 0.85;

      this.armMaterials.titanium.color.set(isDark ? "#28313c" : "#3a4552");
      this.armMaterials.accent.color.set("#d8c3a3");
    }

    this.plinth.applyTheme(theme, edition);
    this.cube.applyLook(edition, theme, highAccuracyCube);
    this.applyHandMaterials();
  }

  private applyHandMaterials() {
    const isDark = this.theme === "dark";
    const isMercury = this.edition === "mercury";

    for (const rec of this.handRecords) {
      const m = rec.material;
      if (this.ghostEnabled) {
        // Crystal Glass optical X-ray shell
        m.color.set(
          rec.isShell
            ? isDark
              ? "#dcf0ff"
              : "#d2e5f7"
            : isDark
              ? "#6d88a0"
              : "#5e758a",
        );
        m.metalness = rec.isShell ? 0.08 : 0.45;
        m.roughness = rec.isShell ? 0.05 : 0.16;
        m.clearcoat = 1.0;
        m.clearcoatRoughness = 0.04;
        m.transparent = true;
        m.opacity = rec.isShell ? (isDark ? 0.26 : 0.32) : 0.38;
        m.depthWrite = false;
        m.envMapIntensity = isDark ? 2.1 : 1.65;
      } else if (isMercury) {
        // Liquid Mercury Edition: mirror molten silver shells + dark anodized titanium knuckles
        m.transparent = false;
        m.opacity = 1;
        m.depthWrite = true;
        if (rec.isShell) {
          m.color.set(isDark ? "#e6eef7" : "#dce5ef");
          m.metalness = 0.97;
          m.roughness = 0.085;
          m.clearcoat = 1.0;
          m.clearcoatRoughness = 0.05;
          m.envMapIntensity = isDark ? 1.85 : 1.5;
        } else {
          m.color.set(isDark ? "#1c232d" : "#2c3542");
          m.metalness = 0.88;
          m.roughness = 0.24;
          m.clearcoat = 0.4;
          m.envMapIntensity = isDark ? 1.35 : 1.1;
        }
      } else {
        // Atelier Edition: luxury porcelain glaze white shells + brushed gunmetal joints
        m.transparent = false;
        m.opacity = 1;
        m.depthWrite = true;
        if (rec.isShell) {
          m.color.set(isDark ? "#f2f5f9" : "#f7f9fc");
          m.metalness = 0.08;
          m.roughness = 0.19;
          m.clearcoat = 0.92;
          m.clearcoatRoughness = 0.1;
          m.envMapIntensity = isDark ? 1.15 : 0.9;
        } else {
          m.color.set(isDark ? "#313b47" : "#3f4b59");
          m.metalness = 0.82;
          m.roughness = 0.26;
          m.clearcoat = 0.3;
          m.envMapIntensity = isDark ? 1.25 : 1.0;
        }
      }
      m.needsUpdate = true;
    }
    this.highlightKey = "";
  }

  setPointerTarget(nx: number, ny: number) {
    this.pointerTarget.x = Math.max(-1, Math.min(1, nx));
    this.pointerTarget.y = Math.max(-1, Math.min(1, ny));
  }

  /**
   * Advances specular light sweep toward pointerTarget.
   * Returns true while still converging, false once settled so rAF sleeps at 0% GPU.
   */
  stepParallax(dt: number): boolean {
    const ease = 1 - Math.exp(-Math.min(0.1, Math.max(0.008, dt)) * 10);
    const dx = this.pointerTarget.x - this.pointerCurrent.x;
    const dy = this.pointerTarget.y - this.pointerCurrent.y;
    if (Math.hypot(dx, dy) < 0.0015) {
      if (
        this.pointerCurrent.x !== this.pointerTarget.x ||
        this.pointerCurrent.y !== this.pointerTarget.y
      ) {
        this.pointerCurrent.x = this.pointerTarget.x;
        this.pointerCurrent.y = this.pointerTarget.y;
        this.applyLightSweep();
      }
      return false;
    }
    this.pointerCurrent.x += dx * ease;
    this.pointerCurrent.y += dy * ease;
    this.applyLightSweep();
    return true;
  }

  private applyLightSweep() {
    const { x, y } = this.pointerCurrent;
    this.keyLight.position.set(0.65 + x * 0.42, 1.15 - y * 0.24, 0.8 + x * 0.12);
    this.rimLight.position.set(
      -0.75 - x * 0.34,
      0.85 + y * 0.22,
      -0.45 - x * 0.14,
    );
    this.kickLight.position.set(0.25 - x * 0.28, 0.3 - y * 0.15, -0.75);
  }

  private applyPose(side: Side, pose: HandPose) {
    this.roots[side].position.copy(pose.position);
    this.roots[side].quaternion.copy(pose.quaternion);
    for (const [name, value] of Object.entries(pose.joints ?? {})) {
      const joint = this.joints.get(name);
      if (!joint) throw new Error(`未知关节 ${name}`);
      if (
        !Number.isFinite(value) ||
        value < joint.lower - 1e-6 ||
        value > joint.upper + 1e-6
      ) {
        throw new Error(`样片关节超出允许范围 ${name}`);
      }
      joint.node.quaternion
        .copy(joint.base)
        .multiply(this.jointTurn.setFromAxisAngle(joint.axis, value));
    }
    this.arms[side].update(pose.position, pose.quaternion);
  }

  private paintHighlight(frame: MotionFrame, shape: boolean) {
    const key = shape
      ? "shape"
      : `${frame.active ?? ""}:${frame.activeFinger ?? ""}:${this.edition}:${this.theme}:${this.ghostEnabled}`;
    if (key === this.highlightKey) return;
    this.highlightKey = key;

    const accentHex =
      this.edition === "mercury"
        ? this.theme === "dark"
          ? "#55b8e8"
          : "#3b8fc2"
        : this.theme === "dark"
          ? "#4694b8"
          : "#2e789c";

    for (const side of ["left", "right"] as const) {
      const sideMap = this.highlight.get(side);
      if (!sideMap) continue;
      for (const [digit, records] of sideMap) {
        const on =
          !shape && side === frame.active && digit === frame.activeFinger;
        for (const rec of records) {
          rec.material.emissive.set(on ? accentHex : "#000000");
          rec.material.emissiveIntensity = on
            ? this.ghostEnabled
              ? 0.42
              : this.edition === "mercury"
                ? 0.28
                : 0.22
            : 0;
        }
      }
    }
  }

  update(
    frame: MotionFrame,
    state: string,
    move?: Move,
    shape = false,
    open = false,
  ) {
    if (!this.model) return;
    for (const side of ["left", "right"] as const) {
      let pose = frame[side];
      if (shape && open) {
        pose = {
          ...pose,
          position: pose.position.clone(),
          quaternion: pose.quaternion.clone(),
          joints: { ...pose.joints },
        };
        for (let digit = 1; digit <= 5; digit++) {
          const joints = fingerJoints(side, digit as 1 | 2 | 3 | 4 | 5);
          joints.forEach((joint, index) => {
            pose.joints![joint.name] = Math.max(
              joint.lower,
              Math.min(
                joint.upper,
                digit === 1
                  ? [0.35, 0.15, 0.15, 0.15][index]
                  : [0.06, 0, 0.12, 0.15][index],
              ),
            );
          });
        }
      }
      this.applyPose(side, pose);
    }
    this.paintHighlight(frame, shape);
    this.cube.root.visible = !shape;
    this.cube.update(state, this.palette, frame.orientation, move, frame.angle);
    this.model.updateMatrixWorld(true);
  }

  ghost(enabled: boolean) {
    if (this.ghostEnabled === enabled && this.handRecords.length > 0) return;
    this.ghostEnabled = enabled;
    this.applyHandMaterials();
  }

  reset(view: "front" | "side" | "rear" | "wide" = "front") {
    this.camera.position.set(
      ...((view === "front"
        ? [0.08, 0.52, 0.45]
        : view === "side"
          ? [-0.42, 0.66, 0.12]
          : view === "rear"
            ? [0.04, 0.55, -0.42]
            : [0.9, 0.82, 1.05]) as [number, number, number]),
    );
    this.controls.target.copy(
      view === "wide" ? new Vector3(0, 0.3, 0) : CENTER,
    );
    this.controls.update();
  }

  private applyPixelRatio() {
    const width =
      this.host.getBoundingClientRect().width || this.host.clientWidth;
    const ratio = typeof devicePixelRatio === "number" ? devicePixelRatio : 1;
    this.renderer.setPixelRatio(stagePixelRatio(ratio, width || 1200));
  }

  private resize() {
    const { width, height } = this.host.getBoundingClientRect();
    if (!width || !height) return;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.applyPixelRatio();
    this.renderer.setSize(width, height, false);
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.observer.disconnect();
    this.controls.dispose();
    this.envs.dispose();
    this.plinth.dispose();
    this.cube.dispose();
    this.scene.traverse((node) => {
      if (node instanceof Mesh) node.geometry.dispose();
    });
    Object.values(this.armMaterials).forEach((m) => m.dispose());
    this.handRecords.forEach((rec) => rec.material.dispose());
    this.renderer.dispose();
  }
}
