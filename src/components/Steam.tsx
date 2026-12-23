"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";

// Vapeur : quelques sprites qui montent, grossissent et s'estompent. Aucun asset : la texture est dessinée en canvas.
function softCircle() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(255,255,255,0.55)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

type Props = { count?: number; radius?: number; height?: number; intensity?: number };

export default function Steam({ count = 24, radius = 0.055, height = 0.2, intensity = 1 }: Props) {
  const tex = useMemo(softCircle, []);
  const refs = useRef<(THREE.Sprite | null)[]>([]);
  const seeds = useMemo(
    () => Array.from({ length: count }, (_, i) => ({ phase: i / count, a: Math.random() * Math.PI * 2, r: Math.random() * radius, w: 0.4 + Math.random() * 0.6 })),
    [count, radius]
  );

  useFrame(({ clock }) => {
    const t = clock.elapsedTime * 0.18;
    seeds.forEach((sd, i) => {
      const sp = refs.current[i];
      if (!sp) return;
      const life = (t + sd.phase) % 1;
      sp.position.set(Math.cos(sd.a + life * 2 * sd.w) * sd.r, life * height, Math.sin(sd.a + life * 2 * sd.w) * sd.r);
      const s = 0.03 + life * 0.09;
      sp.scale.set(s, s, s);
      // apparition progressive : pas de voile blanc posé à plat sur le bouillon
      (sp.material as THREE.SpriteMaterial).opacity = Math.sin(life * Math.PI) * THREE.MathUtils.smoothstep(life, 0.12, 0.4) * 0.35 * intensity;
    });
  });

  return (
    <group>
      {seeds.map((_, i) => (
        <sprite key={i} ref={(el) => { refs.current[i] = el; }}>
          <spriteMaterial map={tex} transparent depthWrite={false} color="#fff6ee" opacity={0} />
        </sprite>
      ))}
    </group>
  );
}
