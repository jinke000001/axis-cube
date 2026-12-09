import {
  AmbientLight,
  ACESFilmicToneMapping,
  CanvasTexture,
  CircleGeometry,
  LinearFilter,
  DirectionalLight,
  DoubleSide,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Object3D,
  PerspectiveCamera,
  PMREMGenerator,
  Quaternion,
  Scene,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
  type WebGLRenderTarget,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { gsap } from "gsap";
import { CubeModel } from "../scene/cube-model";
import { MechanicalArm } from "../scene/arm";
import { DEFAULT_PALETTE, type Move, type Palette } from "../core/cube";
import { CENTER, type HandPose, type MotionFrame, type Side } from "../scene/motion";
import metadata from "../scene/finger-rig.json";
import { fingerJoints } from "../scene/finger-rig";
import { stagePixelRatio } from "./frame-budget";
import { curatorCopy } from "./curator-copy";
import {
  armRecipe,
  armRoleFromHex,
  cubeBodyRecipe,
  fingerGlow,
  handRecipe,
  stickerRecipe,
  studioTone,
  type ArmRole,
  type GalleryLook,
} from "./materials";
import { buildStudio, disposeStudio } from "./studio-env";

interface Shot {
  px: number;
  py: number;
  pz: number;
  tx: number;
  ty: number;
  tz: number;
  fov: number;
}

function softenPeaks(material: MeshPhysicalMaterial, enabled: boolean) {
  material.onBeforeCompile = enabled
    ? (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace(
          "#include <dithering_fragment>",
          "float u11Peak = max(gl_FragColor.r, max(gl_FragColor.g, gl_FragColor.b));\nfloat u11Over = max(u11Peak - 0.55, 0.0);\ngl_FragColor.rgb /= 1.0 + u11Over * 3.6;\n#include <dithering_fragment>",
        );
      }
    : () => {};
  material.customProgramCacheKey = () => (enabled ? "u11-soft-metal" : "u11-plain");
}

function applyRecipe(material: MeshPhysicalMaterial, recipe: ReturnType<typeof handRecipe>, keepColor = false) {
  if (recipe.color && !keepColor) material.color.set(recipe.color);
  material.metalness = recipe.metalness;
  material.roughness = recipe.roughness;
  material.clearcoat = recipe.clearcoat;
  material.clearcoatRoughness = recipe.clearcoatRoughness;
  material.transmission = recipe.transmission;
  material.thickness = recipe.thickness;
  material.ior = recipe.ior;
  material.opacity = recipe.opacity;
  material.transparent = recipe.transmission > 0 || recipe.opacity < 1;
  material.sheen = recipe.sheen;
  material.sheenColor.set(recipe.sheenColor);
  material.sheenRoughness = recipe.sheenRoughness;
  material.envMapIntensity = recipe.envMapIntensity;
  material.anisotropy = recipe.anisotropy;
  material.anisotropyRotation = recipe.anisotropyRotation;
  material.attenuationColor.set(recipe.attenuationColor);
  material.attenuationDistance = recipe.attenuationDistance;
  material.emissive.set(recipe.emissive);
  material.emissiveIntensity = recipe.emissiveIntensity;
  material.specularIntensity = recipe.specularIntensity;
  material.specularColor.set(recipe.specularColor);
  material.depthWrite = true;
  material.needsUpdate = true;
}

function backdropTexture(theme: "obsidian" | "glacier") {
  const canvas = document.createElement("canvas");
  canvas.width = 8;
  canvas.height = 256;
  const context = canvas.getContext("2d");
  if (!context) return new CanvasTexture(canvas);
  const gradient = context.createLinearGradient(0, 0, 0, 256);
  if (theme === "obsidian") {
    gradient.addColorStop(0, "#070a10");
    gradient.addColorStop(0.38, "#121a26");
    gradient.addColorStop(0.55, "#2a3a50");
    gradient.addColorStop(0.7, "#10151d");
    gradient.addColorStop(1, "#07080c");
  } else {
    gradient.addColorStop(0, "#fbfcfe");
    gradient.addColorStop(0.36, "#f4f8fb");
    gradient.addColorStop(0.55, "#ffffff");
    gradient.addColorStop(0.72, "#e7f0f7");
    gradient.addColorStop(1, "#f5f8fb");
  }
  context.fillStyle = gradient;
  context.fillRect(0, 0, 8, 256);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearFilter;
  return texture;
}

function platterTexture(theme: "obsidian" | "glacier") {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const context = canvas.getContext("2d");
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearFilter;
  if (!context) return texture;
  const gradient = context.createRadialGradient(256, 256, 20, 256, 256, 256);
  if (theme === "obsidian") {
    gradient.addColorStop(0, "#9aabbc");
    gradient.addColorStop(0.55, "#667588");
    gradient.addColorStop(0.82, "#3a4654");
    gradient.addColorStop(1, "#121820");
  } else {
    gradient.addColorStop(0, "#ffffff");
    gradient.addColorStop(0.5, "#e7eef5");
    gradient.addColorStop(0.82, "#d5e0ea");
    gradient.addColorStop(1, "#f4f8fb");
  }
  context.fillStyle = gradient;
  context.fillRect(0, 0, 512, 512);
  context.strokeStyle = theme === "obsidian" ? "rgba(214,224,234,0.55)" : "rgba(255,255,255,0.9)";
  context.lineWidth = 3;
  context.beginPath();
  context.arc(256, 256, 228, 0, Math.PI * 2);
  context.stroke();
  texture.needsUpdate = true;
  return texture;
}

function contactTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const context = canvas.getContext("2d");
  if (!context) return null;
  const gradient = context.createRadialGradient(128, 128, 8, 128, 128, 128);
  gradient.addColorStop(0, "rgba(0,0,0,0.62)");
  gradient.addColorStop(0.42, "rgba(0,0,0,0.2)");
  gradient.addColorStop(1, "rgba(0,0,0,0)");
  context.fillStyle = gradient;
  context.fillRect(0, 0, 256, 256);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** U11 gallery renderer. One WebGL context, on-demand frames, programmatic studio IBL. */
export class StageView {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(36, 1, 0.01, 12);
  readonly renderer: WebGLRenderer;
  readonly cube = new CubeModel();
  readonly controls: OrbitControls;
  palette: Palette = DEFAULT_PALETTE;
  private readonly disk: Mesh;
  private diskMap: CanvasTexture | null = null;
  private readonly bodyMaterial = new MeshPhysicalMaterial();
  private readonly stickerMaterials = new Map<string, MeshPhysicalMaterial>();
  private readonly armMaterials: { material: MeshPhysicalMaterial; role: ArmRole }[] = [];
  private readonly observer: ResizeObserver;
  private model?: Group;
  private roots = {} as Record<Side, Object3D>;
  private joints = new Map<string, { node: Object3D; base: Quaternion; axis: Vector3; lower: number; upper: number }>();
  private arms = { left: new MechanicalArm("left"), right: new MechanicalArm("right") };
  private highlight = new Map<Side, Map<number, MeshPhysicalMaterial[]>>();
  private handMaterials: { material: MeshPhysicalMaterial; role: "shell" | "joint" }[] = [];
  private readonly jointTurn = new Quaternion();
  private highlightKey = "";
  private look: GalleryLook = { edition: "mercury", theme: "obsidian", crystal: false, accurate: false };
  private envTarget: WebGLRenderTarget | null = null;
  private backdrop: CanvasTexture | null = null;
  private readonly ambient = new AmbientLight("#c5d4e4", 0.12);
  private readonly hemi = new HemisphereLight("#d5e4f5", "#07090d", 0.35);
  private readonly key = new DirectionalLight("#fffaf4", 1.35);
  private readonly rim = new DirectionalLight("#d6e6ff", 2.5);
  private readonly fill = new DirectionalLight("#8ea0b4", 0.22);
  private readonly rimBase = new Vector3(-1.55, 1.08, -0.85);
  private readonly parallax = new Vector3();
  private readonly scratch = new Vector3();
  private glideTween: gsap.core.Tween | null = null;
  private pendingShot: Shot | null = null;
  private readonly onPointer: (event: PointerEvent) => void;
  private readonly onLeave: () => void;
  private readonly onTransparency: () => void;
  private readonly transparencyMedia: MediaQueryList | null;

  constructor(
    readonly host: HTMLElement,
    private readonly onDemand: () => void,
  ) {
    this.renderer = new WebGLRenderer({ antialias: true, alpha: false, powerPreference: "high-performance" });
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.domElement.setAttribute("role", "img");
    this.renderer.domElement.setAttribute("aria-label", curatorCopy.canvasLabel);
    this.renderer.domElement.style.touchAction = "none";
    this.renderer.domElement.style.display = "block";
    host.append(this.renderer.domElement);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.copy(CENTER);
    this.controls.enablePan = false;
    this.controls.enableDamping = false;
    this.controls.minDistance = 0.25;
    this.controls.maxDistance = 1.8;
    this.controls.maxPolarAngle = Math.PI * 0.9;
    this.key.position.set(0.95, 1.85, 1.25);
    this.rim.position.copy(this.rimBase);
    this.fill.position.set(0.15, 0.4, 1.45);
    this.scene.add(this.ambient, this.hemi, this.key, this.rim, this.fill);
    this.diskMap = platterTexture("obsidian");
    this.disk = new Mesh(new CircleGeometry(0.92, 96), new MeshPhysicalMaterial({ map: this.diskMap, roughness: 0.42, metalness: 0.72 }));
    this.disk.rotateX(-Math.PI / 2);
    this.disk.position.y = 0.012;
    this.disk.name = "exhibition-disk";
    this.scene.add(this.disk);
    const shadowMap = contactTexture();
    if (shadowMap) {
      const material = new MeshBasicMaterial({ map: shadowMap, transparent: true, depthWrite: false, toneMapped: false });
      for (const [x, z, radius] of [[0, 0, 0.2], [0.355, -0.09, 0.09], [-0.355, -0.09, 0.09]] as const) {
        const shadow = new Mesh(new CircleGeometry(radius, 40), material);
        shadow.rotation.x = -Math.PI / 2;
        shadow.position.set(x, 0.02, z);
        this.scene.add(shadow);
      }
    }
    this.scene.add(this.cube.root, this.arms.left.root, this.arms.right.root);
    this.dressArms();
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(host);
    this.resize();
    this.setLook(this.look, false);
    this.reset("front");
    this.onPointer = (event) => {
      if (event.buttons) return;
      const rect = host.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      this.setParallax(((event.clientX - rect.left) / rect.width - 0.5) * 2, ((event.clientY - rect.top) / rect.height - 0.5) * 2);
      this.onDemand();
    };
    this.onLeave = () => {
      this.setParallax(0, 0);
      this.onDemand();
    };
    host.addEventListener("pointermove", this.onPointer);
    host.addEventListener("pointerleave", this.onLeave);
    this.transparencyMedia = typeof matchMedia === "function" ? matchMedia("(prefers-reduced-transparency: reduce)") : null;
    this.onTransparency = () => {
      this.applyHands();
      this.highlightKey = "";
      this.onDemand();
    };
    this.transparencyMedia?.addEventListener("change", this.onTransparency);
  }

  async load() {
    const gltf = await new GLTFLoader().loadAsync("/models/wuji-teaching/wuji-teaching-hands.glb");
    this.model = gltf.scene;
    this.scene.add(this.model);
    for (const side of ["left", "right"] as const) {
      const root = this.model.getObjectByName(`${side}_wuji`);
      if (!root) throw new Error(curatorCopy.handsIncomplete);
      this.roots[side] = root;
      for (const definition of metadata.sides[side].joints) {
        if (definition.type === "fixed") continue;
        const node = this.model.getObjectByName(definition.name);
        if (!node) throw new Error(`缺少原关节 ${definition.name}`);
        this.joints.set(definition.name, {
          node,
          base: node.quaternion.clone(),
          axis: new Vector3().fromArray(definition.axis).normalize(),
          lower: definition.lower,
          upper: definition.upper,
        });
      }
      const perFinger = new Map<number, MeshPhysicalMaterial[]>();
      this.highlight.set(side, perFinger);
      root.traverse((node) => {
        if (!(node instanceof Mesh)) return;
        const sources = Array.isArray(node.material) ? node.material : [node.material];
        const created = sources.map((source) => {
          const material = new MeshPhysicalMaterial();
          material.side = DoubleSide;
          const color = source instanceof MeshStandardMaterial ? source.color : null;
          const role = color && color.r + color.g + color.b < 0.45 ? "joint" : "shell";
          this.handMaterials.push({ material, role });
          return material;
        });
        node.material = Array.isArray(node.material) ? created : created[0];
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
        if (!digit) return;
        if (!perFinger.has(digit)) perFinger.set(digit, []);
        perFinger.get(digit)!.push(...created);
      });
    }
    this.applyHands();
  }

  setLook(look: GalleryLook, notify = true) {
    const themeChanged = look.theme !== this.look.theme || !this.envTarget;
    this.look = look;
    if (themeChanged) this.rebuildEnvironment();
    else {
      this.applyDisk();
      this.applyBody();
      this.applyAllStickers();
      this.applyArms();
      this.applyHands();
    }
    this.highlightKey = "";
    if (notify) this.onDemand();
  }

  private rebuildEnvironment() {
    const tone = studioTone(this.look.theme);
    const studio = buildStudio(this.look.theme);
    const pmrem = new PMREMGenerator(this.renderer);
    const target = pmrem.fromScene(studio, tone.sigma);
    pmrem.dispose();
    disposeStudio(studio);
    this.envTarget?.dispose();
    this.envTarget = target;
    this.scene.environment = target.texture;
    this.scene.environmentIntensity = tone.environmentIntensity;
    this.backdrop?.dispose();
    this.backdrop = backdropTexture(this.look.theme);
    this.scene.background = this.backdrop;
    this.renderer.toneMappingExposure = tone.exposure;
    this.applyLights();
    this.applyDisk();
    this.applyBody();
    this.applyAllStickers();
    this.applyArms();
    this.applyHands();
  }

  private reducedMotion() {
    return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  private crystalActive() {
    return this.look.crystal && !this.transparencyMedia?.matches;
  }

  private applyLights() {
    const dark = this.look.theme === "obsidian";
    this.ambient.color.set(dark ? "#9aabbd" : "#f7fbfe");
    this.ambient.intensity = dark ? 0.16 : 0.22;
    this.hemi.color.set(dark ? "#c5d4e4" : "#ffffff");
    this.hemi.groundColor.set(dark ? "#1a140f" : "#f3e6d8");
    this.hemi.intensity = dark ? 0.28 : 0.4;
    this.key.color.set(dark ? "#e7eef6" : "#fff6ee");
    this.key.intensity = dark ? 0.012 : 0.035;
    this.rim.color.set(dark ? "#c5d6e8" : "#f7fbfe");
    this.rim.intensity = dark ? 0.02 : 0.04;
    this.fill.intensity = dark ? 0.06 : 0.16;
  }

  private applyDisk() {
    const next = platterTexture(this.look.theme);
    const material = this.disk.material as MeshPhysicalMaterial;
    material.map = next;
    material.color.set("#ffffff");
    material.metalness = this.look.theme === "obsidian" ? 0.78 : 0.35;
    material.roughness = this.look.theme === "obsidian" ? 0.38 : 0.46;
    material.envMapIntensity = 0.55;
    material.needsUpdate = true;
    this.diskMap?.dispose();
    this.diskMap = next;
  }

  private applyBody() {
    applyRecipe(this.bodyMaterial, cubeBodyRecipe(this.look.edition));
  }

  private applySticker(material: MeshPhysicalMaterial) {
    applyRecipe(material, stickerRecipe(this.look.edition, this.look.accurate), true);
  }

  private applyAllStickers() {
    for (const material of this.stickerMaterials.values()) this.applySticker(material);
  }

  private dressArms() {
    for (const arm of [this.arms.left.root, this.arms.right.root]) {
      arm.traverse((node) => {
        if (!(node instanceof Mesh) || !(node.material instanceof MeshStandardMaterial)) return;
        const role = armRoleFromHex(node.material.color.getHexString());
        if (!role) return;
        const material = new MeshPhysicalMaterial();
        node.material = material;
        this.armMaterials.push({ material, role });
      });
    }
  }

  private applyArms() {
    for (const entry of this.armMaterials) applyRecipe(entry.material, armRecipe(entry.role));
  }

  private applyHands() {
    const glass = this.crystalActive();
    const shell = handRecipe(this.look.edition, glass, this.look.theme);
    const joint = glass ? shell : armRecipe("graphite");
    for (const entry of this.handMaterials) {
      const recipe = entry.role === "joint" ? joint : shell;
      applyRecipe(entry.material, recipe);
      softenPeaks(entry.material, !glass && recipe.metalness === 1);
      entry.material.depthWrite = !glass;
      entry.material.side = DoubleSide;
      entry.material.userData.baseEmissive = entry.material.emissive.getHexString();
      entry.material.userData.baseIntensity = entry.material.emissiveIntensity;
    }
  }

  private setParallax(nx: number, ny: number) {
    const scale = this.reducedMotion() ? 0 : 1;
    this.parallax.set(nx * 0.011 * scale, -ny * 0.006 * scale, nx * -0.003 * scale);
    this.rim.position.copy(this.rimBase).add(this.scratch.set(nx * 0.55 * scale, -ny * 0.16 * scale, ny * 0.32 * scale));
  }

  private retintCube() {
    this.cube.root.traverse((node) => {
      if (!(node instanceof Mesh)) return;
      if (!node.name.startsWith("sticker-")) {
        if (node.material !== this.bodyMaterial) node.material = this.bodyMaterial;
        return;
      }
      const current = node.material as MeshStandardMaterial | MeshPhysicalMaterial;
      const hex = current.color.getHexString();
      let physical = this.stickerMaterials.get(hex);
      if (!physical) {
        physical = new MeshPhysicalMaterial();
        physical.color.copy(current.color);
        this.stickerMaterials.set(hex, physical);
        this.applySticker(physical);
      }
      if (node.material !== physical) node.material = physical;
    });
  }

  private applyPose(side: Side, pose: HandPose) {
    this.roots[side].position.copy(pose.position);
    this.roots[side].quaternion.copy(pose.quaternion);
    for (const [name, value] of Object.entries(pose.joints ?? {})) {
      const joint = this.joints.get(name);
      if (!joint) throw new Error(`未知关节 ${name}`);
      if (!Number.isFinite(value) || value < joint.lower - 1e-6 || value > joint.upper + 1e-6) throw new Error(`样片关节超出允许范围 ${name}`);
      joint.node.quaternion.copy(joint.base).multiply(this.jointTurn.setFromAxisAngle(joint.axis, value));
    }
    this.arms[side].update(pose.position, pose.quaternion);
  }

  private paintHighlight(frame: MotionFrame, shape: boolean) {
    const key = shape ? "shape" : `${frame.active ?? ""}:${frame.activeFinger ?? ""}:${this.look.edition}:${this.crystalActive()}`;
    if (key === this.highlightKey) return;
    this.highlightKey = key;
    const glow = fingerGlow(this.look.edition, this.crystalActive());
    for (const side of ["left", "right"] as const) {
      const fingers = this.highlight.get(side);
      if (!fingers) continue;
      for (const [digit, materials] of fingers) {
        const on = !shape && side === frame.active && digit === frame.activeFinger;
        for (const material of materials) {
          if (on) {
            material.emissive.set(glow.color);
            material.emissiveIntensity = glow.intensity;
          } else {
            material.emissive.set("#" + String(material.userData.baseEmissive ?? "000000"));
            material.emissiveIntensity = Number(material.userData.baseIntensity ?? 0);
          }
        }
      }
    }
  }

  update(frame: MotionFrame, state: string, move?: Move, shape = false, open = false) {
    if (!this.model) return;
    for (const side of ["left", "right"] as const) {
      let pose = frame[side];
      if (shape && open) {
        pose = { ...pose, position: pose.position.clone(), quaternion: pose.quaternion.clone(), joints: { ...pose.joints } };
        for (let digit = 1; digit <= 5; digit++) {
          const joints = fingerJoints(side, digit as 1 | 2 | 3 | 4 | 5);
          joints.forEach((joint, index) => {
            pose.joints![joint.name] = Math.max(joint.lower, Math.min(joint.upper, digit === 1 ? [0.35, 0.15, 0.15, 0.15][index] : [0.06, 0, 0.12, 0.15][index]));
          });
        }
      }
      this.applyPose(side, pose);
    }
    this.paintHighlight(frame, shape);
    this.cube.root.visible = !shape;
    this.cube.update(state, this.palette, frame.orientation, move, frame.angle);
    this.retintCube();
    this.model.updateMatrixWorld(true);
  }

  showState(state: string, orientation: Quaternion) {
    this.cube.update(state, this.palette, orientation);
    this.retintCube();
  }

  cancelGlide() {
    this.glideTween?.kill();
    this.glideTween = null;
  }

  /** Remember the camera before a calibrated view write. */
  beginShot() {
    this.cancelGlide();
    this.pendingShot = this.snapshot();
  }

  /** Tween to the camera the calibrated view just wrote, unless motion is reduced. */
  endShot(smooth: boolean) {
    const from = this.pendingShot;
    this.pendingShot = null;
    if (!from || !smooth) {
      this.onDemand();
      return;
    }
    const to = this.snapshot();
    const same = Math.abs(from.px - to.px) < 1e-4 && Math.abs(from.py - to.py) < 1e-4 && Math.abs(from.pz - to.pz) < 1e-4
      && Math.abs(from.tx - to.tx) < 1e-4 && Math.abs(from.ty - to.ty) < 1e-4 && Math.abs(from.tz - to.tz) < 1e-4
      && Math.abs(from.fov - to.fov) < 1e-3;
    if (same || this.reducedMotion()) {
      this.onDemand();
      return;
    }
    this.restore(from);
    const state = { ...from };
    this.glideTween = gsap.to(state, {
      px: to.px,
      py: to.py,
      pz: to.pz,
      tx: to.tx,
      ty: to.ty,
      tz: to.tz,
      fov: to.fov,
      duration: 0.72,
      ease: "power3.out",
      onUpdate: () => {
        this.restore(state);
        this.controls.update();
        this.onDemand();
      },
    });
  }

  private snapshot(): Shot {
    return {
      px: this.camera.position.x,
      py: this.camera.position.y,
      pz: this.camera.position.z,
      tx: this.controls.target.x,
      ty: this.controls.target.y,
      tz: this.controls.target.z,
      fov: this.camera.fov,
    };
  }

  private restore(shot: Shot) {
    this.camera.position.set(shot.px, shot.py, shot.pz);
    this.controls.target.set(shot.tx, shot.ty, shot.tz);
    this.camera.fov = shot.fov;
    this.camera.updateProjectionMatrix();
  }

  reset(view: "front" | "side" | "rear" | "wide" = "front") {
    this.camera.position.set(...(view === "front" ? [0.08, 0.52, 0.45] : view === "side" ? [-0.42, 0.66, 0.12] : view === "rear" ? [0.04, 0.55, -0.42] : [0.9, 0.82, 1.05]) as [number, number, number]);
    this.controls.target.copy(view === "wide" ? new Vector3(0, 0.3, 0) : CENTER);
    this.controls.update();
  }

  private applyPixelRatio() {
    const width = this.host.getBoundingClientRect().width || this.host.clientWidth;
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
    this.camera.position.add(this.parallax);
    try {
      this.renderer.render(this.scene, this.camera);
    } finally {
      this.camera.position.sub(this.parallax);
    }
  }

  dispose() {
    this.cancelGlide();
    this.host.removeEventListener("pointermove", this.onPointer);
    this.host.removeEventListener("pointerleave", this.onLeave);
    this.transparencyMedia?.removeEventListener("change", this.onTransparency);
    this.observer.disconnect();
    this.controls.dispose();
    this.backdrop?.dispose();
    this.diskMap?.dispose();
    this.envTarget?.dispose();
    const geometries = new Set<Mesh["geometry"]>();
    const materials = new Set<Mesh["material"]>();
    this.scene.traverse((node) => {
      if (!(node instanceof Mesh)) return;
      geometries.add(node.geometry);
      const list = Array.isArray(node.material) ? node.material : [node.material];
      list.forEach((material) => materials.add(material));
    });
    geometries.forEach((geometry) => geometry.dispose());
    materials.forEach((material) => {
      if (!Array.isArray(material)) material.dispose();
    });
    this.renderer.dispose();
  }
}
