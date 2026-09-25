"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  LineBasicMaterial,
  ShaderMaterial,
} from "three";

import type {
  AvatarHeadGeometryData,
  FaceLabDebugMode,
} from "@/types/face-geometry";

import { FACE_VISUAL_TUNING } from "./faceVisualTuning";

type AvatarHeadNetworkProps = {
  data: AvatarHeadGeometryData;
  debugMode: FaceLabDebugMode;
};

const POINT_VERTEX = /* glsl */ `
uniform float uPixelSize;
uniform float uDpr;
attribute float aImportance;
attribute vec3 aNormal;
varying float vImportance;
varying float vFacing;
varying float vSilhouette;

void main() {
  vImportance = aImportance;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  vec3 viewNormal = normalize(normalMatrix * aNormal);
  // Camera looks down -Z in view space; front faces have viewNormal.z > 0
  vFacing = clamp(viewNormal.z, 0.0, 1.0);
  vSilhouette = 1.0 - abs(viewNormal.z);

  gl_Position = projectionMatrix * mvPosition;
  // DPR-aware ~1–2 CSS pixel pinpoints (no distance attenuation — keeps size stable)
  gl_PointSize = max(1.0, uPixelSize * uDpr);
}
`;

const POINT_FRAGMENT = /* glsl */ `
uniform vec3 uColor;
uniform float uBaseOpacity;
uniform float uFeatureBoost;
uniform float uSilhouetteBoost;
varying float vImportance;
varying float vFacing;
varying float vSilhouette;

void main() {
  vec2 c = gl_PointCoord - vec2(0.5);
  float d = length(c) * 2.0;
  if (d > 1.0) discard;

  // Soft circular falloff — no square corners
  float soft = smoothstep(1.0, 0.15, d);

  float feature = mix(1.0, 1.0 + uFeatureBoost, vImportance);
  float front = mix(0.55, 1.0, vFacing);
  float rim = 1.0 + vSilhouette * uSilhouetteBoost * 0.65;

  float alpha = soft * uBaseOpacity * feature * front * rim;
  // Keep black negative space: clamp so we never become opaque mass
  alpha = clamp(alpha, 0.0, 0.92);

  vec3 col = uColor * (0.65 + 0.55 * vImportance + 0.2 * vFacing);
  gl_FragColor = vec4(col, alpha);
}
`;

/**
 * Phase 2D — soft pinpoint points + full native topology (very subtle lines).
 * Eyeball vertices as points only. No textured meshes.
 */
export function AvatarHeadNetwork({ data, debugMode }: AvatarHeadNetworkProps) {
  const mode = debugMode ?? "both";
  const tuning = FACE_VISUAL_TUNING;
  const pointMatRef = useRef<ShaderMaterial>(null);
  const eyeMatRef = useRef<ShaderMaterial>(null);

  const headPointGeometry = useMemo(() => {
    if (mode === "lines") {
      return null;
    }
    return buildHeadPointGeometry(data);
  }, [data, mode]);

  const eyePointGeometry = useMemo(() => {
    if (mode === "lines" || data.eyeballCount === 0) {
      return null;
    }
    return buildEyePointGeometry(data.eyeballPositions, data.eyeballNormals);
  }, [data.eyeballCount, data.eyeballNormals, data.eyeballPositions, mode]);

  const lineGeometry = useMemo(() => {
    if (mode === "points") {
      return null;
    }
    return buildLineGeometry(data);
  }, [data, mode]);

  const pointMaterial = useMemo(
    () =>
      createPointMaterial(
        tuning.pointColor,
        tuning.basePointOpacity,
        tuning.featurePointBoost,
        tuning.silhouetteBoost,
        tuning.pointSize,
        true,
      ),
    [
      tuning.basePointOpacity,
      tuning.featurePointBoost,
      tuning.pointColor,
      tuning.pointSize,
      tuning.silhouetteBoost,
    ],
  );

  const eyeMaterial = useMemo(
    () =>
      createPointMaterial(
        tuning.eyeballColor,
        tuning.eyeballPointOpacity,
        0.35,
        0.2,
        tuning.eyeballPointSize,
        false,
      ),
    [tuning.eyeballColor, tuning.eyeballPointOpacity, tuning.eyeballPointSize],
  );

  const lineMaterial = useMemo(() => {
    const opacity = mode === "lines" ? 0.4 : tuning.lineOpacity;
    const color =
      mode === "lines" ? new Color("#5eb0d0") : new Color(tuning.lineColor);
    return new LineBasicMaterial({
      color,
      transparent: true,
      opacity,
      depthWrite: false,
      toneMapped: false,
    });
  }, [mode, tuning.lineColor, tuning.lineOpacity]);

  useEffect(() => {
    pointMatRef.current = pointMaterial;
    eyeMatRef.current = eyeMaterial;
  }, [eyeMaterial, pointMaterial]);

  useFrame(({ gl }) => {
    const dpr = gl.getPixelRatio();
    if (pointMatRef.current) {
      pointMatRef.current.uniforms.uDpr!.value = dpr;
    }
    if (eyeMatRef.current) {
      eyeMatRef.current.uniforms.uDpr!.value = dpr;
    }
  });

  useEffect(() => {
    return () => {
      headPointGeometry?.dispose();
      eyePointGeometry?.dispose();
      lineGeometry?.dispose();
      pointMaterial.dispose();
      eyeMaterial.dispose();
      lineMaterial.dispose();
    };
  }, [
    eyeMaterial,
    eyePointGeometry,
    headPointGeometry,
    lineGeometry,
    lineMaterial,
    pointMaterial,
  ]);

  return (
    <group>
      {headPointGeometry ? (
        <points geometry={headPointGeometry} frustumCulled={false}>
          <primitive object={pointMaterial} attach="material" />
        </points>
      ) : null}
      {eyePointGeometry ? (
        <points geometry={eyePointGeometry} frustumCulled={false}>
          <primitive object={eyeMaterial} attach="material" />
        </points>
      ) : null}
      {lineGeometry ? (
        <lineSegments geometry={lineGeometry} frustumCulled={false}>
          <primitive object={lineMaterial} attach="material" />
        </lineSegments>
      ) : null}
    </group>
  );
}

function createPointMaterial(
  color: string,
  baseOpacity: number,
  featureBoost: number,
  silhouetteBoost: number,
  pixelSize: number,
  depthTest: boolean,
): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: {
      uColor: { value: new Color(color) },
      uBaseOpacity: { value: baseOpacity },
      uFeatureBoost: { value: featureBoost },
      uSilhouetteBoost: { value: silhouetteBoost },
      uPixelSize: { value: pixelSize },
      uDpr: { value: 1 },
    },
    vertexShader: POINT_VERTEX,
    fragmentShader: POINT_FRAGMENT,
    transparent: true,
    depthWrite: false,
    depthTest,
    toneMapped: false,
  });
}

function buildHeadPointGeometry(data: AvatarHeadGeometryData): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    "position",
    new BufferAttribute(data.homePositions.slice(), 3),
  );
  geometry.setAttribute(
    "aNormal",
    new BufferAttribute(data.homeNormals.slice(), 3),
  );
  geometry.setAttribute(
    "aImportance",
    new BufferAttribute(data.importance.slice(), 1),
  );
  geometry.computeBoundingSphere();
  geometry.computeBoundingBox();
  return geometry;
}

function buildEyePointGeometry(
  positions: Float32Array,
  normals: Float32Array,
): BufferGeometry {
  const count = positions.length / 3;
  const importance = new Float32Array(count);
  importance.fill(0.9);
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(positions.slice(), 3));
  geometry.setAttribute("aNormal", new BufferAttribute(normals.slice(), 3));
  geometry.setAttribute("aImportance", new BufferAttribute(importance, 1));
  geometry.computeBoundingSphere();
  return geometry;
}

function buildLineGeometry(data: AvatarHeadGeometryData): BufferGeometry {
  const { homePositions, nativeEdges } = data;
  const positions = new Float32Array(nativeEdges.length * 3);

  for (let i = 0; i < nativeEdges.length; i += 2) {
    const a = nativeEdges[i]!;
    const b = nativeEdges[i + 1]!;
    const a3 = a * 3;
    const b3 = b * 3;
    const o = i * 3;

    positions[o] = homePositions[a3]!;
    positions[o + 1] = homePositions[a3 + 1]!;
    positions[o + 2] = homePositions[a3 + 2]!;
    positions[o + 3] = homePositions[b3]!;
    positions[o + 4] = homePositions[b3 + 1]!;
    positions[o + 5] = homePositions[b3 + 2]!;
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(positions, 3));
  geometry.computeBoundingSphere();
  return geometry;
}
