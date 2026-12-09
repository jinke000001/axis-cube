import {
  BackSide,
  CanvasTexture,
  Color,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Scene,
  SphereGeometry,
  SRGBColorSpace,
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

/** A soft falloff so a flat finger reflects a silver band, not a hard white rectangle. */
function softPanel(core: string, edge: string, w: number, h: number, x: number, y: number, z: number) {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 128;
  const context = canvas.getContext("2d");
  if (context) {
    const gradient = context.createRadialGradient(128, 64, 8, 128, 64, 120);
    gradient.addColorStop(0, core);
    gradient.addColorStop(1, edge);
    context.fillStyle = edge;
    context.fillRect(0, 0, 256, 128);
    context.fillStyle = gradient;
    context.fillRect(0, 0, 256, 128);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  const mesh = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ map: texture, side: DoubleSide }));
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
      softPanel("#7f93a8", "#121820", 6.4, 1.5, 0.1, 1.7, 1.5),
      softPanel("#6d8298", "#10161c", 0.9, 3.2, -2.2, 0.9, 0.2),
      panel("#1a2430", 2.4, 1.6, 1.8, 0.7, -1.2),
      floor("#07090d", -0.4),
    );
    return scene;
  }
  scene.background = new Color("#f7fbfe");
  scene.add(
    new Mesh(new SphereGeometry(8, 32, 16), new MeshBasicMaterial({ color: "#f4f8fc", side: BackSide })),
    softPanel("#e7eef5", "#f7fbfe", 4.8, 1.4, 0.15, 2.05, 1.1),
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
    materials.forEach((material) => {
      if (material instanceof MeshBasicMaterial && material.map) material.map.dispose();
      material.dispose();
    });
  });
}
