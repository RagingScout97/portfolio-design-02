# Face Lab

## Purpose

`/face-lab` is an isolated WebGL playground for the portrait experiment.

## Current status: Phase 2D — GLB Render Styling

Foundation geometry from **Phase 2C** (`model.glb` → `AvatarHead` native vertices + triangle edges).

This iteration changes **rendering only**:

- Soft circular pinpoint points (custom shader, ~1–2px, DPR-aware)
- **All** native edges drawn very faintly (no random edge deletion)
- Per-vertex geometric importance (curvature + facial bands)
- View-facing / silhouette weighting in the point shader
- Eyeball meshes as **points only** (no eyeball/cornea lines, no textures)

Visual acceptance pending human review.

## Tuning

Edit `src/features/face/faceVisualTuning.ts`:

- `pointSize`
- `basePointOpacity`
- `featurePointBoost`
- `lineOpacity`
- `silhouetteBoost`

## Debug

- `/face-lab` / `?debug=both`
- `?debug=points`
- `?debug=lines`

## Intentionally not implemented

- Mouse deformation, scroll, bloom, animation, portfolio UI
- Geometry reconstruction / MediaPipe / Delaunay
