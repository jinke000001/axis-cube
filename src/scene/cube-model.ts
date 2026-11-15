import {
  BoxGeometry,
  Color,
  EdgesGeometry,
  Group,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Quaternion,
  Vector3,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { COLORS, NORMALS, SLOTS, moveAffects, type Face, type Palette, type Move } from "../core/cube";
import { CENTER, CUBE_SIZE } from "./motion";
export type CubeFocusMode =
  | "off"
  | "cross"
  | "f2l"
  | "f2l-fr"
  | "f2l-fl"
  | "f2l-br"
  | "f2l-bl"
  | "oll"
  | "pll";
export class CubeModel {
  root = new Group();
  exploded = 0;
  readonly layerOutline: LineSegments;
  private xrayEnabled = false;
  private cubies: { group: Group; coord: Vector3; stickers: { mesh: Mesh; index: number }[] }[] = [];
  private bodies: Mesh[] = [];
  private xrayBodyEdges: LineSegments[] = [];
  private bodyMaterial: MeshStandardMaterial;
  private xrayBodyMaterial: MeshBasicMaterial;
  private xrayBodyEdgeMaterial: LineBasicMaterial;
  private layerOutlineMaterial: LineBasicMaterial;
  private zUnit = new Vector3(0, 0, 1);
  private layerAlignQuat = new Quaternion();
  private stickers: { mesh: Mesh; index: number }[] = [];
  private cache = "";
  private materials: Record<Face, MeshStandardMaterial>;
  private focusedMaterials: Record<Face, MeshStandardMaterial>;
  private dimmedMaterials: Record<Face, MeshStandardMaterial>;
  private unknown = new MeshStandardMaterial({
    color: "#394349",
    roughness: 0.7,
  });
  constructor() {
    this.root.position.copy(CENTER);
    const pitch = CUBE_SIZE / 3;
    const bodyGeometry = new RoundedBoxGeometry(
      pitch - 0.0012,
      pitch - 0.0012,
      pitch - 0.0012,
      3,
      0.0022,
    );
    this.bodyMaterial = new MeshStandardMaterial({
      color: "#161b1d",
      metalness: 0.2,
      roughness: 0.3,
    });
    this.xrayBodyMaterial = new MeshBasicMaterial({
      color: "#05070b",
      transparent: false,
      opacity: 1,
      depthWrite: true,
      depthTest: true,
      polygonOffset: true,
      polygonOffsetFactor: 2,
      polygonOffsetUnits: 2,
    });
    this.xrayBodyEdgeMaterial = new LineBasicMaterial({
      color: "#b4c0d0",
      transparent: true,
      opacity: 0.44,
      depthTest: true,
      depthWrite: false,
    });
    const sharedBodyEdgeGeo = new EdgesGeometry(bodyGeometry, 24);
    const layerBoxGeo = new BoxGeometry(1, 1, 1);
    const layerEdgeGeo = new EdgesGeometry(layerBoxGeo, 1);
    layerBoxGeo.dispose();
    this.layerOutlineMaterial = new LineBasicMaterial({
      color: "#ff3b30",
      transparent: true,
      opacity: 0.96,
      depthTest: true,
      depthWrite: false,
    });
    this.layerOutline = new LineSegments(layerEdgeGeo, this.layerOutlineMaterial);
    this.layerOutline.name = "__xray_layer_outline__";
    this.layerOutline.renderOrder = 4;
    this.layerOutline.visible = false;
    this.root.add(this.layerOutline);
    const stickerGeometry = new RoundedBoxGeometry(
      pitch - 0.004,
      pitch - 0.004,
      0.001,
      3,
      0.0028,
    );
    this.materials = Object.fromEntries(
      Object.entries(COLORS).map(([f, color]) => [
        f,
        new MeshStandardMaterial({ color, metalness: 0.03, roughness: 0.24 }),
      ]),
    ) as Record<Face, MeshStandardMaterial>;
    this.focusedMaterials = Object.fromEntries(
      Object.entries(COLORS).map(([f, color]) => [
        f,
        new MeshStandardMaterial({
          color,
          emissive: color,
          emissiveIntensity: 0.2,
          metalness: 0.02,
          roughness: 0.18,
        }),
      ]),
    ) as Record<Face, MeshStandardMaterial>;
    this.dimmedMaterials = Object.fromEntries(
      Object.entries(COLORS).map(([f, color]) => [
        f,
        new MeshStandardMaterial({
          color: new Color("#2c373f").lerp(new Color(color), 0.18),
          metalness: 0.05,
          roughness: 0.62,
        }),
      ]),
    ) as Record<Face, MeshStandardMaterial>;
    for (let x = -1; x <= 1; x++)
      for (let y = -1; y <= 1; y++)
        for (let z = -1; z <= 1; z++) {
          if (x === 0 && y === 0 && z === 0) continue;
          const group = new Group(),
            coord = new Vector3(x, y, z),
            cubieStickers: { mesh: Mesh; index: number }[] = [];
          const body = new Mesh(bodyGeometry, this.bodyMaterial);
          body.castShadow = true;
          body.receiveShadow = true;
          group.add(body);
          this.bodies.push(body);
          const bodyEdge = new LineSegments(sharedBodyEdgeGeo, this.xrayBodyEdgeMaterial);
          bodyEdge.name = "__xray_cube_body_edges__";
          bodyEdge.renderOrder = 1;
          bodyEdge.visible = false;
          body.add(bodyEdge);
          this.xrayBodyEdges.push(bodyEdge);
          for (const slot of SLOTS.filter(
            (s) =>
              s.position[0] === x && s.position[1] === y && s.position[2] === z,
          )) {
            const sticker = new Mesh(
              stickerGeometry,
              this.materials[slot.face],
            );
            sticker.name = "sticker-" + slot.index;
            sticker.position
              .set(...slot.normal)
              .multiplyScalar((pitch - 0.0007) / 2);
            sticker.quaternion.setFromUnitVectors(
              new Vector3(0, 0, 1),
              new Vector3(...slot.normal),
            );
            sticker.castShadow = true;
            sticker.receiveShadow = true;
            group.add(sticker);
            const item = { mesh: sticker, index: slot.index };
            this.stickers.push(item);
            cubieStickers.push(item);
          }
          this.root.add(group);
          this.cubies.push({ group, coord, stickers: cubieStickers });
        }
  }
  update(
    state: string,
    palette: Palette,
    orientation: Quaternion,
    turn?: Face | Move,
    angle = 0,
    focusMode: CubeFocusMode = "off",
  ) {
    this.root.quaternion.copy(orientation);
    const cache = `${state}|${JSON.stringify(palette)}|${focusMode}`;
    if (cache !== this.cache) {
      this.cache = cache;
      if (focusMode === "off") {
        for (const { mesh, index } of this.stickers)
          mesh.material =
            this.materials[palette[state[index] as Face]] ?? this.unknown;
      } else {
        const isPersonalFrame =
          state[4] === "U" &&
          state[13] === "R" &&
          state[22] === "F" &&
          state[31] === "D" &&
          state[40] === "L" &&
          state[49] === "B";
        const topColor: Face = isPersonalFrame ? "U" : "D";
        const bottomColor: Face = isPersonalFrame ? "D" : "U";
        const frontColor: Face = isPersonalFrame ? "F" : "B";
        const backColor: Face = isPersonalFrame ? "B" : "F";
        const rightColor: Face = "R";
        const leftColor: Face = "L";
        const f2lSides: readonly [Face, Face] =
          focusMode === "f2l-fl"
            ? [frontColor, leftColor]
            : focusMode === "f2l-br"
              ? [backColor, rightColor]
              : focusMode === "f2l-bl"
                ? [backColor, leftColor]
                : [frontColor, rightColor];

        for (const cubie of this.cubies) {
          const faces = cubie.stickers.map((s) => state[s.index] as Face);
          const isCenter = cubie.stickers.length === 1;
          const isCrossTarget =
            (isCenter && faces[0] === bottomColor) ||
            (faces.length === 2 && faces.includes(bottomColor));
          const isF2LPair =
            (faces.length === 3 &&
              faces.includes(bottomColor) &&
              faces.includes(f2lSides[0]) &&
              faces.includes(f2lSides[1])) ||
            (faces.length === 2 &&
              faces.includes(f2lSides[0]) &&
              faces.includes(f2lSides[1]));
          for (const { mesh, index } of cubie.stickers) {
            const logical = state[index] as Face;
            const mapped = palette[logical];
            if (!mapped || !this.materials[mapped]) {
              mesh.material = this.unknown;
              continue;
            }
            if (focusMode === "cross") {
              mesh.material = isCrossTarget
                ? this.focusedMaterials[mapped]
                : !isCenter
                  ? this.dimmedMaterials[mapped]
                  : this.materials[mapped];
            } else if (
              focusMode === "f2l" ||
              focusMode === "f2l-fr" ||
              focusMode === "f2l-fl" ||
              focusMode === "f2l-br" ||
              focusMode === "f2l-bl"
            ) {
              mesh.material = isF2LPair
                ? this.focusedMaterials[mapped]
                : !isCenter
                  ? this.dimmedMaterials[mapped]
                  : this.materials[mapped];
            } else if (focusMode === "oll") {
              mesh.material =
                cubie.coord.y === 1 && logical === topColor
                  ? this.focusedMaterials[mapped]
                  : !isCenter
                    ? this.dimmedMaterials[mapped]
                    : this.materials[mapped];
            } else {
              mesh.material =
                cubie.coord.y === 1
                  ? this.focusedMaterials[mapped]
                  : !isCenter && cubie.coord.y < 1
                    ? this.dimmedMaterials[mapped]
                    : this.materials[mapped];
            }
          }
        }
      }
    }
    const move = typeof turn === "string" ? { face: turn, turns: 1 as const, notation: turn } : turn;
    const n = move ? new Vector3(...NORMALS[move.face]) : new Vector3(),
      rotation = new Quaternion().setFromAxisAngle(n, angle);
    const spread = 1 + this.exploded * 0.72;
    for (const { group, coord } of this.cubies) {
      group.position.copy(coord).multiplyScalar((CUBE_SIZE / 3) * spread);
      group.quaternion.identity();
      if (move && moveAffects(move, coord.toArray())) {
        group.position.applyQuaternion(rotation);
        group.quaternion.copy(rotation);
      }
    }
    if (this.xrayEnabled && move) {
      const layers = move.layers ?? [1];
      const minL = Math.min(...layers);
      const maxL = Math.max(...layers);
      const pitch = CUBE_SIZE / 3;
      const lowBound =
        minL * spread * pitch - (minL === -1 ? 0.5 * pitch + 0.0012 : 0.495 * pitch);
      const highBound =
        maxL * spread * pitch + (maxL === 1 ? 0.5 * pitch + 0.0012 : 0.495 * pitch);
      const axialSpan = Math.max(0.001, highBound - lowBound);
      const centerOffset = (lowBound + highBound) * 0.5;
      const perpSpan = (2 * spread + 1) * pitch + 0.0024;
      this.layerAlignQuat.setFromUnitVectors(this.zUnit, n);
      this.layerOutline.position.copy(n).multiplyScalar(centerOffset);
      this.layerOutline.quaternion.copy(rotation).multiply(this.layerAlignQuat);
      this.layerOutline.scale.set(perpSpan, perpSpan, axialSpan);
      this.layerOutline.visible = true;
    } else {
      this.layerOutline.visible = false;
    }
  }
  setXrayMode(enabled: boolean) {
    this.xrayEnabled = enabled;
    for (const body of this.bodies) {
      body.material = enabled ? this.xrayBodyMaterial : this.bodyMaterial;
      body.renderOrder = 0;
    }
    for (const edge of this.xrayBodyEdges) {
      edge.visible = enabled;
    }
    if (!enabled) {
      this.layerOutline.visible = false;
    }
    for (const [face, color] of Object.entries(COLORS) as [Face, string][]) {
      const base = this.materials[face];
      base.transparent = false;
      base.opacity = 1;
      base.depthWrite = true;
      base.emissive.set(enabled ? color : "#000000");
      base.emissiveIntensity = enabled ? 0.16 : 0;
      base.needsUpdate = true;

      const focused = this.focusedMaterials[face];
      focused.transparent = false;
      focused.opacity = 1;
      focused.depthWrite = true;
      focused.emissive.set(color);
      focused.emissiveIntensity = enabled ? 0.32 : 0.2;
      focused.needsUpdate = true;

      const dimmed = this.dimmedMaterials[face];
      dimmed.transparent = false;
      dimmed.opacity = 1;
      dimmed.depthWrite = true;
      dimmed.emissive.set("#000000");
      dimmed.emissiveIntensity = 0;
      dimmed.needsUpdate = true;
    }
    this.unknown.transparent = false;
    this.unknown.opacity = 1;
    this.unknown.depthWrite = true;
    this.unknown.needsUpdate = true;
  }
  getFocusedStickerIndices(): number[] {
    const focusedSet = new Set<MeshStandardMaterial>(
      Object.values(this.focusedMaterials),
    );
    return this.stickers
      .filter(({ mesh }) => focusedSet.has(mesh.material as MeshStandardMaterial))
      .map(({ index }) => index)
      .sort((a, b) => a - b);
  }
  dispose() {
    const geometries = new Set<import("three").BufferGeometry>(),
      materials = new Set<import("three").Material>([
        this.unknown,
        this.bodyMaterial,
        this.xrayBodyMaterial,
        this.xrayBodyEdgeMaterial,
        this.layerOutlineMaterial,
        ...Object.values(this.materials),
        ...Object.values(this.focusedMaterials),
        ...Object.values(this.dimmedMaterials),
      ]);
    this.root.traverse((node) => {
      if (node instanceof Mesh || node instanceof LineSegments) {
        geometries.add(node.geometry);
        const list = Array.isArray(node.material) ? node.material : [node.material];
        for (const mat of list) materials.add(mat);
      }
    });
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
  }
}
