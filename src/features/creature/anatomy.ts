/**
 * The cat's body plan as a graph: a wireframe globe plus face features placed
 * on the sphere (θ = longitude, 0 faces the viewer; φ = latitude, + is up).
 * `shapeFace` re-poses the feature nodes for an expression every frame.
 */

export const LAT = 10;
export const LON = 22;
export const SQUASH = 0.93;

export const EYE_TH = 0.4;
export const EYE_PH = 0.04;
export const EYE_W = 0.24;
export const EYE_H = 0.29;
const EYE_N = 18;
export const IRIS_R = 0.15;
const IRIS_N = 12;
const MOUTH_N = 13;
const MOUTH_PH = -0.34;
const NOSE_PH = -0.18;
const EAR_N = 9;
const WHISKER_N = 3;
export const TAIL_N = 12;

/** Expression knobs. Pairs are [left, right]. */
export type Face = {
  open: [number, number];
  happy: [number, number]; // ^ ^
  squeeze: [number, number]; // > <
  sleep: number; // ‿ ‿
  pupil: number;
  lookX: number;
  lookY: number;
  dizzy: boolean;
  joy: number; // depth of the "w"
  mouthOpen: number; // "o" size
  chew: number;
  frown: number;
  earFlat: number;
  earFlick: [number, number];
  whiskerDroop: number;
  whiskerTwitch: [number, number];
  /** 0..1: pupils narrow to vertical slits (angry). */
  slit: number;
};

export type Anatomy = {
  th: Float32Array;
  ph: Float32Array;
  rad: Float32Array;
  edges: Uint16Array;
  total: number;
  body: number; // globe nodes are [0, body)
  eyes: [number, number];
  irises: [number, number];
  mouth: number;
  nose: number;
  ears: [number, number];
  whiskers: number[]; // 6 chains, left three then right three
  tail: number; // tail nodes [tail, total) are posed in 2D, not on the sphere
  sizes: { eye: number; iris: number; mouth: number; nose: number; ear: number; whisker: number };
};

export function buildAnatomy(): Anatomy {
  const th: number[] = [];
  const ph: number[] = [];
  const rad: number[] = [];
  const edges: number[] = [];
  const add = (t: number, p: number, r = 1) => {
    th.push(t);
    ph.push(p);
    rad.push(r);
    return th.length - 1;
  };
  const chain = (n: number, closed: boolean) => {
    const start = th.length;
    for (let k = 0; k < n; k++) add(0, 0, 1.01);
    for (let k = 0; k < n - (closed ? 0 : 1); k++) edges.push(start + k, start + ((k + 1) % n));
    return start;
  };

  const top = add(0, Math.PI / 2);
  const grid: number[][] = [];
  for (let k = 1; k < LAT; k++) {
    const row: number[] = [];
    for (let j = 0; j < LON; j++) row.push(add((j / LON) * Math.PI * 2, Math.PI / 2 - (k / LAT) * Math.PI));
    grid.push(row);
  }
  const bottom = add(0, -Math.PI / 2);
  for (let k = 0; k < grid.length; k++) {
    for (let j = 0; j < LON; j++) {
      edges.push(grid[k][j], grid[k][(j + 1) % LON]);
      if (k + 1 < grid.length) edges.push(grid[k][j], grid[k + 1][j]);
    }
  }
  for (let j = 0; j < LON; j += 2) {
    edges.push(top, grid[0][j]);
    edges.push(bottom, grid[grid.length - 1][j]);
  }
  const body = th.length;

  const eyes: [number, number] = [chain(EYE_N, true), chain(EYE_N, true)];
  const irises: [number, number] = [chain(IRIS_N, true), chain(IRIS_N, true)];
  const mouth = chain(MOUTH_N, false);
  const nose = chain(3, true);
  const ears: [number, number] = [chain(EAR_N, false), chain(EAR_N, false)];
  const whiskers: number[] = [];
  for (let w = 0; w < 6; w++) whiskers.push(chain(WHISKER_N, false));
  const tail = chain(TAIL_N, false);

  return {
    th: Float32Array.from(th),
    ph: Float32Array.from(ph),
    rad: Float32Array.from(rad),
    edges: Uint16Array.from(edges),
    total: th.length,
    body,
    eyes,
    irises,
    mouth,
    nose,
    ears,
    whiskers,
    tail,
    sizes: { eye: EYE_N, iris: IRIS_N, mouth: MOUTH_N, nose: 3, ear: EAR_N, whisker: WHISKER_N },
  };
}

/** Pose every face node on the sphere for the given expression. */
export function shapeFace(a: Anatomy, f: Face, t: number) {
  const { th, ph, rad } = a;

  for (let e = 0; e < 2; e++) {
    const side = e === 0 ? -1 : 1;
    const o = Math.max(0.05, f.open[e]);
    const h = f.happy[e];
    const q = f.squeeze[e];
    const s = f.sleep;
    const wE = Math.max(0, 1 - h - q - s);
    const sum = wE + h + q + s || 1;
    const start = a.eyes[e];
    for (let k = 0; k < EYE_N; k++) {
      const ang = (k / EYE_N) * Math.PI * 2;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const x =
        ca * EYE_W * wE +
        ca * EYE_W * 0.95 * h + // ^
        side * (2 * Math.abs(sa) - 1) * EYE_W * 0.7 * q + // > <
        ca * EYE_W * 0.9 * s; // ‿
      const y =
        sa * EYE_H * o * wE +
        ((1 - ca * ca) * EYE_H * 0.45 - EYE_H * 0.15) * h +
        sa * EYE_H * 0.55 * q +
        (-(1 - ca * ca) * EYE_H * 0.32 + EYE_H * 0.05) * s;
      th[start + k] = side * EYE_TH + x / sum;
      ph[start + k] = EYE_PH + y / sum;
    }

    const ir = a.irises[e];
    const r = IRIS_R * f.pupil;
    const ox = f.dizzy ? Math.cos(t * 8 + side) * 0.08 : f.lookX * 0.09;
    const oy = f.dizzy ? Math.sin(t * 8 + side) * 0.08 : -f.lookY * 0.08;
    const irisOpen = Math.min(1, o * 1.3);
    for (let k = 0; k < IRIS_N; k++) {
      const ang = (k / IRIS_N) * Math.PI * 2;
      th[ir + k] = side * EYE_TH + ox + Math.cos(ang) * r * (1 - f.slit * 0.72);
      ph[ir + k] = EYE_PH - 0.03 + oy * Math.min(1, o) + Math.sin(ang) * r * irisOpen * (1 + f.slit * 0.2);
    }
  }

  // Mouth: a "w" that deepens with joy, blends into an "o" (open) or chews.
  const openAmt = Math.min(1, f.mouthOpen * 1.4 + f.chew * (0.3 + 0.25 * Math.sin(t * 18)));
  const rr = 0.05 + Math.max(f.mouthOpen, f.chew * 0.4) * 0.07;
  for (let k = 0; k < MOUTH_N; k++) {
    const s = k / (MOUTH_N - 1);
    const u = s * 2 - 1;
    const wx = u * 0.15;
    const wy = MOUTH_PH - Math.abs(Math.sin(u * Math.PI)) * (0.03 + f.joy * 0.05) + f.frown * 0.05 * (1 - u * u);
    const ang = s * Math.PI * 2 + Math.PI / 2;
    const wob = f.dizzy ? Math.sin(t * 10 + s * 9) * 0.025 : 0;
    const ox = Math.cos(ang) * rr * 0.85;
    const oy = MOUTH_PH - 0.03 + Math.sin(ang) * rr * 1.15;
    th[a.mouth + k] = wx + (ox - wx) * openAmt;
    ph[a.mouth + k] = wy + (oy - wy) * openAmt + wob;
  }

  // Nose: small downward triangle.
  const nosePts = [
    [-0.045, NOSE_PH + 0.02],
    [0.045, NOSE_PH + 0.02],
    [0, NOSE_PH - 0.03],
  ];
  nosePts.forEach(([nt, np], k) => {
    th[a.nose + k] = nt;
    ph[a.nose + k] = np;
  });

  // Ears: base on the sphere, tip lifted off it; flatten back or flick.
  for (let e = 0; e < 2; e++) {
    const side = e === 0 ? -1 : 1;
    const flick = f.earFlick[e];
    const flat = f.earFlat;
    const pts = [
      [side * 0.22, 0.86],
      [side * (0.62 + flick * 0.08 + flat * 0.3), 0.98 - flick * 0.06 - flat * 0.38],
      [side * 0.78, 0.5],
    ];
    const start = a.ears[e];
    for (let k = 0; k < EAR_N; k++) {
      const s = (k / (EAR_N - 1)) * 2;
      const seg = Math.min(1, Math.floor(s));
      const fr = s - seg;
      th[start + k] = pts[seg][0] + (pts[seg + 1][0] - pts[seg][0]) * fr;
      ph[start + k] = pts[seg][1] + (pts[seg + 1][1] - pts[seg][1]) * fr;
      rad[start + k] = 1 + (seg === 0 ? fr : 1 - fr) * 0.42 * (1 - flat * 0.45);
    }
  }

  // Whiskers: three per side, fanning out off the cheeks.
  for (let w = 0; w < 6; w++) {
    const side = w < 3 ? -1 : 1;
    const k = w % 3;
    const tw = f.whiskerTwitch[w < 3 ? 0 : 1];
    const start = a.whiskers[w];
    const bt = side * 0.16;
    const bp = NOSE_PH - 0.03 - k * 0.035;
    const tt = side * (0.82 + tw * 0.04);
    const tp = NOSE_PH + 0.07 - k * 0.1 - f.whiskerDroop * 0.14 + tw * 0.03;
    for (let n = 0; n < WHISKER_N; n++) {
      const s = n / (WHISKER_N - 1);
      th[start + n] = bt + (tt - bt) * s;
      ph[start + n] = bp + (tp - bp) * s + Math.sin(s * Math.PI) * 0.02;
      rad[start + n] = 1.01 + s * 0.22;
    }
  }
}
