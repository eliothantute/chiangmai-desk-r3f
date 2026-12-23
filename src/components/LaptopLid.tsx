"use client";

import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import * as THREE from "three";
import { LID_CLOSED, LID_OPEN, laptop } from "@/lib/laptop";
import { scroll, site } from "@/lib/scroll";
import { play } from "@/lib/sound";

// Animation de l'écran : la fermeture accélère (l'écran « tombe » sur la fin, attiré par les aimants), petit rebond
// à l'impact + son ; l'ouverture est douce et ralentit. Rouvert automatiquement au chapitre « écran » (début du scroll)
// ou si un projet s'ouvre.
const CLOSE_T = 0.62, OPEN_T = 0.9;

export function LaptopLid() {
  const st = useRef({ from: 0, to: 0, t: 1, dur: OPEN_T, landedAt: -1, clock: 0 });
  useFrame((_, dt) => {
    const s = st.current;
    s.clock += dt;
    if (laptop.closed && (scroll.progress < 0.3 || site.index >= 0)) laptop.closed = false;
    const target = laptop.closed ? 1 : 0;
    if (target !== s.to) {
      s.from = laptop.c; s.to = target; s.t = 0; s.dur = target ? CLOSE_T : OPEN_T; s.landedAt = -1;
      if (!target) play("lidOpen");
    }
    if (s.t < 1) {
      s.t = Math.min(1, s.t + dt / s.dur);
      const u = s.to ? s.t ** 2.6 : 1 - (1 - s.t) ** 3; // fermeture : ease-in (chute) ; ouverture : ease-out
      laptop.c = s.from + (s.to - s.from) * u;
      if (s.to === 1 && s.t >= 1) { s.landedAt = s.clock; play("lidClose"); }
    }
    // rebond amorti juste après l'impact (l'écran se soulève d'un poil puis se pose)
    let bounce = 0;
    if (s.to === 1 && s.landedAt >= 0) {
      const k = s.clock - s.landedAt;
      if (k < 0.6) bounce = 0.05 * Math.exp(-11 * k) * Math.abs(Math.sin(k * 26));
    }
    if (laptop.pivot) laptop.pivot.rotation.x = THREE.MathUtils.lerp(LID_OPEN, LID_CLOSED, laptop.c) - bounce;
  });
  return null;
}
