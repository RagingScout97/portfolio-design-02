"use client";

import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import type { RefObject } from "react";

type FpsTrackerProps = {
  targetRef: RefObject<HTMLDivElement | null>;
};

/**
 * Updates a DOM node via ref — never React setState on the animation loop.
 * Mount only inside an R3F Canvas, and only in development.
 */
export function FpsTracker({ targetRef }: FpsTrackerProps) {
  const frames = useRef(0);
  const lastSampleMs = useRef(0);

  useFrame((state) => {
    const element = targetRef.current;
    if (!element) {
      return;
    }

    frames.current += 1;
    const now = state.clock.elapsedTime * 1000;

    if (lastSampleMs.current === 0) {
      lastSampleMs.current = now;
      return;
    }

    const elapsed = now - lastSampleMs.current;
    if (elapsed < 500) {
      return;
    }

    const fps = Math.round((frames.current * 1000) / elapsed);
    element.textContent = `${fps} fps`;
    frames.current = 0;
    lastSampleMs.current = now;
  });

  return null;
}
