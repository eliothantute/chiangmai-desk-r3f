"use client";

import { useEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { DESK_CLICK, GRAB_CHANGED, deskCursor, notebook, scroll, site } from "@/lib/scroll";
import { useTap } from "@/lib/useTap";

// Souris du bureau : un clic dessus la « saisit » ; elle suit alors la vraie souris presque instantanément et le curseur
// de l'écran du MacBook avec elle (deskCursor → ScreenUI). Chaque clic suivant = clic de la souris du bureau
// (bouton enfoncé, LED plus vive). Échap ou un nouveau clic sur la souris la relâche.
// Le modèle est dessiné à l'échelle « brief » (coque de 22 cm) : `scale` (0,53) le ramène à ~12 cm.
const RANGE_X = 0.035, RANGE_Z = 0.018; // amplitude du déplacement sur la table (m)
const ACTIVE_FROM = 0.25; // saisissable une fois passé derrière l'écran

export function Mouse({
  position = [0.95, 0, 0.24],
  rotation = [0, -0.25, 0],
  scale = 0.53,
}: {
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const shellRef = useRef<THREE.Group>(null);
  const wheelRef = useRef<THREE.Mesh>(null);
  const ledRef = useRef<THREE.MeshStandardMaterial>(null);
  const glowRef = useRef<THREE.PointLight>(null);
  const press = useRef(0); // 1 au clic, retombe à 0

  const hovered = useRef(false);
  const setGrab = (on: boolean) => {
    if (deskCursor.grabbed === on) return;
    deskCursor.grabbed = on;
    document.body.style.cursor = on ? "none" : hovered.current ? "pointer" : "";
    window.dispatchEvent(new Event(GRAB_CHANGED));
  };
  // clic sur la souris : saisir / relâcher
  const tap = useTap((e) => {
    if (scroll.progress < ACTIVE_FROM || notebook.open || site.index >= 0) return;
    e.stopPropagation();
    setGrab(!deskCursor.grabbed);
  });

  useEffect(() => {
    // une fois saisie, tout clic (hors clic de relâche sur la souris elle-même) est un clic de la souris du bureau
    const down = () => {
      if (!deskCursor.active) return;
      press.current = 1;
      requestAnimationFrame(() => { if (deskCursor.active) window.dispatchEvent(new Event(DESK_CLICK)); });
    };
    const key = (e: KeyboardEvent) => e.key === "Escape" && setGrab(false);
    window.addEventListener("pointerdown", down, true);
    window.addEventListener("keydown", key);
    return () => { window.removeEventListener("pointerdown", down, true); window.removeEventListener("keydown", key); setGrab(false); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useFrame((state, delta) => {
    if (!groupRef.current) return;
    // la souris suit la main uniquement une fois saisie (et pas pendant la lecture du carnet ou d'un site)
    const available = scroll.progress >= ACTIVE_FROM && !notebook.open && site.index < 0;
    if (!available && deskCursor.grabbed) setGrab(false);
    const active = deskCursor.grabbed && available;
    deskCursor.active = active;
    const px = THREE.MathUtils.clamp(state.pointer.x, -1, 1), py = THREE.MathUtils.clamp(state.pointer.y, -1, 1);
    const tx = position[0] + (active ? px * RANGE_X : 0);
    const tz = position[2] + (active ? -py * RANGE_Z : 0); // pousser la souris vers l'avant = curseur vers le haut
    const k = 1 - Math.exp(-delta * 70); // quasi instantané (≈ 0,6 par image à 60 i/s)
    const prevX = groupRef.current.position.x, prevZ = groupRef.current.position.z;
    groupRef.current.position.x = THREE.MathUtils.lerp(prevX, tx, k);
    groupRef.current.position.z = THREE.MathUtils.lerp(prevZ, tz, k);
    // curseur de l'écran : même position normalisée que la souris dans sa zone
    deskCursor.u = 0.5 + (groupRef.current.position.x - position[0]) / RANGE_X / 2;
    deskCursor.v = 0.5 - (groupRef.current.position.z - position[2]) / RANGE_Z / 2;

    // clic : la coque s'enfonce d'un poil, la molette tourne quand la souris bouge
    press.current = Math.max(0, press.current - delta * 6);
    // saisie : la souris se soulève un peu (on la tient) ; clic : la coque s'enfonce
    const lift = active ? 0.003 : hovered.current ? 0.004 : 0;
    groupRef.current.position.y = THREE.MathUtils.lerp(groupRef.current.position.y, position[1] + lift, 1 - Math.exp(-delta * 25));
    if (shellRef.current) shellRef.current.position.y = -0.0025 * press.current;
    const speed = Math.hypot(groupRef.current.position.x - prevX, groupRef.current.position.z - prevZ) / Math.max(delta, 1e-3);
    if (wheelRef.current) wheelRef.current.rotation.x += delta * Math.min(8, speed * 60);

    // LED bleue « allumée » : respiration lente, flash au clic
    const t = state.clock.elapsedTime;
    const level = (0.75 + 0.25 * Math.sin(t * 2.2)) * (1 + press.current * 0.8);
    if (ledRef.current) ledRef.current.emissiveIntensity = 5 * level;
    if (glowRef.current) glowRef.current.intensity = 0.06 * level;
  });

  return (
    <group
      ref={groupRef}
      position={position}
      rotation={rotation}
      onPointerOver={(e) => { e.stopPropagation(); hovered.current = true; if (!deskCursor.grabbed && scroll.progress >= ACTIVE_FROM) document.body.style.cursor = "pointer"; }}
      onPointerOut={() => { hovered.current = false; if (!deskCursor.grabbed) document.body.style.cursor = ""; }}
      {...tap}
    >
      <group scale={scale}>
        <group ref={shellRef}>
          {/* Coque ergonomique bombée (maillage fin : silhouette nette) */}
          <mesh position={[0, 0.022, 0]} scale={[1, 0.55, 1.55]} castShadow receiveShadow>
            <sphereGeometry args={[0.072, 64, 32, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshStandardMaterial color="#2b2d31" roughness={0.42} metalness={0.12} />
          </mesh>
          {/* Fente de séparation clic gauche / clic droit : suit la pente de la coque à l'avant */}
          <mesh position={[0, 0.0525, -0.07]} rotation={[-0.3, 0, 0]}>
            <boxGeometry args={[0.003, 0.004, 0.05]} />
            <meshStandardMaterial color="#141517" roughness={0.9} metalness={0.0} />
          </mesh>
          {/* Molette (dépasse de ~6 mm au-dessus de la coque) */}
          <mesh ref={wheelRef} position={[0, 0.0525, -0.048]} rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.012, 0.012, 0.012, 24]} />
            <meshStandardMaterial color="#52525b" roughness={0.6} metalness={0.2} />
          </mesh>
          {/* LED bleue dans la fente de la molette + halo sur la coque */}
          <mesh position={[0, 0.0535, -0.048]}>
            <boxGeometry args={[0.021, 0.003, 0.036]} />
            <meshStandardMaterial ref={ledRef} color="#0b1220" emissive="#3b82f6" emissiveIntensity={5} roughness={0.3} toneMapped={false} />
          </mesh>
          <pointLight ref={glowRef} position={[0, 0.062, -0.048]} color="#60a5fa" intensity={0.06} distance={0.06} decay={2} />
        </group>

        {/* Flanc : ferme l'espace entre la coque et la base (légèrement rentré vers le bas), un ton plus sombre */}
        <mesh position={[0, 0.012, 0]} scale={[1, 1, 1.55]} castShadow receiveShadow>
          <cylinderGeometry args={[0.072, 0.068, 0.02, 64, 1, true]} />
          <meshStandardMaterial color="#1f2024" roughness={0.6} metalness={0.05} side={THREE.DoubleSide} />
        </mesh>
        {/* Liseré à la jonction coque / flanc : contour net */}
        <mesh position={[0, 0.022, 0]} scale={[1, 1, 1.55]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.0722, 0.0011, 6, 96]} />
          <meshStandardMaterial color="#45474d" roughness={0.35} metalness={0.3} />
        </mesh>
        {/* Base plate sous la coque */}
        <mesh position={[0, 0.002, 0]} scale={[1, 1, 1.55]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <circleGeometry args={[0.068, 64]} />
          <meshStandardMaterial color="#1e1f22" roughness={0.8} metalness={0.0} />
        </mesh>
      </group>
    </group>
  );
}
