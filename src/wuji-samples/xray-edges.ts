import { BufferAttribute, BufferGeometry, EdgesGeometry, Triangle, Vector3 } from "three";

const PRECISION = 10_000;
const BIAS = 0x80000000n;
const INT32_MIN = -2147483648;
const INT32_MAX = 2147483647;

// EdgesGeometry hashes every triangle edge as a string. On the teaching-hand
// model that costs about 270ms before the first x-ray frame. This builds the
// same line positions with integer keys. Coordinates that do not fit the
// packed key fall back to EdgesGeometry, so the lines stay identical.
export function createEdgesGeometry(geometry: BufferGeometry, thresholdAngle = 1): BufferGeometry {
  const positionAttr = geometry.getAttribute("position");
  if (!positionAttr) return new EdgesGeometry(geometry, thresholdAngle);

  const count = positionAttr.count;
  const packed = new Array<bigint>(count);
  for (let i = 0; i < count; i++) {
    const x = Math.round(positionAttr.getX(i) * PRECISION);
    const y = Math.round(positionAttr.getY(i) * PRECISION);
    const z = Math.round(positionAttr.getZ(i) * PRECISION);
    if (x < INT32_MIN || x > INT32_MAX || y < INT32_MIN || y > INT32_MAX || z < INT32_MIN || z > INT32_MAX) {
      return new EdgesGeometry(geometry, thresholdAngle);
    }
    const px = BigInt(x) + BIAS;
    const py = BigInt(y) + BIAS;
    const pz = BigInt(z) + BIAS;
    packed[i] = (px << 80n) | (py << 40n) | pz;
  }

  const thresholdDot = Math.cos((thresholdAngle * Math.PI) / 180);
  const indexAttr = geometry.getIndex();
  const indexCount = indexAttr ? indexAttr.count : count;
  const triangle = new Triangle();
  const normal = new Vector3();
  const endpoint0 = new Vector3();
  const endpoint1 = new Vector3();
  const indexArr = [0, 0, 0];
  const vertKeys = ["a", "b", "c"] as const;
  const edgeData = new Map<bigint, { index0: number; index1: number; normal: Vector3 } | null>();
  const vertices: number[] = [];

  for (let i = 0; i < indexCount; i += 3) {
    if (indexAttr) {
      indexArr[0] = indexAttr.getX(i);
      indexArr[1] = indexAttr.getX(i + 1);
      indexArr[2] = indexAttr.getX(i + 2);
    } else {
      indexArr[0] = i;
      indexArr[1] = i + 1;
      indexArr[2] = i + 2;
    }

    const { a, b, c } = triangle;
    a.fromBufferAttribute(positionAttr, indexArr[0]);
    b.fromBufferAttribute(positionAttr, indexArr[1]);
    c.fromBufferAttribute(positionAttr, indexArr[2]);
    const hashes = [packed[indexArr[0]], packed[indexArr[1]], packed[indexArr[2]]];
    if (hashes[0] === hashes[1] || hashes[1] === hashes[2] || hashes[2] === hashes[0]) continue;
    triangle.getNormal(normal);

    for (let j = 0; j < 3; j++) {
      const jNext = (j + 1) % 3;
      const hash = (hashes[j] << 120n) | hashes[jNext];
      const reverseHash = (hashes[jNext] << 120n) | hashes[j];
      const v0 = triangle[vertKeys[j]];
      const v1 = triangle[vertKeys[jNext]];
      const sibling = edgeData.get(reverseHash);
      if (sibling) {
        if (normal.dot(sibling.normal) <= thresholdDot) {
          vertices.push(v0.x, v0.y, v0.z, v1.x, v1.y, v1.z);
        }
        edgeData.set(reverseHash, null);
      } else if (!edgeData.has(hash)) {
        edgeData.set(hash, {
          index0: indexArr[j],
          index1: indexArr[jNext],
          normal: normal.clone(),
        });
      }
    }
  }

  for (const value of edgeData.values()) {
    if (!value) continue;
    endpoint0.fromBufferAttribute(positionAttr, value.index0);
    endpoint1.fromBufferAttribute(positionAttr, value.index1);
    vertices.push(endpoint0.x, endpoint0.y, endpoint0.z, endpoint1.x, endpoint1.y, endpoint1.z);
  }

  const edges = new BufferGeometry();
  edges.setAttribute("position", new BufferAttribute(new Float32Array(vertices), 3));
  return edges;
}
