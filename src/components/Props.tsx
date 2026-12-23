"use client";

import { useMemo } from "react";
import * as THREE from "three";
import { useTexture } from "@react-three/drei";
import { PLACEMENT, WALL_POSE } from "@/lib/cameraKeyframes";

// Éléments de décor de la photo de référence, en géométrie simple + textures canvas (aucun asset à charger) :
// mur en lattes de bois, carte blanche avec porte-clés, dépliant noir/vert.

function canvasTex(w: number, h: number, paint: (c: CanvasRenderingContext2D) => void, srgb = true) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  paint(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// pseudo-aléatoire déterministe (rendu identique SSR/CSR et d'un chargement à l'autre)
const rnd = (() => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();

export function WoodWall() {
  const { map, bump } = useMemo(() => {
    const W = 1024, H = 1024, SLATS = 4, sw = W / SLATS;
    const paint = (gray: boolean) => (g: CanvasRenderingContext2D) => {
      g.fillStyle = gray ? "#000" : "#1a100a";
      g.fillRect(0, 0, W, H);
      for (let i = 0; i < SLATS; i++) {
        const x = i * sw + 10, w = sw - 20;
        const base = 62 + rnd() * 14;
        for (let px = 0; px < w; px += 2) { // fil du bois : traits verticaux
          const v = base + (rnd() - 0.5) * 22 + Math.sin(px * 0.35 + i * 3) * 5;
          g.fillStyle = gray ? `rgb(${v * 2.4},${v * 2.4},${v * 2.4})` : `rgb(${v * 1.18},${v * 0.78},${v * 0.5})`;
          g.fillRect(x + px, 0, 2, H);
        }
        // bord biseauté : liseré clair d'un côté, sombre de l'autre
        g.fillStyle = gray ? "#ccc" : "rgba(255,200,150,.18)"; g.fillRect(x, 0, 3, H);
        g.fillStyle = gray ? "#222" : "rgba(0,0,0,.35)"; g.fillRect(x + w - 4, 0, 4, H);
      }
    };
    const map = canvasTex(W, H, paint(false));
    const bump = canvasTex(W, H, paint(true), false);
    for (const t of [map, bump]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(12, 1); } // 48 lattes de ~6 cm sur 3 m
    return { map, bump };
  }, []);
  return (
    <mesh position={WALL_POSE.position} rotation={[0, WALL_POSE.rotationY, 0]} receiveShadow>
      <planeGeometry args={[3, 1.3]} />
      <meshStandardMaterial map={map} bumpMap={bump} bumpScale={1.5} roughness={0.72} metalness={0} envMapIntensity={0.5} />
    </mesh>
  );
}

export function KeyCard() {
  const map = useMemo(() => canvasTex(512, 320, (g) => {
    g.fillStyle = "#f4f6fa"; g.fillRect(0, 0, 512, 320);
    g.fillStyle = "#cfe0f5"; g.fillRect(0, 0, 512, 120);
    g.fillStyle = "#6f94c9"; g.fillRect(36, 150, 240, 14); g.fillRect(36, 184, 170, 10); g.fillRect(36, 208, 200, 10);
    g.fillStyle = "#8fa8cc"; g.beginPath(); g.arc(420, 230, 44, 0, Math.PI * 2); g.fill();
  }), []);
  return (
    <group position={PLACEMENT.card.position} rotation={[0, PLACEMENT.card.rotationY, 0]}>
      <mesh castShadow receiveShadow rotation={[-Math.PI / 2, 0, 0]}>
        <boxGeometry args={[0.085, 0.054, 0.0012]} />
        <meshStandardMaterial map={map} roughness={0.45} envMapIntensity={0.6} />
      </mesh>
      {/* anneau porte-clés + petite clé */}
      <mesh position={[-0.048, 0.0012, 0.006]} rotation={[0, 0, 0]} castShadow>
        <torusGeometry args={[0.011, 0.0008, 8, 24]} />
        <meshStandardMaterial color="#b8bcc4" metalness={1} roughness={0.35} />
      </mesh>
      <mesh position={[-0.072, 0.0014, 0.012]} rotation={[-Math.PI / 2, 0, 0.5]} castShadow>
        <boxGeometry args={[0.026, 0.006, 0.0012]} />
        <meshStandardMaterial color="#b8bcc4" metalness={1} roughness={0.4} />
      </mesh>
    </group>
  );
}

// Dépliant bit.studio (portrait 10 × 17,8 cm), posé à plat, bas du flyer vers l'avant de la table.
export function Leaflet() {
  const map = useTexture("/textures/bit_studio_flyer.jpg");
  useMemo(() => { map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; }, [map]);
  return (
    <group position={[PLACEMENT.flyer.position[0], 0.002, PLACEMENT.flyer.position[2]]} rotation={[0, PLACEMENT.flyer.rotationY, 0]}>
      <mesh castShadow receiveShadow rotation={[-Math.PI / 2, 0, 0]}>
        <boxGeometry args={[0.1, 0.178, 0.0004]} />
        <meshStandardMaterial map={map} metalness={0} roughness={0.85} envMapIntensity={0.4} />
      </mesh>
    </group>
  );
}
