"use client";

import { Canvas } from "@react-three/fiber";
import { Suspense, useEffect, useRef, useState } from "react";

import { CANVAS_DPR } from "@/lib/webgl";
import type { FaceLabDebugMode } from "@/types/face-geometry";

import { parseFaceLabDebugParam } from "./debugMode";
import { FaceLabScene } from "./FaceLabScene";
import { FpsTracker } from "./FpsTracker";

const isDev = process.env.NODE_ENV === "development";

/**
 * Isolated WebGL playground shell.
 * Animation state for the future face must live in Three.js objects / typed arrays /
 * uniforms — never one React component or setState call per particle / frame.
 */
export function FaceLabCanvas() {
  const fpsRef = useRef<HTMLDivElement>(null);
  const [debugMode] = useState<FaceLabDebugMode>(() => {
    if (typeof window === "undefined") {
      return null;
    }
    return parseFaceLabDebugParam(
      new URLSearchParams(window.location.search).get("debug"),
    );
  });

  useEffect(() => {
    return () => {
      // R3F disposes the renderer/context on unmount; keep this hook for any
      // window listeners we add later so cleanup stays intentional.
    };
  }, []);

  return (
    <div className="relative h-dvh w-dvw overflow-hidden bg-[#050505]">
      <Canvas
        className="h-full w-full touch-none"
        dpr={CANVAS_DPR}
        gl={{
          antialias: true,
          alpha: false,
          powerPreference: "high-performance",
        }}
        resize={{ scroll: false, debounce: { scroll: 50, resize: 0 } }}
      >
        <Suspense fallback={null}>
          <FaceLabScene debugMode={debugMode} />
        </Suspense>
        {isDev ? <FpsTracker targetRef={fpsRef} /> : null}
      </Canvas>

      {isDev ? (
        <div
          ref={fpsRef}
          aria-hidden
          className="pointer-events-none absolute left-3 top-3 font-mono text-[11px] tracking-wide text-white/50"
        >
          — fps
        </div>
      ) : null}

      {isDev && debugMode ? (
        <div
          aria-hidden
          className="pointer-events-none absolute bottom-3 left-3 font-mono text-[11px] tracking-wide text-white/40"
        >
          debug={debugMode}
        </div>
      ) : null}
    </div>
  );
}
