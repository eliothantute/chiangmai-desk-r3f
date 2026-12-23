"use client";

import * as THREE from "three";

// Fond : dôme dégradé (pas de HDR, pas de réseau). Lueur chaude très basse derrière le MacBook, noir bleuté ailleurs.
const vertex = /* glsl */ `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;
const fragment = /* glsl */ `
varying vec3 vDir;
void main(){
  vec3 d = normalize(vDir);
  vec3 top = vec3(0.012, 0.013, 0.020);
  vec3 bottom = vec3(0.004, 0.004, 0.006);
  vec3 c = mix(bottom, top, smoothstep(-0.35, 0.55, d.y));
  float glow = pow(max(dot(d, normalize(vec3(0.0, 0.18, -1.0))), 0.0), 6.0);
  c += vec3(0.060, 0.038, 0.050) * glow;
  gl_FragColor = vec4(c, 1.0);
}`;

export default function Backdrop() {
  return (
    <mesh renderOrder={-1} frustumCulled={false}>
      <sphereGeometry args={[6, 32, 16]} />
      <shaderMaterial vertexShader={vertex} fragmentShader={fragment} side={THREE.BackSide} depthWrite={false} toneMapped={false} />
    </mesh>
  );
}
