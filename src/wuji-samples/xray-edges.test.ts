import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { BoxGeometry, BufferGeometry, EdgesGeometry, Float32BufferAttribute, Mesh } from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { createEdgesGeometry } from "./xray-edges";

function positions(geometry: BufferGeometry): Float32Array {
  return geometry.getAttribute("position").array as Float32Array;
}

function expectSameEdges(geometry: BufferGeometry, thresholdAngle: number) {
  const fast = positions(createEdgesGeometry(geometry, thresholdAngle));
  const slow = positions(new EdgesGeometry(geometry, thresholdAngle));
  expect(fast.length).toBe(slow.length);
  for (let i = 0; i < fast.length; i++) expect(fast[i]).toBe(slow[i]);
}

describe("createEdgesGeometry", () => {
  it("matches EdgesGeometry on indexed and non-indexed meshes", () => {
    expectSameEdges(new BoxGeometry(1, 1, 1), 1);
    expectSameEdges(new BoxGeometry(0.2, 0.3, 0.4), 24);
    expectSameEdges(new RoundedBoxGeometry(0.08, 0.08, 0.08, 3, 0.004), 24);
    const soup = new BufferGeometry();
    soup.setAttribute(
      "position",
      new Float32BufferAttribute(
        [0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1, 0, 1, 0],
        3,
      ),
    );
    expectSameEdges(soup, 24);
  });

  it("matches EdgesGeometry for every teaching-hand mesh at the x-ray angle", async () => {
    const file = readFileSync(resolve("public/models/wuji-teaching/wuji-teaching-hands.glb"));
    const bytes = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    const gltf = await new Promise<GLTF>((resolvePromise, reject) => {
      loader.parse(bytes, "", resolvePromise, reject);
    });
    const meshes: Mesh[] = [];
    gltf.scene.traverse((node) => {
      if (node instanceof Mesh) meshes.push(node);
    });
    expect(meshes.length).toBe(52);
    for (const mesh of meshes) expectSameEdges(mesh.geometry, 24);
  });
});
