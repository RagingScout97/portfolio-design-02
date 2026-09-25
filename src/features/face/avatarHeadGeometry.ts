import {
  Box3,
  BufferGeometry,
  Matrix3,
  Mesh,
  Object3D,
  Vector3,
} from "three";

import type { AvatarHeadGeometryData } from "@/types/face-geometry";

import { FACE_VISUAL_TUNING } from "./faceVisualTuning";

const HEAD_MATCH = /avatarhead/i;
const EYEBALL_MATCH = /eyeball/i;

function materialNameOf(mesh: Mesh): string {
  return Array.isArray(mesh.material)
    ? mesh.material.map((m) => m.name).join(" ")
    : (mesh.material?.name ?? "");
}

export function findAvatarHeadMesh(root: Object3D): Mesh | null {
  let found: Mesh | null = null;
  root.traverse((obj) => {
    if (found || !(obj instanceof Mesh)) {
      return;
    }
    if (
      HEAD_MATCH.test(obj.name) ||
      HEAD_MATCH.test(materialNameOf(obj))
    ) {
      found = obj;
    }
  });
  return found;
}

export function findEyeballMeshes(root: Object3D): Mesh[] {
  const meshes: Mesh[] = [];
  root.traverse((obj) => {
    if (!(obj instanceof Mesh)) {
      return;
    }
    if (
      EYEBALL_MATCH.test(obj.name) ||
      EYEBALL_MATCH.test(materialNameOf(obj))
    ) {
      meshes.push(obj);
    }
  });
  return meshes;
}

function edgeKey(a: number, b: number): string {
  return a < b ? `${a}_${b}` : `${b}_${a}`;
}

export function extractUniqueEdges(index: ArrayLike<number>): Uint32Array {
  const seen = new Set<string>();
  const pairs: number[] = [];

  for (let i = 0; i < index.length; i += 3) {
    const a = Number(index[i]);
    const b = Number(index[i + 1]);
    const c = Number(index[i + 2]);
    for (const [u, v] of [
      [a, b],
      [b, c],
      [c, a],
    ] as const) {
      const key = edgeKey(u, v);
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      pairs.push(u, v);
    }
  }

  return Uint32Array.from(pairs);
}

type BakeResult = {
  positions: Float32Array;
  normals: Float32Array;
  center: Vector3;
  box: Box3;
};

/** Bake mesh positions/normals into world space (does not mutate source geometry). */
function bakeMeshWorld(
  mesh: Mesh,
  center: Vector3 | null,
  scale: number,
): BakeResult {
  mesh.updateWorldMatrix(true, false);
  const source = mesh.geometry as BufferGeometry;
  const positionAttr = source.getAttribute("position");
  if (!positionAttr) {
    throw new Error(`Mesh "${mesh.name}" has no position attribute`);
  }

  // Ensure normals exist for weighting / shaders
  if (!source.getAttribute("normal")) {
    source.computeVertexNormals();
  }
  const normalAttr = source.getAttribute("normal");

  const count = positionAttr.count;
  const positions = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3);
  const worldPos = new Vector3();
  const worldNrm = new Vector3();
  const normalMatrix = new Matrix3().getNormalMatrix(mesh.matrixWorld);

  for (let i = 0; i < count; i += 1) {
    worldPos.fromBufferAttribute(positionAttr, i);
    worldPos.applyMatrix4(mesh.matrixWorld);
    positions[i * 3] = worldPos.x;
    positions[i * 3 + 1] = worldPos.y;
    positions[i * 3 + 2] = worldPos.z;

    if (normalAttr) {
      worldNrm.fromBufferAttribute(normalAttr, i);
      worldNrm.applyMatrix3(normalMatrix).normalize();
    } else {
      worldNrm.set(0, 0, 1);
    }
    normals[i * 3] = worldNrm.x;
    normals[i * 3 + 1] = worldNrm.y;
    normals[i * 3 + 2] = worldNrm.z;
  }

  const box = new Box3();
  const tmp = new Vector3();
  for (let i = 0; i < count; i += 1) {
    tmp.fromArray(positions, i * 3);
    box.expandByPoint(tmp);
  }

  const useCenter = center ?? box.getCenter(new Vector3());
  for (let i = 0; i < count; i += 1) {
    positions[i * 3]! = (positions[i * 3]! - useCenter.x) * scale;
    positions[i * 3 + 1]! = (positions[i * 3 + 1]! - useCenter.y) * scale;
    positions[i * 3 + 2]! = (positions[i * 3 + 2]! - useCenter.z) * scale;
  }

  // Recompute box after centering
  box.makeEmpty();
  for (let i = 0; i < count; i += 1) {
    tmp.fromArray(positions, i * 3);
    box.expandByPoint(tmp);
  }

  return { positions, normals, center: useCenter, box };
}

/**
 * Geometric feature importance from curvature + facial band heuristics.
 * Does not move vertices — attribute only.
 */
export function computeVertexImportance(
  positions: Float32Array,
  normals: Float32Array,
  edges: Uint32Array,
  box: Box3,
): Float32Array {
  const count = positions.length / 3;
  const curvature = new Float32Array(count);
  const degree = new Float32Array(count);

  // Neighbor normal disagreement as curvature proxy
  for (let i = 0; i < edges.length; i += 2) {
    const a = edges[i]!;
    const b = edges[i + 1]!;
    const a3 = a * 3;
    const b3 = b * 3;
    const dot =
      normals[a3]! * normals[b3]! +
      normals[a3 + 1]! * normals[b3 + 1]! +
      normals[a3 + 2]! * normals[b3 + 2]!;
    const disagree = 1 - Math.min(1, Math.max(-1, dot));
    curvature[a]! += disagree;
    curvature[b]! += disagree;
    degree[a]! += 1;
    degree[b]! += 1;
  }

  let maxCurv = 1e-6;
  for (let i = 0; i < count; i += 1) {
    curvature[i] = degree[i]! > 0 ? curvature[i]! / degree[i]! : 0;
    maxCurv = Math.max(maxCurv, curvature[i]!);
  }

  const size = new Vector3();
  box.getSize(size);
  const minY = box.min.y;
  const height = Math.max(size.y, 1e-6);
  const centerX = (box.min.x + box.max.x) * 0.5;
  const halfW = Math.max(size.x * 0.5, 1e-6);

  // Boundary strength: vertices near the XY silhouette of the head AABB ring
  // Approximate with high |x| or extreme y relative to face oval
  const importance = new Float32Array(count);
  for (let i = 0; i < count; i += 1) {
    const x = positions[i * 3]!;
    const y = positions[i * 3 + 1]!;
    const z = positions[i * 3 + 2]!;
    const t = (y - minY) / height; // 0 chin → 1 crown
    const nx = Math.abs(x - centerX) / halfW;

    // Facial vertical bands (approximate anthropometry on a typical head mesh)
    let band = 0.15;
    if (t > 0.12 && t < 0.28) {
      band = 0.85; // jaw / chin
    } else if (t >= 0.28 && t < 0.42) {
      band = 0.95; // lips / mouth
    } else if (t >= 0.42 && t < 0.55) {
      band = 0.9; // nose
    } else if (t >= 0.55 && t < 0.68) {
      band = 1.0; // eyes / sockets
    } else if (t >= 0.68 && t < 0.78) {
      band = 0.88; // brow
    } else if (t >= 0.78) {
      band = 0.35; // forehead / hair — quieter
    }

    // Emphasize medial face for nose/lips, lateral for cheeks quieter
    const medial = 1 - Math.min(1, nx * 1.1);
    const lateralSilhouette = Math.pow(Math.min(1, Math.max(0, nx - 0.55) / 0.45), 1.2);

    const curv = curvature[i]! / maxCurv;
    // Front bias: vertices facing +Z (camera) slightly preferred in static weight
    const front = Math.max(0, normals[i * 3 + 2]!);

    const feature =
      curv * 0.45 +
      band * 0.35 * (0.45 + 0.55 * medial) +
      lateralSilhouette * 0.25 +
      front * 0.08;

    // Smooth cheeks: mid bands + low curvature → suppress
    const smoothCheek =
      t > 0.35 && t < 0.62 && nx > 0.25 && nx < 0.7 && curv < 0.25;
    const value = smoothCheek ? feature * 0.45 : feature;

    importance[i] = Math.min(1, Math.max(0.08, value));
    // Keep z unused warning silent
    void z;
  }

  return importance;
}

/**
 * Extract AvatarHead home buffers + full native edges + eyeball points.
 * Does not mutate GLB geometry.
 */
export function extractAvatarHeadGeometry(
  headMesh: Mesh,
  eyeballMeshes: Mesh[],
  headScale: number = FACE_VISUAL_TUNING.headScale,
): AvatarHeadGeometryData {
  const baked = bakeMeshWorld(headMesh, null, headScale);
  const source = headMesh.geometry as BufferGeometry;
  const indexAttr = source.getIndex();
  if (!indexAttr) {
    throw new Error("AvatarHead mesh has no index buffer");
  }

  const nativeEdges = extractUniqueEdges(indexAttr.array);
  const importance = computeVertexImportance(
    baked.positions,
    baked.normals,
    nativeEdges,
    baked.box,
  );

  // Eyeballs share the same centering frame as the head
  const eyePosChunks: Float32Array[] = [];
  const eyeNrmChunks: Float32Array[] = [];
  let eyeballCount = 0;
  for (const eye of eyeballMeshes) {
    const eyeBake = bakeMeshWorld(eye, baked.center, headScale);
    eyePosChunks.push(eyeBake.positions);
    eyeNrmChunks.push(eyeBake.normals);
    eyeballCount += eyeBake.positions.length / 3;
  }
  const eyeballPositions = new Float32Array(eyeballCount * 3);
  const eyeballNormals = new Float32Array(eyeballCount * 3);
  let offset = 0;
  for (let c = 0; c < eyePosChunks.length; c += 1) {
    eyeballPositions.set(eyePosChunks[c]!, offset);
    eyeballNormals.set(eyeNrmChunks[c]!, offset);
    offset += eyePosChunks[c]!.length;
  }

  return {
    vertexCount: baked.positions.length / 3,
    triangleCount: indexAttr.count / 3,
    nativeEdgeCount: nativeEdges.length / 2,
    homePositions: baked.positions,
    homeNormals: baked.normals,
    importance,
    nativeEdges,
    eyeballPositions,
    eyeballNormals,
    eyeballCount,
  };
}
