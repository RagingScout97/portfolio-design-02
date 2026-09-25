/** Shared WebGL / R3F defaults for high particle counts later. */

/** Clamp DPR to avoid excessive fill-rate on retina displays. */
export const MAX_PIXEL_RATIO = 2;

/** Sensible Canvas `dpr` prop: min 1, max MAX_PIXEL_RATIO. */
export const CANVAS_DPR: [number, number] = [1, MAX_PIXEL_RATIO];
