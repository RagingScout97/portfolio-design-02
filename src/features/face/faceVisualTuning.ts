/**
 * Phase 2D — GLB AvatarHead render styling.
 * Geometry stays untouched; tune appearance here only.
 */
export const FACE_VISUAL_TUNING = {
  /**
   * Point diameter in CSS pixels (physical ≈ this × devicePixelRatio, clamped).
   * Target: ~1–2px luminous pinpoints on desktop.
   */
  pointSize: 1.6,
  /** Base opacity for surface points before feature boost. */
  basePointOpacity: 0.55,
  /** Extra opacity/brightness for high-importance facial vertices (0–1). */
  featurePointBoost: 0.55,
  /** Head network line opacity — keep very low so points dominate. */
  lineOpacity: 0.055,
  /** Extra emphasis for silhouette / grazing-angle vertices in the point shader. */
  silhouetteBoost: 0.35,
  /** Eyeball point opacity (points only, no eyeball lines). */
  eyeballPointOpacity: 0.7,
  /** Eyeball point size in CSS pixels. */
  eyeballPointSize: 1.8,
  /** Uniform scale applied when extracting home positions. */
  headScale: 1,
  /** Soft cyan / pale-blue. */
  pointColor: "#7ecfff",
  lineColor: "#1a6a88",
  eyeballColor: "#9adfff",
} as const;

export type FaceVisualTuning = typeof FACE_VISUAL_TUNING;
