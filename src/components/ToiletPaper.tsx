"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import * as THREE from "three";
import { deskCursor } from "@/lib/scroll";
import { useTap } from "@/lib/useTap";

// Rouleau de PQ réaliste, couché sur le côté. Chaque clic déroule une feuille : le papier reste étalé sur la table
// (en S : un aller, un demi-tour, un retour), le rouleau tourne et maigrit réellement (rayon calculé d'après la longueur
// restante) jusqu'à ne plus laisser que le tube en carton. Après la dernière feuille, un clic remet un rouleau neuf.
// Dimensions réelles (m) : largeur 10 cm, tube Ø 3,9 cm ; l'épaisseur des plis est un peu exagérée pour que le rouleau
// reste crédible malgré le nombre réduit de feuilles (8 × 9 cm), le tracé devant tenir sur la table.
const WIDTH = 0.1, CORE_R = 0.0195, SHEET = 0.09, SHEETS = 8, PLY = 0.0055;
const LENGTH = SHEET * SHEETS;
const R0 = Math.sqrt(CORE_R ** 2 + (LENGTH * PLY) / Math.PI); // rayon du rouleau plein (≈ 4 cm)
const radiusAt = (u: number) => Math.sqrt(CORE_R ** 2 + (Math.max(0, LENGTH - u) * PLY) / Math.PI);

// tracé du papier au sol, dans le repère du composant (x vers la droite, z vers l'avant), départ sous le rouleau
const RUN = 0.25, LANE = 0.14, STEP = 0.006;
function buildPath() {
  const pts: { x: number; z: number; tx: number; tz: number }[] = [];
  const push = (x: number, z: number, tx: number, tz: number) => pts.push({ x, z, tx, tz });
  for (let s = 0; s < RUN; s += STEP) push(0, s, 0, 1);
  const r = LANE / 2;
  for (let a = 0; a < Math.PI; a += STEP / r) push(-r + r * Math.cos(a), RUN + r * Math.sin(a), -Math.sin(a), Math.cos(a));
  for (let s = 0; s <= RUN; s += STEP) push(-LANE, RUN - s, 0, -1);
  return pts;
}

// feuille de papier : crème, fines gaufrures en losanges, ligne de perforation en pointillés à chaque raccord
function usePaperTexture() {
  return useMemo(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    const g = c.getContext("2d")!;
    g.fillStyle = "#fcfbf8"; g.fillRect(0, 0, 256, 256);
    g.strokeStyle = "rgba(180,174,160,.32)"; g.lineWidth = 1;
    for (let i = -256; i < 512; i += 12) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 256, 256); g.stroke(); g.beginPath(); g.moveTo(i, 256); g.lineTo(i + 256, 0); g.stroke(); }
    g.fillStyle = "rgba(150,142,128,.55)"; // perforation : pointillés sur le bord de la feuille
    for (let y = 2; y < 256; y += 9) g.fillRect(0, y, 4, 4);
    g.fillStyle = "rgba(255,255,255,.5)"; g.fillRect(4, 0, 2, 256);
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
  rotation = [0, 0, 0],
  scale = 1,
}: {
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
}) {
  const path = useMemo(buildPath, []);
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

  // ruban : 2 sommets par échantillon (bord gauche / droit), froissé légèrement ; on n'en dessine que la partie déroulée
  const geom = useMemo(() => {
    const n = path.length;
    const pos = new Float32Array(n * 6), uv = new Float32Array(n * 4), idx: number[] = [];
    let arc = 0;
    for (let i = 0; i < n; i++) {
      const p = path[i];
      if (i > 0) arc += Math.hypot(p.x - path[i - 1].x, p.z - path[i - 1].z);
      const sx = p.tz, sz = -p.tx; // vecteur latéral
      const wob = Math.sin(i * 0.55) * 0.0006 + Math.sin(i * 1.7 + 1) * 0.0003;
      const edge = (k: number) => 0.0008 + wob + (Math.sin(i * 0.9 + k * 2.1) * 0.5 + 0.5) * 0.0011;
      pos.set([p.x - (sx * WIDTH) / 2, edge(0), p.z - (sz * WIDTH) / 2, p.x + (sx * WIDTH) / 2, edge(1), p.z + (sz * WIDTH) / 2], i * 6);
      uv.set([arc / SHEET, 0, arc / SHEET, 1], i * 4);
      if (i < n - 1) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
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
      <mesh ref={ribbon} geometry={geom} receiveShadow castShadow>
        <meshStandardMaterial map={paperTex} roughness={0.88} metalness={0} side={THREE.DoubleSide} />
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
