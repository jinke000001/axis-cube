import { AmbientLight, ACESFilmicToneMapping, DirectionalLight, GridHelper, Group, HemisphereLight, Mesh, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, Quaternion, Scene, Vector3, WebGLRenderer, Object3D } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { CubeModel } from "../scene/cube-model";
import { MechanicalArm } from "../scene/arm";
import { DEFAULT_PALETTE, type Move, type Palette } from "../core/cube";
import { CENTER, type HandPose, type MotionFrame, type Side } from "../scene/motion";
import metadata from "../scene/finger-rig.json";
import { fingerJoints } from "../scene/finger-rig";
import { stagePixelRatio } from "./frame-budget";

/** U10 stage renderer. Idle cost and narrow-screen resolution differ from the sealed U9 view. */
export class StageView {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(36, 1, 0.01, 8);
  readonly renderer = new WebGLRenderer({ antialias: true, alpha: true });
  readonly cube = new CubeModel();
  readonly controls: OrbitControls;
  palette: Palette = DEFAULT_PALETTE;
  private observer: ResizeObserver;
  private model?: Group;
  private roots = {} as Record<Side, Object3D>;
  private joints = new Map<string, { node: Object3D; base: Quaternion; axis: Vector3; lower: number; upper: number }>();
  private arms = { left: new MechanicalArm("left"), right: new MechanicalArm("right") };
  private materials: MeshStandardMaterial[] = [];
  private highlight = new Map<Side, Map<number, MeshStandardMaterial[]>>();
  private readonly jointTurn = new Quaternion();
  private highlightKey = "";

  constructor(readonly host: HTMLElement) {
    this.applyPixelRatio();
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.25;
    this.renderer.domElement.setAttribute("role", "img");
    this.renderer.domElement.setAttribute("aria-label", "真实早期白色机械手三维样片，可拖动查看");
    host.append(this.renderer.domElement);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.copy(CENTER);
    this.controls.enablePan = false;
    this.controls.enableDamping = false;
    this.controls.minDistance = 0.25;
    this.controls.maxDistance = 1.8;
    this.controls.maxPolarAngle = Math.PI * 0.9;
    this.scene.add(new AmbientLight("#e2ebec", 0.6), new HemisphereLight("#dfeeff", "#1b201e", 2));
    for (const [color, intensity, position] of [["#fff3df", 3, [0.6, 1, 0.7]], ["#9dcde8", 2, [-0.6, 0.8, -0.4]], ["#ffffff", 1, [0, 0.2, -0.6]]] as const) {
      const light = new DirectionalLight(color, intensity);
      light.position.set(position[0], position[1], position[2]);
      this.scene.add(light);
    }
    this.scene.add(this.cube.root, this.arms.left.root, this.arms.right.root);
    const floor = new Mesh(new PlaneGeometry(4, 4), new MeshStandardMaterial({ color: "#10191d", metalness: 0.25, roughness: 0.65 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0.005;
    this.scene.add(floor);
    const grid = new GridHelper(2, 30, "#28393e", "#18282e");
    grid.position.y = 0.006;
    this.scene.add(grid);
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(host);
    this.resize();
    this.reset("front");
  }

  async load() {
    const gltf = await new GLTFLoader().loadAsync("/models/wuji-teaching/wuji-teaching-hands.glb");
    this.model = gltf.scene;
    this.scene.add(this.model);
    for (const side of ["left", "right"] as const) {
      const root = this.model.getObjectByName(`${side}_wuji`);
      if (!root) throw new Error("早期机械手资源不完整");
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
      const perFinger = new Map<number, MeshStandardMaterial[]>();
      this.highlight.set(side, perFinger);
      root.traverse((node) => {
        if (!(node instanceof Mesh)) return;
        const materials = (Array.isArray(node.material) ? node.material : [node.material]).map((material) => material.clone());
        node.material = Array.isArray(node.material) ? materials : materials[0];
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
        for (const material of materials) {
          if (!(material instanceof MeshStandardMaterial)) continue;
          this.materials.push(material);
          if (!digit) continue;
          if (!perFinger.has(digit)) perFinger.set(digit, []);
          perFinger.get(digit)!.push(material);
        }
      });
    }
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
    const key = shape ? "shape" : `${frame.active ?? ""}:${frame.activeFinger ?? ""}`;
    if (key === this.highlightKey) return;
    this.highlightKey = key;
    for (const side of ["left", "right"] as const) {
      for (const [digit, materials] of this.highlight.get(side)!) {
        const on = !shape && side === frame.active && digit === frame.activeFinger;
        for (const material of materials) {
          material.emissive.set(on ? "#356f7c" : "#000000");
          material.emissiveIntensity = 0.24;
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
    this.model.updateMatrixWorld(true);
  }

  ghost(enabled: boolean) {
    for (const material of this.materials) {
      material.transparent = enabled;
      material.opacity = enabled ? 0.25 : 1;
      material.depthWrite = !enabled;
      material.needsUpdate = true;
    }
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
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.observer.disconnect();
    this.controls.dispose();
    this.scene.traverse((node) => {
      if (node instanceof Mesh) node.geometry.dispose();
    });
    this.materials.forEach((material) => material.dispose());
    this.renderer.dispose();
  }
}
