import {
  Group,
  Mesh,
  MeshPhysicalMaterial,
  Quaternion,
  Vector3,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import {
  NORMALS,
  SLOTS,
  moveAffects,
  type Face,
  type Move,
  type Palette,
} from "../core/cube";
import { CENTER, CUBE_SIZE } from "../scene/motion";
import type { StageEdition, ThemeMode } from "./types";

const MERCURY_LACQUER_COLORS: Record<Face, string> = {
  U: "#edf1f6",
  R: "#c81d32",
  F: "#0a8e4c",
  D: "#eab40c",
  L: "#e45810",
  B: "#1250cf",
};

const ATELIER_ENAMEL_COLORS: Record<Face, string> = {
  U: "#f1f4f7",
  R: "#c92b39",
  F: "#159254",
  D: "#e6b81c",
  L: "#e0641c",
  B: "#1e5ec9",
};

/**
 * U11 physical-material CubeModel with identical geometry/motion semantics to
 * src/scene/cube-model.ts (kept untouched for U8/U9 frozen manifests).
 * Supports liquid-metal obsidian clearcoat (Mercury) and crisp gallery enamel (Atelier).
 */
export class SculpturalCubeModel {
  root = new Group();
  private cubies: { group: Group; coord: Vector3 }[] = [];
  private stickers: { mesh: Mesh; index: number }[] = [];
  private cache = "";
  private bodyMaterial: MeshPhysicalMaterial;
  private materials: Record<Face, MeshPhysicalMaterial>;
  private unknown: MeshPhysicalMaterial;

  constructor() {
    this.root.position.copy(CENTER);
    const pitch = CUBE_SIZE / 3;
    const bodyGeometry = new RoundedBoxGeometry(
      pitch - 0.0011,
      pitch - 0.0011,
      pitch - 0.0011,
      4,
      0.0024,
    );
    this.bodyMaterial = new MeshPhysicalMaterial({
      color: "#10141a",
      metalness: 0.78,
      roughness: 0.24,
      clearcoat: 0.75,
      clearcoatRoughness: 0.16,
      envMapIntensity: 1.35,
    });
    const stickerGeometry = new RoundedBoxGeometry(
      pitch - 0.0038,
      pitch - 0.0038,
      0.0011,
      4,
      0.0028,
    );
    this.unknown = new MeshPhysicalMaterial({
      color: "#38424d",
      metalness: 0.35,
      roughness: 0.45,
      clearcoat: 0.5,
    });
    this.materials = Object.fromEntries(
      Object.entries(MERCURY_LACQUER_COLORS).map(([face, color]) => [
        face,
        new MeshPhysicalMaterial({
          color,
          metalness: 0.14,
          roughness: 0.14,
          clearcoat: 1.0,
          clearcoatRoughness: 0.06,
          reflectivity: 0.95,
          envMapIntensity: 1.25,
        }),
      ]),
    ) as Record<Face, MeshPhysicalMaterial>;

    for (let x = -1; x <= 1; x++) {
      for (let y = -1; y <= 1; y++) {
        for (let z = -1; z <= 1; z++) {
          if (x === 0 && y === 0 && z === 0) continue;
          const group = new Group();
          const coord = new Vector3(x, y, z);
          const body = new Mesh(bodyGeometry, this.bodyMaterial);
          body.castShadow = true;
          body.receiveShadow = true;
          group.add(body);

          for (const slot of SLOTS.filter(
            (s) =>
              s.position[0] === x &&
              s.position[1] === y &&
              s.position[2] === z,
          )) {
            const sticker = new Mesh(
              stickerGeometry,
              this.materials[slot.face],
            );
            sticker.name = "sticker-" + slot.index;
            sticker.position
              .set(...slot.normal)
              .multiplyScalar((pitch - 0.0006) / 2);
            sticker.quaternion.setFromUnitVectors(
              new Vector3(0, 0, 1),
              new Vector3(...slot.normal),
            );
            sticker.castShadow = true;
            sticker.receiveShadow = true;
            group.add(sticker);
            this.stickers.push({ mesh: sticker, index: slot.index });
          }

          this.root.add(group);
          this.cubies.push({ group, coord });
        }
      }
    }
  }

  applyLook(edition: StageEdition, theme: ThemeMode, highAccuracyColors = false) {
    const useEnamel = edition === "atelier" || highAccuracyColors;
    const palette = useEnamel ? ATELIER_ENAMEL_COLORS : MERCURY_LACQUER_COLORS;

    if (useEnamel) {
      this.bodyMaterial.color.set(theme === "dark" ? "#161b21" : "#1c222a");
      this.bodyMaterial.metalness = 0.42;
      this.bodyMaterial.roughness = 0.32;
      this.bodyMaterial.clearcoat = 0.55;
      this.bodyMaterial.envMapIntensity = 0.95;
    } else {
      // Mercury Edition: obsidian anodized metal chassis + jewel glass clearcoat stickers
      this.bodyMaterial.color.set(theme === "dark" ? "#0d1117" : "#181f28");
      this.bodyMaterial.metalness = 0.86;
      this.bodyMaterial.roughness = 0.2;
      this.bodyMaterial.clearcoat = 0.9;
      this.bodyMaterial.clearcoatRoughness = 0.1;
      this.bodyMaterial.envMapIntensity = 1.45;
    }

    for (const face of Object.keys(this.materials) as Face[]) {
      const mat = this.materials[face];
      mat.color.set(palette[face]);
      if (useEnamel) {
        mat.metalness = 0.01;
        mat.roughness = 0.26;
        mat.clearcoat = 0.55;
        mat.clearcoatRoughness = 0.14;
        mat.envMapIntensity = 0.34;
      } else {
        // Glass-enamel jewel finish: deep saturated hues with crisp bevel clearcoat specular
        mat.metalness = 0.02;
        mat.roughness = 0.22;
        mat.clearcoat = 0.78;
        mat.clearcoatRoughness = 0.08;
        mat.envMapIntensity = 0.42;
      }
      mat.needsUpdate = true;
    }
    this.bodyMaterial.needsUpdate = true;
  }

  update(
    state: string,
    palette: Palette,
    orientation: Quaternion,
    turn?: Face | Move,
    angle = 0,
  ) {
    this.root.quaternion.copy(orientation);
    const cache = state + JSON.stringify(palette);
    if (cache !== this.cache) {
      this.cache = cache;
      for (const { mesh, index } of this.stickers) {
        mesh.material =
          this.materials[palette[state[index] as Face]] ?? this.unknown;
      }
    }
    const move =
      typeof turn === "string"
        ? { face: turn, turns: 1 as const, notation: turn }
        : turn;
    const n = move ? new Vector3(...NORMALS[move.face]) : new Vector3();
    const rotation = new Quaternion().setFromAxisAngle(n, angle);
    for (const { group, coord } of this.cubies) {
      group.position.copy(coord).multiplyScalar(CUBE_SIZE / 3);
      group.quaternion.identity();
      if (move && moveAffects(move, coord.toArray())) {
        group.position.applyQuaternion(rotation);
        group.quaternion.copy(rotation);
      }
    }
  }

  dispose() {
    const geometries = new Set<import("three").BufferGeometry>();
    const materials = new Set<MeshPhysicalMaterial>([
      this.bodyMaterial,
      this.unknown,
      ...Object.values(this.materials),
    ]);
    this.root.traverse((node) => {
      if (node instanceof Mesh) {
        geometries.add(node.geometry);
        if (node.material instanceof MeshPhysicalMaterial) {
          materials.add(node.material);
        }
      }
    });
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
  }
}
