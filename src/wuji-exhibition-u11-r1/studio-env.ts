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
  mesh.lookAt(0, 0.35, 0);
  return mesh;
}

function floor(color: string, y: number) {
  const mesh = new Mesh(
    new PlaneGeometry(8, 8),
    new MeshBasicMaterial({ color, side: DoubleSide }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = y;
  return mesh;
}

/** Programmatic softbox cyclorama. No external HDRI. */
export function buildStudio(theme: GalleryTheme) {
  const scene = new Scene();
  if (theme === "obsidian") {
    scene.background = new Color("#101722");
    scene.add(
      new Mesh(new SphereGeometry(8, 32, 16), new MeshBasicMaterial({ color: "#1c2633", side: BackSide })),
      panel("#b7c6d6", 3.4, 0.7, 0.05, 2.3, 0.2),
      panel("#9eb0c4", 2.2, 0.28, 0, 1.45, 1.7),
      panel("#c5d4e4", 1.1, 1.8, -1.9, 1.05, 0.9),
      panel("#d5dee8", 0.22, 1.7, 1.7, 1.1, -0.4),
      panel("#7f97b8", 2.4, 0.36, -0.1, 1.15, -2.1),
      floor("#0c1118", -0.45),
    );
    return scene;
  }
  scene.background = new Color("#e7eef5");
  const dome = new Mesh(
    new SphereGeometry(6.5, 40, 24),
    new MeshBasicMaterial({ color: "#f5f8fb", side: DoubleSide }),
  );
  scene.add(
    dome,
    panel("#ffffff", 2.8, 0.9, 0.15, 2.55, 0.7),
    panel("#d7e4f2", 1.15, 1.7, -2.15, 1.25, 0.35),
    panel("#b7c6d4", 1.2, 1.15, 2.25, 0.85, -0.55),
    floor("#d5dee8", -0.7),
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
