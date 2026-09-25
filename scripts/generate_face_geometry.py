#!/usr/bin/env python3
"""
Phase 2 Iteration B — dense hybrid facial surface geometry generator.

MediaPipe landmarks are STRUCTURAL ANCHORS only.
Primary geometry is an adaptive dense point surface inside the head/face mask.
Delaunay builds topology; visible segments are a pruned subset.

Requires: pip install mediapipe opencv-python-headless numpy pillow scipy
"""

from __future__ import annotations

import json
import math
import random
import urllib.request
from collections import defaultdict
from pathlib import Path

import cv2
import mediapipe as mp
import numpy as np
from mediapipe.tasks.python import vision
from mediapipe.tasks.python.core import base_options
from scipy.spatial import Delaunay, cKDTree

ROOT = Path(__file__).resolve().parents[1]
PORTRAIT = ROOT / "public" / "assets" / "portrait" / "portrait-source.jpg"
OUTPUT = ROOT / "public" / "assets" / "portrait" / "face-geometry.json"
MODEL = ROOT / "scripts" / "models" / "face_landmarker.task"
MODEL_URL = (
    "https://storage.googleapis.com/mediapipe-models/"
    "face_landmarker/face_landmarker/float16/1/face_landmarker.task"
)

FEATURE_IDS = {
    "eye": 1,
    "brow": 2,
    "nose": 3,
    "lips": 4,
    "jaw": 5,
    "silhouette": 6,
    "hair": 7,
    "cheek": 8,
    "forehead": 9,
    "neck": 10,
    "surface": 11,
    "anchor": 12,
}
FEATURE_NAMES = {v: k for k, v in FEATURE_IDS.items()}

TARGET_POINTS = 8200
POISSON_BASE_RADIUS = 0.00405
DENSITY_FLOOR = 0.48
DENSITY_CEIL = 1.0
MAX_EDGE_LENGTH_FACTOR = 2.45
# Baked default visible fraction (runtime can retune from topologyEdges)
VISIBLE_LINE_DENSITY_DEFAULT = 0.22
SEED = 42

IMPORTANCE = {
    "eye": 0.95,
    "brow": 0.9,
    "nose": 0.88,
    "lips": 0.9,
    "silhouette": 0.75,
    "jaw": 0.72,
    "hair": 0.7,
    "forehead": 0.45,
    "cheek": 0.5,
    "neck": 0.4,
    "surface": 0.52,
    "anchor": 0.85,
}


def ensure_model() -> None:
    MODEL.parent.mkdir(parents=True, exist_ok=True)
    if MODEL.exists() and MODEL.stat().st_size > 1_000_000:
        return
    print(f"Downloading Face Landmarker model → {MODEL}")
    urllib.request.urlretrieve(MODEL_URL, MODEL)


def detect_landmarks(image_bgr: np.ndarray):
    ensure_model()
    rgb = cv2.cvtColor(image_bgr, cv2.COLOR_BGR2RGB)
    mp_image = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb)
    options = vision.FaceLandmarkerOptions(
        base_options=base_options.BaseOptions(model_asset_path=str(MODEL)),
        running_mode=vision.RunningMode.IMAGE,
        num_faces=1,
    )
    with vision.FaceLandmarker.create_from_options(options) as landmarker:
        result = landmarker.detect(mp_image)
    if not result.face_landmarks:
        raise RuntimeError("No face detected in portrait-source.jpg")
    return result.face_landmarks[0]


def connection_pairs(connections) -> list[tuple[int, int]]:
    return [(c.start, c.end) for c in connections]


def ordered_loops(pairs: list[tuple[int, int]]) -> list[list[int]]:
    adj: dict[int, list[int]] = defaultdict(list)
    for a, b in pairs:
        adj[a].append(b)
        adj[b].append(a)
    unused = set(pairs) | {(b, a) for a, b in pairs}
    loops: list[list[int]] = []

    def take_edge(u: int, v: int) -> bool:
        if (u, v) in unused:
            unused.discard((u, v))
            unused.discard((v, u))
            return True
        return False

    while unused:
        u, v = next(iter(unused))
        take_edge(u, v)
        path = [u, v]
        while True:
            cur = path[-1]
            nxt = None
            for cand in adj[cur]:
                if take_edge(cur, cand):
                    nxt = cand
                    break
            if nxt is None:
                break
            path.append(nxt)
            if nxt == path[0]:
                break
        if path[0] == path[-1] and len(path) > 2:
            path = path[:-1]
        loops.append(path)
    return loops


def resample_polyline(pts: np.ndarray, spacing: float, closed: bool) -> np.ndarray:
    if len(pts) < 2:
        return pts.copy()
    poly = np.vstack([pts, pts[:1]]) if closed else pts
    seg = np.linalg.norm(np.diff(poly[:, :2], axis=0), axis=1)
    total = float(seg.sum())
    if total < 1e-9:
        return pts.copy()
    count = max(len(pts), int(math.ceil(total / spacing)))
    out = []
    for i in range(count):
        target = (i / count) * total if closed else (i / max(count - 1, 1)) * total
        acc = 0.0
        for s in range(len(seg)):
            if acc + seg[s] >= target:
                t = 0.0 if seg[s] < 1e-9 else (target - acc) / seg[s]
                out.append(poly[s] * (1 - t) + poly[s + 1] * t)
                break
            acc += seg[s]
    return np.asarray(out, dtype=np.float64)


def build_subject_mask(image_bgr: np.ndarray) -> np.ndarray:
    h, w = image_bgr.shape[:2]
    img = image_bgr.astype(np.float32)
    corners = np.concatenate(
        [
            img[: max(1, h // 30), : max(1, w // 30)].reshape(-1, 3),
            img[: max(1, h // 30), -max(1, w // 30) :].reshape(-1, 3),
            img[-max(1, h // 30) :, : max(1, w // 30)].reshape(-1, 3),
            img[-max(1, h // 30) :, -max(1, w // 30) :].reshape(-1, 3),
        ],
        axis=0,
    )
    bg = np.median(corners, axis=0)
    dist = np.linalg.norm(img - bg, axis=2)
    thr = max(18.0, float(np.percentile(dist, 35)))
    mask = (dist > thr).astype(np.uint8) * 255
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7))
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, kernel, iterations=2)
    mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, kernel, iterations=1)
    n, labels, stats, _ = cv2.connectedComponentsWithStats(mask, connectivity=8)
    if n <= 1:
        return mask
    largest = 1 + int(np.argmax(stats[1:, cv2.CC_STAT_AREA]))
    return np.where(labels == largest, 255, 0).astype(np.uint8)


def build_face_hair_mask(
    subject_mask: np.ndarray, lm_xy: np.ndarray, chin_y: float
) -> tuple[np.ndarray, np.ndarray]:
    h, w = subject_mask.shape
    face = np.zeros((h, w), np.uint8)
    pts = np.stack([lm_xy[:, 0] * (w - 1), lm_xy[:, 1] * (h - 1)], axis=1).astype(
        np.int32
    )
    hull = cv2.convexHull(pts)
    cv2.fillConvexPoly(face, hull, 255)
    face = cv2.dilate(face, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (21, 21)))

    forehead_y = float(np.percentile(lm_xy[:, 1], 12))
    ys = np.linspace(0, 1, h)[:, None]
    xs = np.linspace(0, 1, w)[None, :]
    face_cx = float(lm_xy[:, 0].mean())
    face_w = float(lm_xy[:, 0].max() - lm_xy[:, 0].min())
    hair_band = (ys < forehead_y + 0.04) & (np.abs(xs - face_cx) < face_w * 0.95)
    hair = ((subject_mask > 0) & hair_band).astype(np.uint8) * 255

    neck_band = (
        (ys > chin_y - 0.01)
        & (ys < chin_y + 0.05)
        & (np.abs(xs - face_cx) < face_w * 0.55)
    )
    neck = ((subject_mask > 0) & neck_band).astype(np.uint8) * 255

    combined = cv2.bitwise_or(cv2.bitwise_or(face, hair), neck)
    combined = cv2.bitwise_and(combined, subject_mask)
    combined = cv2.morphologyEx(
        combined,
        cv2.MORPH_CLOSE,
        cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9)),
    )
    return combined, face


def build_anchors(lm: np.ndarray):
    """Return anchor xyz, features, constrained index pairs, debug MediaPipe index groups."""
    C = vision.FaceLandmarksConnections
    groups = {
        "eye": connection_pairs(C.FACE_LANDMARKS_LEFT_EYE)
        + connection_pairs(C.FACE_LANDMARKS_RIGHT_EYE)
        + connection_pairs(C.FACE_LANDMARKS_LEFT_IRIS)
        + connection_pairs(C.FACE_LANDMARKS_RIGHT_IRIS),
        "brow": connection_pairs(C.FACE_LANDMARKS_LEFT_EYEBROW)
        + connection_pairs(C.FACE_LANDMARKS_RIGHT_EYEBROW),
        "nose": connection_pairs(C.FACE_LANDMARKS_NOSE),
        "lips": connection_pairs(C.FACE_LANDMARKS_LIPS),
        "silhouette": connection_pairs(C.FACE_LANDMARKS_FACE_OVAL),
    }
    spacing = {
        "eye": 0.011,
        "brow": 0.012,
        "nose": 0.013,
        "lips": 0.011,
        "silhouette": 0.014,
    }

    xyz: list[np.ndarray] = []
    feats: list[str] = []
    constrained: list[tuple[int, int]] = []

    for i in range(len(lm)):
        xyz.append(lm[i].copy())
        feats.append("anchor")

    debug_groups = {
        "faceOval": sorted({i for a, b in groups["silhouette"] for i in (a, b)}),
        "leftEye": sorted(
            {i for a, b in connection_pairs(C.FACE_LANDMARKS_LEFT_EYE) for i in (a, b)}
        ),
        "rightEye": sorted(
            {i for a, b in connection_pairs(C.FACE_LANDMARKS_RIGHT_EYE) for i in (a, b)}
        ),
        "lips": sorted({i for a, b in groups["lips"] for i in (a, b)}),
        "nose": sorted({i for a, b in groups["nose"] for i in (a, b)}),
    }

    for feature, pairs in groups.items():
        for loop in ordered_loops(pairs):
            curve = lm[np.array(loop, dtype=int)]
            samples = resample_polyline(curve, spacing[feature], closed=True)
            start = len(xyz)
            for s in samples:
                p = s.copy()
                if p.shape[0] < 3:
                    p = np.array([p[0], p[1], 0.0])
                xyz.append(p)
                feats.append(feature)
            ids = list(range(start, len(xyz)))
            for a, b in zip(ids, ids[1:] + [ids[0]]):
                constrained.append((a, b))

    return (
        np.asarray(xyz, dtype=np.float64),
        feats,
        constrained,
        {k: [int(i) for i in v] for k, v in debug_groups.items()},
    )


def build_density_field(
    gray: np.ndarray, mask: np.ndarray, feature_xy: np.ndarray
) -> np.ndarray:
    h, w = gray.shape
    scale = 0.35
    small = cv2.resize(
        gray, (int(w * scale), int(h * scale)), interpolation=cv2.INTER_AREA
    )
    sh, sw = small.shape
    gx = cv2.Sobel(small, cv2.CV_32F, 1, 0, ksize=3)
    gy = cv2.Sobel(small, cv2.CV_32F, 0, 1, ksize=3)
    edge = cv2.magnitude(gx, gy)
    edge = np.clip(edge / (float(np.percentile(edge, 95)) + 1e-6), 0, 1)

    blur = cv2.GaussianBlur(small.astype(np.float32), (0, 0), 2.5)
    local = cv2.GaussianBlur((small.astype(np.float32) - blur) ** 2, (0, 0), 2.5)
    contrast = np.sqrt(np.maximum(local, 0))
    contrast = np.clip(contrast / (float(np.percentile(contrast, 95)) + 1e-6), 0, 1)

    feat_px = np.stack(
        [feature_xy[:, 0] * (sw - 1), feature_xy[:, 1] * (sh - 1)], axis=1
    )
    if len(feat_px) > 450:
        feat_px = feat_px[np.linspace(0, len(feat_px) - 1, 450).astype(int)]
    ys, xs = np.mgrid[0:sh, 0:sw]
    grid = np.stack([xs.ravel(), ys.ravel()], axis=1).astype(np.float64)
    dist, _ = cKDTree(feat_px).query(grid, k=1, workers=-1)
    dist = dist.reshape(sh, sw) / max(sw, sh)
    feat_term = np.exp(-dist / 0.035)

    dens = 0.28 + 0.34 * edge + 0.18 * contrast + 0.45 * feat_term
    dens = np.clip(dens, DENSITY_FLOOR, DENSITY_CEIL)
    dens = cv2.resize(dens.astype(np.float32), (w, h), interpolation=cv2.INTER_LINEAR)
    dens = np.where(mask > 0, np.maximum(dens, DENSITY_FLOOR), 0.0)
    return dens


def poisson_sample_mask(
    mask: np.ndarray, density: np.ndarray, target: int, rng: random.Random
) -> np.ndarray:
    h, w = mask.shape
    ys, xs = np.where(mask > 0)
    if len(xs) == 0:
        return np.zeros((0, 2), dtype=np.float64)

    step = max(1, int(math.sqrt(len(xs) / max(target * 12, 1))))
    candidates = []
    # Multi-pass jittered candidates for denser coverage
    for pass_id in range(3):
        offset = pass_id * 17
        for i in range(offset, len(xs), step):
            x = xs[i] / (w - 1) + rng.uniform(-0.6, 0.6) * step / (w - 1)
            y = ys[i] / (h - 1) + rng.uniform(-0.6, 0.6) * step / (h - 1)
            x = float(np.clip(x, 0, 1))
            y = float(np.clip(y, 0, 1))
            px = int(round(x * (w - 1)))
            py = int(round(y * (h - 1)))
            if mask[py, px] == 0:
                continue
            d = float(density[py, px])
            if d <= 0:
                continue
            candidates.append((x, y, d))
    rng.shuffle(candidates)

    cell = POISSON_BASE_RADIUS
    grid: dict[tuple[int, int], list[tuple[float, float, float]]] = defaultdict(list)
    accepted: list[tuple[float, float]] = []

    def nearby(x: float, y: float, r: float):
        for gy in range(int((y - r) / cell), int((y + r) / cell) + 1):
            for gx in range(int((x - r) / cell), int((x + r) / cell) + 1):
                yield from grid[(gx, gy)]

    for x, y, d in candidates:
        r = float(
            np.clip(
                POISSON_BASE_RADIUS / max(d, DENSITY_FLOOR),
                POISSON_BASE_RADIUS * 0.55,
                POISSON_BASE_RADIUS * 1.35,
            )
        )
        ok = True
        for ax, ay, ar in nearby(x, y, r):
            if (x - ax) ** 2 + (y - ay) ** 2 < (0.5 * (r + ar)) ** 2:
                ok = False
                break
        if not ok:
            continue
        accepted.append((x, y))
        grid[(int(x / cell), int(y / cell))].append((x, y, r))
        if len(accepted) >= target:
            break
    return np.asarray(accepted, dtype=np.float64)


def classify_feature(
    x: float, y: float, lm_xy: np.ndarray, face_mask: np.ndarray, shape: tuple[int, int], chin_y: float
) -> str:
    h, w = shape
    px = int(np.clip(round(x * (w - 1)), 0, w - 1))
    py = int(np.clip(round(y * (h - 1)), 0, h - 1))
    forehead_y = float(np.percentile(lm_xy[:, 1], 15))
    if face_mask[py, px] == 0:
        return "neck" if y > chin_y - 0.01 else "hair"
    min_y, max_y = float(lm_xy[:, 1].min()), float(lm_xy[:, 1].max())
    t = (y - min_y) / max(max_y - min_y, 1e-6)
    cx = float(lm_xy[:, 0].mean())
    if t < 0.28:
        return "forehead"
    if t > 0.78:
        return "jaw"
    if abs(x - cx) > 0.085:
        return "cheek"
    return "surface"


_Z_TREE: cKDTree | None = None
_Z_LM_XY: np.ndarray | None = None


def interpolate_z(
    xy: np.ndarray,
    lm_xy: np.ndarray,
    lm_z: np.ndarray,
    face_mask: np.ndarray,
    shape: tuple[int, int],
) -> float:
    global _Z_TREE, _Z_LM_XY
    if _Z_TREE is None or _Z_LM_XY is None or len(_Z_LM_XY) != len(lm_xy):
        _Z_TREE = cKDTree(lm_xy)
        _Z_LM_XY = lm_xy

    dists, idxs = _Z_TREE.query(xy, k=min(10, len(lm_xy)))
    dists = np.atleast_1d(np.asarray(dists, dtype=np.float64))
    idxs = np.atleast_1d(np.asarray(idxs, dtype=np.int64))
    weights = 1.0 / np.maximum(dists, 1e-5) ** 1.35
    z_idw = float(np.sum(weights * lm_z[idxs]) / np.sum(weights))

    h, w = shape
    px = int(np.clip(round(xy[0] * (w - 1)), 0, w - 1))
    py = int(np.clip(round(xy[1] * (h - 1)), 0, h - 1))
    z_min, z_max = float(lm_z.min()), float(lm_z.max())
    z_span = max(z_max - z_min, 1e-6)
    forehead_y = float(np.percentile(lm_xy[:, 1], 12))

    if face_mask[py, px] > 0:
        z = z_idw
    else:
        upper = lm_xy[:, 1] < forehead_y + 0.08
        if np.any(upper):
            ud, ui = cKDTree(lm_xy[upper]).query(xy, k=min(6, int(upper.sum())))
            ud = np.atleast_1d(np.asarray(ud, dtype=np.float64))
            ui = np.atleast_1d(np.asarray(ui, dtype=np.int64))
            uw = 1.0 / np.maximum(ud, 1e-5) ** 1.2
            z_face = float(np.sum(uw * lm_z[upper][ui]) / np.sum(uw))
        else:
            z_face = z_idw
        z_mean = float(lm_z.mean())
        t = float(np.clip((forehead_y - xy[1]) / 0.18, 0.0, 1.0))
        z = (1 - 0.2 * t) * z_face + (0.2 * t) * z_mean

    pad = 0.08 * z_span
    return float(np.clip(z, z_min - pad, z_max + pad))


def build_topology(
    img_xy: np.ndarray, mask: np.ndarray, constrained: list[tuple[int, int]]
) -> list[tuple[int, int]]:
    if len(img_xy) < 3:
        return []
    tri = Delaunay(img_xy)
    h, w = mask.shape

    def inside(x: float, y: float) -> bool:
        px = int(np.clip(round(x * (w - 1)), 0, w - 1))
        py = int(np.clip(round(y * (h - 1)), 0, h - 1))
        return mask[py, px] > 0

    edges: set[tuple[int, int]] = set()
    lengths: list[float] = []
    for simplex in tri.simplices:
        for a, b in (
            (simplex[0], simplex[1]),
            (simplex[1], simplex[2]),
            (simplex[2], simplex[0]),
        ):
            i, j = (int(a), int(b)) if a < b else (int(b), int(a))
            pa, pb = img_xy[i], img_xy[j]
            mid = 0.5 * (pa + pb)
            if not inside(float(pa[0]), float(pa[1])):
                continue
            if not inside(float(pb[0]), float(pb[1])):
                continue
            if not inside(float(mid[0]), float(mid[1])):
                continue
            length = float(np.linalg.norm(pa - pb))
            edges.add((i, j))
            lengths.append(length)

    if not lengths:
        return []
    max_len = float(np.median(lengths)) * MAX_EDGE_LENGTH_FACTOR
    pruned = {
        (a, b)
        for a, b in edges
        if float(np.linalg.norm(img_xy[a] - img_xy[b])) <= max_len
    }
    for a, b in constrained:
        if a >= len(img_xy) or b >= len(img_xy):
            continue
        i, j = (a, b) if a < b else (b, a)
        if float(np.linalg.norm(img_xy[i] - img_xy[j])) <= max_len * 1.35:
            pruned.add((i, j))
    return sorted(pruned)


def select_visible_segments(
    topology: list[tuple[int, int]],
    img_xy: np.ndarray,
    density: float,
    seed: int,
) -> list[tuple[int, int]]:
    if not topology:
        return []
    density = float(np.clip(density, 0.05, 1.0))
    scored = [
        (float(np.linalg.norm(img_xy[a] - img_xy[b])), a, b) for a, b in topology
    ]
    scored.sort(key=lambda t: t[0])
    keep_n = max(1, int(round(len(scored) * density)))
    chosen = scored[:keep_n]
    rng = random.Random(seed)
    band = scored[keep_n : min(len(scored), keep_n + max(1, keep_n // 5))]
    for i in range(min(len(chosen) // 10, len(band))):
        if rng.random() < 0.5 and chosen:
            chosen[rng.randrange(len(chosen))] = band[i]
    return [(a, b) for _, a, b in chosen]


def luminance_at(gray: np.ndarray, x: float, y: float) -> float:
    h, w = gray.shape
    px = int(np.clip(round(x * (w - 1)), 0, w - 1))
    py = int(np.clip(round(y * (h - 1)), 0, h - 1))
    return float(gray[py, px]) / 255.0


def main() -> None:
    rng = random.Random(SEED)
    random.seed(SEED)
    np.random.seed(SEED)

    image_bgr = cv2.imread(str(PORTRAIT), cv2.IMREAD_COLOR)
    if image_bgr is None:
        raise RuntimeError(f"Failed to read {PORTRAIT}")
    h, w = image_bgr.shape[:2]
    gray = cv2.cvtColor(image_bgr, cv2.COLOR_BGR2GRAY)

    print("Detecting MediaPipe landmarks…")
    landmarks = detect_landmarks(image_bgr)
    lm = np.array([[p.x, p.y, p.z] for p in landmarks], dtype=np.float64)
    lm_xy, lm_z = lm[:, :2], lm[:, 2]
    chin_y = float(lm_xy[:, 1].max())

    print("Building masks + density…")
    subject = build_subject_mask(image_bgr)
    head_mask, face_mask = build_face_hair_mask(subject, lm_xy, chin_y)
    anchor_xyz, anchor_feats, constrained, debug_mp = build_anchors(lm)
    density = build_density_field(gray, head_mask, anchor_xyz[:, :2])

    surface_target = max(4000, TARGET_POINTS - len(anchor_xyz))
    print(f"Poisson sampling ~{surface_target} surface points…")
    surface_xy = poisson_sample_mask(head_mask, density, surface_target, rng)

    # Merge: anchors first, then surface (skip if too close to an anchor)
    merge_r2 = (POISSON_BASE_RADIUS * 0.5) ** 2
    points_xyz: list[np.ndarray] = []
    features: list[str] = []
    importance: list[float] = []
    brightness: list[float] = []
    is_anchor_flags: list[int] = []

    anchor_tree = cKDTree(anchor_xyz[:, :2])

    for i, p in enumerate(anchor_xyz):
        xy = p[:2]
        z = float(lm_z[i]) if i < len(lm) else interpolate_z(xy, lm_xy, lm_z, face_mask, gray.shape)
        if i >= len(lm):
            z = interpolate_z(xy, lm_xy, lm_z, face_mask, gray.shape)
        feat = anchor_feats[i]
        lum = luminance_at(gray, float(xy[0]), float(xy[1]))
        bright = float(np.clip(0.5 + (1.0 - lum) * 0.25 + 0.08, 0.35, 0.95))
        points_xyz.append(np.array([xy[0], xy[1], z], dtype=np.float64))
        features.append(feat)
        importance.append(IMPORTANCE.get(feat, 0.7))
        brightness.append(bright)
        is_anchor_flags.append(1 if i < len(lm) or feat != "surface" else 1)

    # Mark only raw MediaPipe (first len(lm)) as true structural anchors for debug;
    # curve samples are structural helpers but isAnchor=1 for feature curves too is ok.
    # Reset: raw landmarks + curve samples that came from build_anchors are anchors guiding surface.
    for i in range(len(is_anchor_flags)):
        is_anchor_flags[i] = 1

    skipped = 0
    for xy in surface_xy:
        dist, _ = anchor_tree.query(xy, k=1)
        if float(dist) ** 2 < merge_r2:
            skipped += 1
            continue
        feat = classify_feature(
            float(xy[0]), float(xy[1]), lm_xy, face_mask, gray.shape, chin_y
        )
        z = interpolate_z(xy, lm_xy, lm_z, face_mask, gray.shape)
        lum = luminance_at(gray, float(xy[0]), float(xy[1]))
        bright = float(np.clip(0.48 + (1.0 - lum) * 0.22, 0.35, 0.9))
        # Soft importance from density
        px = int(np.clip(round(xy[0] * (w - 1)), 0, w - 1))
        py = int(np.clip(round(xy[1] * (h - 1)), 0, h - 1))
        dens = float(density[py, px])
        imp = float(
            np.clip(IMPORTANCE.get(feat, 0.5) * 0.65 + dens * 0.35, 0.25, 0.95)
        )
        points_xyz.append(np.array([xy[0], xy[1], z], dtype=np.float64))
        features.append(feat)
        importance.append(imp)
        brightness.append(bright)
        is_anchor_flags.append(0)

    xyz = np.stack(points_xyz, axis=0)
    img_xy = xyz[:, :2]
    print(f"Merged points: {len(xyz)} (skipped {skipped} near anchors)")

    # Remap constrained indices: they refer to anchor_xyz indices, which are prefix of points
    constrained_ok = [(a, b) for a, b in constrained if a < len(xyz) and b < len(xyz)]

    print("Building Delaunay topology…")
    topology = build_topology(img_xy, head_mask, constrained_ok)
    visible = select_visible_segments(
        topology, img_xy, VISIBLE_LINE_DENSITY_DEFAULT, SEED
    )

    # World transform
    cx, cy = float(lm_xy[:, 0].mean()), float(lm_xy[:, 1].mean())
    face_h = float(lm_xy[:, 1].max() - lm_xy[:, 1].min())
    scale = 1.85 / max(face_h, 1e-6)
    z_mean = float(xyz[:, 2].mean())
    z_span = float(xyz[:, 2].max() - xyz[:, 2].min())
    z_scale = 0.22 / max(z_span, 1e-6)

    home = np.zeros_like(xyz)
    home[:, 0] = (xyz[:, 0] - cx) * scale
    home[:, 1] = (cy - xyz[:, 1]) * scale
    home[:, 2] = -(xyz[:, 2] - z_mean) * z_scale

    # Clamp world Z subtly
    z_lim = float(np.percentile(np.abs(home[:, 2]), 99) * 1.05 + 1e-6)
    home[:, 2] = np.clip(home[:, 2], -z_lim, z_lim)

    topology_flat = [int(v) for e in topology for v in e]
    segments_flat = [int(v) for e in visible for v in e]

    # Anchor indices for debug: raw MediaPipe landmarks (first len(lm))
    anchor_indices = list(range(len(lm)))
    debug_landmark_indices = {
        name: [int(i) for i in idxs if i < len(xyz)] for name, idxs in debug_mp.items()
    }

    payload = {
        "version": 2,
        "meta": {
            "source": "portrait-source.jpg",
            "phase": "phase-2-iteration-b",
            "imageSize": [int(w), int(h)],
            "pointCount": int(len(home)),
            "topologyEdgeCount": int(len(topology)),
            "segmentCount": int(len(visible)),
            "visibleLineDensityDefault": VISIBLE_LINE_DENSITY_DEFAULT,
            "generator": "scripts/generate_face_geometry.py",
            "notes": (
                "homePositions are immutable rest poses. "
                "topologyEdges = full pruned neighborhood graph; "
                "segments = default visible subset (runtime may re-sample from topologyEdges). "
                "Source photograph is not rendered."
            ),
        },
        "featureNames": {str(k): v for k, v in FEATURE_NAMES.items()},
        "homePositions": [float(v) for v in home.reshape(-1)],
        "importance": [float(v) for v in importance],
        "brightness": [float(v) for v in brightness],
        "featureIds": [int(FEATURE_IDS[f]) for f in features],
        "isAnchor": [int(v) for v in is_anchor_flags],
        "anchorIndices": anchor_indices,
        "topologyEdges": topology_flat,
        "segments": segments_flat,
        "debugLandmarkIndices": debug_landmark_indices,
        "debugAllLandmarkPointIndices": anchor_indices,
    }

    def json_default(obj: object) -> object:
        if isinstance(obj, np.integer):
            return int(obj)
        if isinstance(obj, np.floating):
            return float(obj)
        if isinstance(obj, np.ndarray):
            return obj.tolist()
        raise TypeError(type(obj).__name__)

    OUTPUT.write_text(
        json.dumps(payload, separators=(",", ":"), default=json_default),
        encoding="utf-8",
    )
    kb = OUTPUT.stat().st_size / 1024
    print(
        f"Wrote {OUTPUT}\n"
        f"points={payload['meta']['pointCount']} "
        f"topologyEdges={payload['meta']['topologyEdgeCount']} "
        f"visibleSegments={payload['meta']['segmentCount']} "
        f"size={kb:.1f} KB"
    )


if __name__ == "__main__":
    main()
