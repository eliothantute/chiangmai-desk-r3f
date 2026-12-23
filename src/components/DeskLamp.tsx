"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { ambience } from "@/lib/ambience";
import { deskCursor } from "@/lib/scroll";
import { useTap } from "@/lib/useTap";
import { play } from "@/lib/sound";

// Lampe de bureau articulée (modèle original) : pied lesté, deux bras à double tige avec ressorts, abat-jour conique.
// Clic = allumer / éteindre. Allumée : lumière jaune douce et tamisée (spot à pénombre large + petite lueur autour
// de l'ampoule), qui suffit à voir la scène la nuit ; le jour, elle ajoute juste une flaque chaude.
// Tout est calculé en coordonnées monde dans le plan vertical qui va du pied vers la cible.
const BASE = new THREE.Vector3(-0.5, 0, -0.43);
const TARGET = new THREE.Vector3(-0.2, 0, -0.16); // entre le carnet et le MacBook
const LOWER = 0.17, UPPER = 0.18;
const BODY = "#ece5d8", METAL = "#9a9ca3";

function Rod({ a, b, r = 0.0032, color = BODY }: { a: THREE.Vector3; b: THREE.Vector3; r?: number; color?: string }) {
  const { pos, quat, len } = useMemo(() => {
    const d = b.clone().sub(a);
    return { pos: a.clone().add(b).multiplyScalar(0.5), quat: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()), len: d.length() };
  }, [a, b]);
  return (
    <mesh position={pos} quaternion={quat} castShadow>
      <cylinderGeometry args={[r, r, len, 12]} />
      <meshStandardMaterial color={color} roughness={0.35} metalness={color === METAL ? 0.8 : 0.05} />
    </mesh>
  );
}

function Spring({ a, b, side }: { a: THREE.Vector3; b: THREE.Vector3; side: THREE.Vector3 }) {
  const geo = useMemo(() => {
    const d = b.clone().sub(a), len = d.length(), dir = d.normalize();
    const u = side.clone().normalize(), v = new THREE.Vector3().crossVectors(dir, u).normalize();
    const pts: THREE.Vector3[] = [];
    const turns = 22, R = 0.0035;
    for (let i = 0; i <= 260; i++) {
      const t = i / 260, ang = t * turns * Math.PI * 2;
      pts.push(a.clone().addScaledVector(dir, t * len).addScaledVector(u, Math.cos(ang) * R + 0.012).addScaledVector(v, Math.sin(ang) * R));
    }
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 520, 0.0006, 5, false);
  }, [a, b, side]);
  return (
    <mesh geometry={geo}>
      <meshStandardMaterial color={METAL} roughness={0.3} metalness={0.9} />
    </mesh>
  );
}

export function DeskLamp({ shadows = true }: { shadows?: boolean }) {
  const [hovered, setHovered] = useState(false);
  const spot = useRef<THREE.SpotLight>(null);
  const glow = useRef<THREE.PointLight>(null);
  const bulb = useRef<THREE.MeshStandardMaterial>(null);
  const inner = useRef<THREE.MeshStandardMaterial>(null);

  const g = useMemo(() => {
    const fwd = TARGET.clone().sub(BASE).setY(0).normalize(); // vers la cible, à plat
    const side = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize();
    const at = (a: number, h: number) => BASE.clone().addScaledVector(fwd, a).add(new THREE.Vector3(0, h, 0));
    const p0 = at(0, 0.035);
    const p1 = p0.clone().addScaledVector(fwd, -Math.sin(0.32) * LOWER).add(new THREE.Vector3(0, Math.cos(0.32) * LOWER, 0)); // coude, en arrière
    const p2 = p1.clone().addScaledVector(fwd, Math.cos(0.18) * UPPER).add(new THREE.Vector3(0, Math.sin(0.18) * UPPER, 0)); // tête, en avant
    const headDir = TARGET.clone().sub(p2).normalize();
    const headQuat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), headDir);
    const off = side.clone().multiplyScalar(0.007); // double tige
    const shade = [new THREE.Vector2(0.013, 0.012), new THREE.Vector2(0.016, -0.004), new THREE.Vector2(0.03, -0.03), new THREE.Vector2(0.05, -0.062), new THREE.Vector2(0.052, -0.066)];
    const lightPos = p2.clone().addScaledVector(headDir, 0.035);
    return { fwd, side, p0, p1, p2, off, headQuat, headDir, shade, lightPos };
  }, []);

  const target = useMemo(() => { const o = new THREE.Object3D(); o.position.copy(TARGET); return o; }, []);
  useEffect(() => { if (spot.current) spot.current.target = target; }, [target]);

  useFrame((_, dt) => {
    ambience.lamp = THREE.MathUtils.damp(ambience.lamp, ambience.lampOn ? 1 : 0, 7, dt);
    const L = ambience.lamp, n = ambience.night;
    const k = L * (0.35 + 0.65 * n); // le jour, simple flaque chaude ; la nuit, vraie source
    if (spot.current) { spot.current.intensity = 0.55 * k; spot.current.visible = L > 0.005; }
    if (glow.current) glow.current.intensity = 0.05 * k;
    if (bulb.current) bulb.current.emissiveIntensity = 0.15 + 4 * L;
    if (inner.current) inner.current.emissiveIntensity = 0.6 * L;
  });

  const tap = useTap((e) => {
    if (deskCursor.grabbed) return;
    e.stopPropagation();
    ambience.lampOn = !ambience.lampOn;
    play("toggle");
  });

  return (
    <group
      onPointerOver={(e) => { if (deskCursor.grabbed) return; e.stopPropagation(); setHovered(true); document.body.style.cursor = "pointer"; }}
      onPointerOut={() => { setHovered(false); if (!deskCursor.grabbed) document.body.style.cursor = ""; }}
      {...tap}
    >
      <primitive object={target} />
      {/* pied lesté */}
      <mesh position={[BASE.x, 0.009, BASE.z]} castShadow receiveShadow>
        <cylinderGeometry args={[0.058, 0.064, 0.018, 48]} />
        <meshStandardMaterial color={hovered ? "#f6f0e4" : BODY} roughness={0.4} metalness={0.05} />
      </mesh>
      <mesh position={[BASE.x, 0.025, BASE.z]} castShadow>
        <cylinderGeometry args={[0.014, 0.018, 0.016, 24]} />
        <meshStandardMaterial color={METAL} roughness={0.3} metalness={0.85} />
      </mesh>
      {/* bras inférieur et supérieur : doubles tiges + ressorts */}
      {[1, -1].map((s) => (
        <group key={s}>
          <Rod a={g.p0.clone().addScaledVector(g.off, s)} b={g.p1.clone().addScaledVector(g.off, s)} />
          <Rod a={g.p1.clone().addScaledVector(g.off, s)} b={g.p2.clone().addScaledVector(g.off, s)} />
        </group>
      ))}
      <Spring a={g.p0.clone().add(new THREE.Vector3(0, 0.03, 0))} b={g.p1.clone().lerp(g.p0, 0.25)} side={g.fwd.clone().negate()} />
      <Spring a={g.p1.clone().lerp(g.p2, 0.1)} b={g.p1.clone().lerp(g.p2, 0.7)} side={new THREE.Vector3(0, 1, 0)} />
      {/* articulations */}
      {[g.p0, g.p1, g.p2].map((p, i) => (
        <mesh key={i} position={p} quaternion={new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), g.side)} castShadow>
          <cylinderGeometry args={[0.009, 0.009, 0.024, 20]} />
          <meshStandardMaterial color={METAL} roughness={0.3} metalness={0.85} />
        </mesh>
      ))}
      {/* tête : abat-jour conique (extérieur émaillé, intérieur blanc qui s'illumine), douille et ampoule */}
      <group position={g.p2} quaternion={g.headQuat}>
        <mesh castShadow>
          <latheGeometry args={[g.shade, 48]} />
          <meshStandardMaterial color={hovered ? "#f6f0e4" : BODY} roughness={0.35} metalness={0.05} side={THREE.FrontSide} />
        </mesh>
        <mesh>
          <latheGeometry args={[g.shade, 48]} />
          <meshStandardMaterial ref={inner} color="#fff8ea" emissive="#ffd28a" emissiveIntensity={0} roughness={0.6} side={THREE.BackSide} />
        </mesh>
        <mesh position={[0, 0.016, 0]}>
          <sphereGeometry args={[0.014, 24, 12]} />
          <meshStandardMaterial color={BODY} roughness={0.35} />
        </mesh>
        <mesh position={[0, -0.03, 0]}>
          <sphereGeometry args={[0.017, 24, 16]} />
          <meshStandardMaterial ref={bulb} color="#fffaf0" emissive="#ffd590" emissiveIntensity={0.15} roughness={0.2} toneMapped={false} />
        </mesh>
      </group>
      {/* lumière : spot doux (pénombre large) + lueur autour de l'ampoule */}
      <spotLight
        ref={spot}
        position={g.lightPos}
        angle={0.78}
        penumbra={0.9}
        decay={1.4}
        distance={2.2}
        color="#ffcf8a"
        intensity={0}
        castShadow={shadows}
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0003}
        shadow-normalBias={0.002}
        shadow-radius={6}
      />
      <pointLight ref={glow} position={g.lightPos} color="#ffc777" intensity={0} distance={0.6} decay={2} />
    </group>
  );
}
