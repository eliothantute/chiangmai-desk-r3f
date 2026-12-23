"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import * as THREE from "three";
import { deskCursor } from "@/lib/scroll";
import { useTap } from "@/lib/useTap";
import { TABLE_POSE } from "@/lib/cameraKeyframes";

// Rouleau de PQ réaliste, couché sur le côté. Chaque clic déroule une feuille : le papier (opaque, légèrement ondulé)
// part droit devant le rouleau et finit par pendre par-dessus le bord de la table ; le rouleau tourne et maigrit réellement (rayon calculé d'après la longueur
// restante) jusqu'à ne plus laisser que le tube en carton. Après la dernière feuille, un clic remet un rouleau neuf.
// Rouleau grossi ×1,25 (largeur 12,5 cm, tube Ø 4,9 cm) pour être proportionné au ventilateur et au sachet de chips ;
// l'épaisseur des plis est exagérée pour que le rouleau reste crédible malgré le nombre réduit de feuilles (8 × 9 cm).
const K = 1.25;
const WIDTH = 0.1 * K, CORE_R = 0.0195 * K, SHEET = 0.09, SHEETS = 8, PLY = 0.0055 * K * K;
const LENGTH = SHEET * SHEETS;
const R0 = Math.sqrt(CORE_R ** 2 + (LENGTH * PLY) / Math.PI); // rayon du rouleau plein (≈ 4 cm)
const radiusAt = (u: number) => Math.sqrt(CORE_R ** 2 + (Math.max(0, LENGTH - u) * PLY) / Math.PI);

// Tracé du papier (repère du composant, aligné sur la table : x à droite, z vers l'avant, y vers le haut) : une bande
// droite qui part sous le rouleau vers l'avant, ondule doucement sur la table, passe l'arrondi du bord et pend dans le vide.
// Échantillonné à pas d'arc constant (STEP) pour que la longueur déroulée u corresponde à un nombre de points.
const STEP = 0.005, LIFT = 0.0032; // LIFT : au-dessus du plan des ContactShadows (y 0,002) qui grisait le papier
const EDGE_R = 0.014; // arrondi du bord de la table (+ épaisseur)
function buildPath(edge: number) {
  const pts: { x: number; y: number; z: number }[] = [];
  for (let k = 0; k * STEP <= LENGTH + STEP; k++) {
    const s = k * STEP;
    let y: number, z: number;
    if (s <= edge) {
      // ondulations douces (≈ 6 cm, 2,5 mm), amorties près du rouleau et du bord
      const fade = Math.min(1, s / 0.05) * Math.min(1, (edge - s) / 0.04);
      y = LIFT + fade * (Math.sin((s / 0.06) * Math.PI * 2) * 0.5 + 0.5) * 0.0025;
      z = s;
    } else if (s <= edge + (EDGE_R * Math.PI) / 2) {
      const a = (s - edge) / EDGE_R; // quart de tour sur l'arrondi du bord
      y = LIFT - EDGE_R + EDGE_R * Math.cos(a);
      z = edge + EDGE_R * Math.sin(a);
    } else {
      const t = s - edge - (EDGE_R * Math.PI) / 2; // chute : quasi verticale, le bas s'écarte un peu du chant
      y = LIFT - EDGE_R - t;
      z = edge + EDGE_R + 0.03 * (1 - Math.exp(-t / 0.08));
    }
    pts.push({ x: Math.sin(s * 7) * 0.004, y, z });
  }
  return pts;
}

// feuille de papier : crème, fines gaufrures en losanges, ligne de perforation en pointillés à chaque raccord
function usePaperTexture() {
  return useMemo(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    const g = c.getContext("2d")!;
    g.fillStyle = "#ffffff"; g.fillRect(0, 0, 256, 256);
    g.strokeStyle = "rgba(200,194,180,.14)"; g.lineWidth = 1;
    for (let i = -256; i < 512; i += 12) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 256, 256); g.stroke(); g.beginPath(); g.moveTo(i, 256); g.lineTo(i + 256, 0); g.stroke(); }
    g.fillStyle = "rgba(196,189,174,.35)"; // perforation discrète entre deux feuilles
    for (let y = 2; y < 256; y += 9) g.fillRect(0, y, 2, 3);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
    return t;
  }, []);
}
// bout du rouleau : anneaux concentriques (plis visibles) + trou du tube ; la face latérale porte un trait pour voir tourner
function useRollTextures() {
  return useMemo(() => {
    const mk = (draw: (g: CanvasRenderingContext2D) => void) => {
      const c = document.createElement("canvas"); c.width = c.height = 256;
      const g = c.getContext("2d")!; draw(g);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
    };
    const cap = mk((g) => {
      g.fillStyle = "#f2eee4"; g.fillRect(0, 0, 256, 256);
      g.strokeStyle = "rgba(160,152,136,.55)";
      for (let k = 0; k < 18; k++) { const rr = (CORE_R / R0 + (1 - CORE_R / R0) * (k / 18)) * 128; g.lineWidth = 1.1; g.beginPath(); g.arc(128, 128, rr, 0, Math.PI * 2); g.stroke(); }
    });
    const side = mk((g) => {
      g.fillStyle = "#f6f3ec"; g.fillRect(0, 0, 256, 256);
      g.fillStyle = "rgba(175,168,152,.55)"; g.fillRect(126, 0, 4, 256); // raccord de feuille
      g.fillStyle = "rgba(255,255,255,.4)"; g.fillRect(130, 0, 3, 256);
      g.strokeStyle = "rgba(190,184,170,.22)";
      for (let i = 0; i < 256; i += 10) { g.beginPath(); g.moveTo(0, i); g.lineTo(256, i); g.stroke(); }
    });
    return { cap, side };
  }, []);
}

export function ToiletPaper({
  position = [0.5, 0, -0.24],
  rotation = [0, TABLE_POSE.rotationY, 0], // aligné sur la table : le papier part droit vers le bord avant
  scale = 1,
}: {
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
}) {
  // distance du rouleau au bord avant de la table, le long de l'axe z du composant (orienté comme la table)
  const edge = useMemo(() => {
    const dx = position[0] - TABLE_POSE.position[0], dz = position[2] - TABLE_POSE.position[2];
    const zt = -dx * Math.sin(-TABLE_POSE.rotationY) + dz * Math.cos(-TABLE_POSE.rotationY);
    return (0.79 * TABLE_POSE.depthScale) / 2 - zt - EDGE_R;
  }, [position[0], position[2]]); // eslint-disable-line react-hooks/exhaustive-deps
  const path = useMemo(() => buildPath(edge), [edge]);
  const paperTex = usePaperTexture();
  const { cap, side } = useRollTextures();
  const [count, setCount] = useState(0); // feuilles déroulées
  const [hovered, setHovered] = useState(false);
  const uRef = useRef(0); // longueur déroulée (animée)
  const spin = useRef(0);
  const rollY = useRef<THREE.Group>(null); // rotation propre du rouleau
  const rollBody = useRef<THREE.Group>(null); // gabarit (rayon) du rouleau
  const holder = useRef<THREE.Group>(null);
  const ribbon = useRef<THREE.Mesh>(null);

  // ruban : 2 sommets par échantillon (bords gauche / droit), bords qui rebiquent un peu ; seule la partie déroulée est dessinée
  const geom = useMemo(() => {
    const n = path.length;
    const pos = new Float32Array(n * 6), uv = new Float32Array(n * 4), idx: number[] = [];
    for (let i = 0; i < n; i++) {
      const p = path[i], arc = i * STEP;
      const curl = p.y > 0 ? 0.0012 * (Math.sin(arc * 41) * 0.5 + 0.5) : 0;
      pos.set([p.x - WIDTH / 2, p.y + curl, p.z, p.x + WIDTH / 2, p.y + curl * 0.6, p.z], i * 6);
      uv.set([arc / SHEET, 0, arc / SHEET, 1], i * 4);
      // ordre des sommets : normales vers le haut (avant : vers le bas → papier grisé)
      if (i < n - 1) idx.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    g.setDrawRange(0, 0);
    return g;
  }, [path]);
  useEffect(() => () => geom.dispose(), [geom]);

  useFrame((_, delta) => {
    const target = Math.min(count, SHEETS) * SHEET;
    const prev = uRef.current;
    uRef.current = THREE.MathUtils.lerp(prev, target, Math.min(1, delta * (target < prev ? 9 : 5)));
    if (Math.abs(uRef.current - target) < 1e-4) uRef.current = target;
    const u = uRef.current, R = radiusAt(u);

    // le rouleau tourne de du / R et maigrit ; il reste posé sur la table
    spin.current += (u - prev) / Math.max(R, CORE_R);
    if (rollY.current) rollY.current.rotation.y = spin.current;
    if (rollBody.current) rollBody.current.scale.set(R / R0, 1, R / R0);
    if (holder.current) holder.current.position.y = Math.max(R, CORE_R + 0.002);

    // papier visible : jusqu'à l'arc u (2 sommets × 3 indices par échantillon)
    const samples = Math.min(path.length - 1, Math.floor(u / STEP));
    geom.setDrawRange(0, samples * 6);
  });

  const tap = useTap((e) => {
    if (deskCursor.grabbed) return; // souris du bureau saisie : elle gère les clics
    e.stopPropagation();
    setCount((c) => (c >= SHEETS ? 0 : c + 1)); // au bout : un clic remet un rouleau neuf
  });

  const label = count === 0 ? "Multitâche : mouchoirs, essuie-tout, support émotionnel" : count < SHEETS ? `Feuille ${count}/${SHEETS}` : "Fin du rouleau — clique pour en remettre un";

  return (
    <group
      position={position}
      rotation={rotation}
      scale={scale}
      onPointerOver={(e) => {
        if (deskCursor.grabbed) return;
        e.stopPropagation();
        setHovered(true);
        document.body.style.cursor = "pointer";
      }}
      onPointerOut={() => {
        setHovered(false);
        if (!deskCursor.grabbed) document.body.style.cursor = "";
      }}
      {...tap}
    >
      {/* rouleau couché (axe selon x) */}
      <group ref={holder} position={[0, R0, 0]} rotation={[0, 0, Math.PI / 2]}>
        <group ref={rollY}>
          {/* tube en carton (creux, bords arrondis par la double face) */}
          <mesh castShadow receiveShadow>
            <cylinderGeometry args={[CORE_R, CORE_R, WIDTH + 0.002, 28, 1, true]} />
            <meshStandardMaterial color="#b58d63" roughness={0.9} metalness={0} side={THREE.DoubleSide} />
          </mesh>
          <group ref={rollBody}>
            {/* épaisseur de papier : tuyau entre le tube et le rayon extérieur (face intérieure cachée par le tube) */}
            <mesh castShadow receiveShadow>
              <cylinderGeometry args={[R0, R0, WIDTH, 48, 1, true]} />
              <meshStandardMaterial map={side} color={hovered ? "#ffffff" : "#f6f3ec"} roughness={0.85} metalness={0} />
            </mesh>
            {/* bouts : anneaux de plis */}
            {[1, -1].map((s) => (
              <mesh key={s} position={[0, (s * WIDTH) / 2, 0]} rotation={[(-s * Math.PI) / 2, 0, 0]} receiveShadow>
                <ringGeometry args={[CORE_R, R0, 48]} />
                <meshStandardMaterial map={cap} roughness={0.9} metalness={0} />
              </mesh>
            ))}
          </group>
        </group>
      </group>

      {/* papier étalé sur la table */}
      <mesh ref={ribbon} geometry={geom} receiveShadow>
        <meshStandardMaterial map={paperTex} color="#f5f2eb" roughness={0.88} metalness={0} transparent={false} side={THREE.DoubleSide} />
      </mesh>

      {/* Tooltip au survol */}
      {hovered && (
        <Html position={[0, 0.12, 0]} center distanceFactor={0.9} style={{ pointerEvents: "none" }}>
          <div className="whitespace-nowrap rounded-full bg-zinc-900/90 px-2.5 py-1 text-[10px] font-medium text-white shadow-sm">{label}</div>
        </Html>
      )}
    </group>
  );
}
