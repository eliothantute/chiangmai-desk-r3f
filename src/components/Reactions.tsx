"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { TABLE_TAP } from "@/lib/airflow";
import { deskCursor } from "@/lib/scroll";
import { useTap } from "@/lib/useTap";
import { play } from "@/lib/sound";

// Clic → l'objet s'écrase puis rebondit en tremblant (ressort amorti). Pivot = origine du groupe (posé à y = 0).
export function Squash({ children, strength = 1 }: { children: React.ReactNode; strength?: number }) {
  const g = useRef<THREE.Group>(null);
  const t0 = useRef(-10);
  const clock = useRef(0);
  const tap = useTap((e) => {
    if (deskCursor.grabbed) return;
    e.stopPropagation();
    t0.current = clock.current;
    play("crinkle");
  });
  useFrame((st) => {
    clock.current = st.clock.elapsedTime;
    const t = clock.current - t0.current, o = g.current;
    if (!o) return;
    if (t > 2) { o.scale.set(1, 1, 1); o.rotation.set(0, 0, 0); return; }
    const k = Math.exp(-5 * t) * strength;
    const sq = 0.16 * k * Math.cos(17 * t);
    o.scale.set(1 + sq * 0.45, 1 - sq, 1 + sq * 0.45);
    o.rotation.set(0.05 * k * Math.sin(23 * t), 0, 0.07 * k * Math.sin(29 * t + 1));
  });
  return (
    <group
      ref={g}
      {...tap}
      onPointerOver={(e) => { if (deskCursor.grabbed) return; e.stopPropagation(); document.body.style.cursor = "pointer"; }}
      onPointerOut={() => { if (!deskCursor.grabbed) document.body.style.cursor = ""; }}
    >
      {children}
    </group>
  );
}

// Tapotement sur la table (TABLE_TAP) → l'objet vacille autour de sa base, d'autant plus que l'impact est proche.
export function Wobble({ position, children, gain = 1 }: { position: [number, number, number]; children: React.ReactNode; gain?: number }) {
  const g = useRef<THREE.Group>(null);
  const kick = useRef({ t0: -10, amp: 0, axis: new THREE.Vector3(1, 0, 0) });
  const clock = useRef(0);
  const q = useMemo(() => new THREE.Quaternion(), []);
  useEffect(() => {
    const on = (e: Event) => {
      const { x, z } = (e as CustomEvent<{ x: number; z: number }>).detail;
      const dx = position[0] - x, dz = position[2] - z, d = Math.hypot(dx, dz);
      const amp = 0.16 * gain * Math.exp(-d / 0.22);
      if (amp < 0.004) return;
      const k = kick.current;
      k.t0 = clock.current; k.amp = amp;
      // bascule « en s'éloignant » de l'impact : axe horizontal ⟂ à la direction impact → objet
      k.axis.set(dz, 0, -dx).normalize();
      if (d < 1e-4) k.axis.set(1, 0, 0);
    };
    window.addEventListener(TABLE_TAP, on);
    return () => window.removeEventListener(TABLE_TAP, on);
  }, [position, gain]);
  useFrame((st) => {
    clock.current = st.clock.elapsedTime;
    const k = kick.current, o = g.current;
    if (!o) return;
    const t = clock.current - k.t0;
    const a = t > 3 ? 0 : k.amp * Math.exp(-3.2 * t) * Math.sin(15 * t);
    o.quaternion.copy(q.setFromAxisAngle(k.axis, a));
  });
  return (
    <group position={position}>
      <group ref={g}>{children}</group>
    </group>
  );
}
