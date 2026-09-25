import type { FaceLabDebugMode } from "@/types/face-geometry";

/** Parse `?debug=` for face-lab inspection modes. */
export function parseFaceLabDebugParam(
  value: string | null | undefined,
): FaceLabDebugMode {
  switch (value) {
    case "points":
    case "lines":
    case "both":
      return value;
    default:
      return null;
  }
}
