"use client";

import { PerspectiveCamera, useGLTF } from "@react-three/drei";
import { useEffect, useMemo } from "react";

import type { FaceLabDebugMode } from "@/types/face-geometry";

import {
  extractAvatarHeadGeometry,
  findAvatarHeadMesh,
  findEyeballMeshes,
} from "./avatarHeadGeometry";
import { AvatarHeadNetwork } from "./AvatarHeadNetwork";
import { FACE_VISUAL_TUNING } from "./faceVisualTuning";

const GLB_URL = "/assets/portrait/model.glb";

type FaceLabSceneProps = {
  debugMode: FaceLabDebugMode;
};

/**
 * Phase 2D — GLB AvatarHead render styling.
 * Geometry foundation from Phase 2C; appearance only changes here.
 */
export function FaceLabScene({ debugMode }: FaceLabSceneProps) {
  const gltf = useGLTF(GLB_URL);

  const headData = useMemo(() => {
    gltf.scene.updateMatrixWorld(true);
    const mesh = findAvatarHeadMesh(gltf.scene);
    if (!mesh) {
      console.error("[face-lab] AvatarHead mesh not found in model.glb");
      return null;
    }
    const eyeballs = findEyeballMeshes(gltf.scene);
    return extractAvatarHeadGeometry(
      mesh,
      eyeballs,
      FACE_VISUAL_TUNING.headScale,
    );
  }, [gltf.scene]);

  useEffect(() => {
    if (!headData) {
      return;
    }
    console.info("[face-lab Phase 2D]", {
      vertices: headData.vertexCount,
      triangles: headData.triangleCount,
      nativeEdges: headData.nativeEdgeCount,
      eyeballPoints: headData.eyeballCount,
      drawCalls: "≤3 (head points + eyeball points + lines)",
    });
  }, [headData]);

  const cameraZ = useMemo(() => {
    if (!headData) {
      return 0.45;
    }
    let maxAbsY = 0;
    let maxAbsX = 0;
    const p = headData.homePositions;
    for (let i = 0; i < p.length; i += 3) {
      maxAbsX = Math.max(maxAbsX, Math.abs(p[i]!));
      maxAbsY = Math.max(maxAbsY, Math.abs(p[i + 1]!));
    }
    const extent = Math.max(maxAbsX, maxAbsY, 0.1);
    return extent * 2.55;
  }, [headData]);

  return (
    <>
      <PerspectiveCamera
        makeDefault
        position={[0, 0.02, cameraZ]}
        fov={32}
        near={0.01}
        far={50}
      />
      <color attach="background" args={["#050505"]} />
      {headData ? (
        <AvatarHeadNetwork data={headData} debugMode={debugMode} />
      ) : null}
    </>
  );
}

useGLTF.preload(GLB_URL);
