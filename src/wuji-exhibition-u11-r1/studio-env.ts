import {
  BackSide,
  Color,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Scene,
  SphereGeometry,
} from "three";
import type { GalleryTheme } from "./materials";

function panel(color: string, w: number, h: number, x: number, y: number, z: number) {
  const mesh = new Mesh(
    new PlaneGeometry(w, h),
    new MeshBasicMaterial({ color, side: DoubleSide }),
  );
  mesh.position.set(x, y, z);
  mesh.lookAt(0, 0.32, 0);
  return mesh;
}

function floor(color: string, y: number) {
  const mesh = new Mesh(
    new PlaneGeometry(10, 10),
    new MeshBasicMaterial({ color, side: DoubleSide }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = y;
  return mesh;
}

/** Softbox cyclorama with real dark bands, so chrome is not a white cutout. */
export function buildStudio(theme: GalleryTheme) {
  const scene = new Scene();
  if (theme === "obsidian") {
    scene.background = new Color("#0c1218");
    scene.add(
      new Mesh(new SphereGeometry(8, 32, 16), new MeshBasicMaterial({ color: "#101820", side: BackSide })),
      panel("#8ea4b8", 4.2, 0.55, 0.1, 1.7, 1.35),
      panel("#6d8298", 0.55, 2.1, -2.05, 0.9, 0.2),
      panel("#1a2430", 2.4, 1.6, 1.8, 0.7, -1.2),
      floor("#07090d", -0.4),
    );
    return scene;
  }
  scene.background = new Color("#f7fbfe");
  scene.add(
    new Mesh(new SphereGeometry(8, 32, 16), new MeshBasicMaterial({ color: "#f4f8fc", side: BackSide })),
    panel("#ffffff", 3.6, 0.55, 0.2, 2.15, 0.8),
    panel("#d5e6f4", 1.3, 1.8, -2.1, 1.15, 0.3),
    panel("#e7eef6", 1.6, 1.2, 2.15, 0.7, -0.5),
    floor("#e3ebf3", -0.45),
  );
  return scene;
}

export function disposeStudio(scene: Scene) {
  scene.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    node.geometry.dispose();
    const materials = Array.isArray(node.material) ? node.material : [node.material];
    materials.forEach((material) => material.dispose());
  });
}
