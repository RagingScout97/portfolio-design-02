export type FaceLabDebugMode = "points" | "lines" | "both" | null;

/** Extracted AvatarHead buffers — immutable home positions for later deformation. */
export type AvatarHeadGeometryData = {
  vertexCount: number;
  triangleCount: number;
  nativeEdgeCount: number;
  /** Immutable rest positions [x,y,z,...] centered head space */
  homePositions: Float32Array;
  /** Per-vertex unit normals in the same space */
  homeNormals: Float32Array;
  /** Per-vertex visual importance 0–1 (features higher, smooth areas lower) */
  importance: Float32Array;
  /** All unique native undirected edges (index pairs) — fully rendered, subtly */
  nativeEdges: Uint32Array;
  /** Eyeball surface points only (no lines) */
  eyeballPositions: Float32Array;
  eyeballNormals: Float32Array;
  eyeballCount: number;
};
