"use client";

import dynamic from "next/dynamic";

const FaceLabCanvas = dynamic(
  () =>
    import("@/features/face/FaceLabCanvas").then((mod) => mod.FaceLabCanvas),
  {
    ssr: false,
    loading: () => (
      <div className="h-dvh w-dvw bg-[#050505]" aria-label="Loading face lab" />
    ),
  },
);

export function FaceLabEntry() {
  return <FaceLabCanvas />;
}
