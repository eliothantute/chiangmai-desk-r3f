"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import * as THREE from "three";
import { deskCursor } from "@/lib/scroll";
import { useTap } from "@/lib/useTap";
import { TABLE_POSE } from "@/lib/cameraKeyframes";
import { windAt } from "@/lib/airflow";
import { play } from "@/lib/sound";

// Rouleau de PQ debout. Chaque clic déroule une feuille : le papier (épais, opaque) quitte le rouleau à la verticale,
// bascule à plat sur la table puis s'entasse en plis désordonnés (allers-retours repliés, froissures, bords soulevés),
// chaque couche reposant sur les précédentes. Le rouleau tourne et maigrit réellement jusqu'au tube en carton ;
// après la dernière feuille, un clic remet un rouleau neuf.
// Dimensions ×1,25 (largeur 12,5 cm, tube Ø 4,9 cm) pour être proportionné au ventilateur et au sachet de chips.
const K = 1.25;
const WIDTH = 0.1 * K, CORE_R = 0.0195 * K, SHEET = 0.09, SHEETS = 8, PLY = 0.0055 * K * K;
const LENGTH = SHEET * SHEETS;
const R0 = Math.sqrt(CORE_R ** 2 + (LENGTH * PLY) / Math.PI); // rayon du rouleau plein
const radiusAt = (u: number) => Math.sqrt(CORE_R ** 2 + (Math.max(0, LENGTH - u) * PLY) / Math.PI);

const STEP = 0.005; // pas d'arc du tracé
const THICK = 0.0018; // épaisseur visible du papier (2 plis, un peu exagérée)
const BASE = 0.0032; // au-dessus du plan des ContactShadows (y 0,002)
const TWIST = 0.11; // longueur de la bascule verticale → à plat
const N = Math.ceil(LENGTH / STEP) + 1;
const C = new Float32Array(N * 3), L = new Float32Array(N * 3); // centres / latéraux du ruban (tampons de travail)

const rng = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

type Pile = { x: Float32Array; y: Float32Array; z: Float32Array; lx: Float32Array; ly: Float32Array; lz: Float32Array };

// Tas de papier (repère du composant aligné sur la table : x à droite, z vers l'avant), à partir de la fin de la bascule.
// Segments presque droits dans un couloir devant le rouleau, reliés par des replis (le papier revient sur lui-même) ;
// hauteur = appui sur les couches déjà posées (carte de hauteur) + froissures ; inclinaison latérale aléatoire.
function buildPile(): Pile {
  const r = rng(7);
  const n = N, x = new Float32Array(n), y = new Float32Array(n), z = new Float32Array(n);
  const lx = new Float32Array(n), ly = new Float32Array(n), lz = new Float32Array(n);
  const i0 = Math.round(TWIST / STEP);
  // 1) tracé au sol : départ en fin de bascule, allers-retours dans z ∈ [0,10 ; 0,36], dérive en x bornée
  let px = 0.035, pz = TWIST, dir = 1, head = 0.15, segEnd = 0.26 + r() * 0.1;
  const fold = new Uint8Array(n);
  for (let i = i0; i < n; i++) {
    x[i] = px; z[i] = pz;
    const hx = Math.sin(head) * dir, hz = Math.cos(head) * dir;
    lx[i] = hz; lz[i] = -hx; // latéral horizontal ⟂ au cap
    if ((dir > 0 && pz >= segEnd) || (dir < 0 && pz <= segEnd)) {
      // repli : on repart dans l'autre sens, nouvel angle, nouvelle borne
      dir = -dir; fold[i] = 1;
      head = (r() - 0.5) * 0.7 + (px > 0.03 ? -0.2 : 0.2) * dir;
      segEnd = dir > 0 ? 0.27 + r() * 0.09 : 0.1 + r() * 0.08;
      continue; // le repli occupe ce pas sans avancer (pli serré)
    }
    head += (r() - 0.5) * 0.12;
    px = Math.min(0.06, Math.max(0.0, px + Math.sin(head) * dir * STEP));
    pz += Math.cos(head) * dir * STEP;
  }
  // 2) froissures (bosses) et inclinaison latérale, en bruit lissé
  const bumps = Array.from({ length: 22 }, () => ({ s: r() * LENGTH, a: 0.003 + r() * 0.01, w: 0.012 + r() * 0.025 }));
  const tilt = (s: number) => Math.sin(s * 23 + 1.3) * 0.07 + Math.sin(s * 61 + 4.1) * 0.04;
  // 3) hauteurs : appui sur les couches précédentes (échantillons d'avant le dernier repli, empreintes qui se chevauchent)
  let layerStart = i0;
  for (let i = i0; i < n; i++) {
    if (fold[i]) layerStart = i;
    let support = BASE;
    for (let j = i0; j < layerStart - 2; j++)
      if (Math.abs(z[j] - z[i]) < 0.012 && Math.abs(x[j] - x[i]) < WIDTH * 0.8) support = Math.max(support, y[j] + THICK * 1.6);
    const s = i * STEP;
    let c = 0;
    for (const b of bumps) c += b.a * Math.exp(-(((s - b.s) / b.w) ** 2));
    const t = tilt(s);
    y[i] = support + c + Math.abs(Math.sin(t)) * WIDTH * 0.5;
    // latéral incliné autour du cap
    const ct = Math.cos(t), st = Math.sin(t);
    lx[i] *= ct; lz[i] *= ct; ly[i] = st;
  }
  // replis : petite boucle qui monte au niveau de la couche suivante
  for (let i = i0 + 1; i < n - 1; i++) if (fold[i]) y[i] = Math.max(y[i], (y[i - 1] + y[i + 1]) / 2 + 0.004);
  // pas de marches : pente limitée dans les deux sens
  for (let pass = 0; pass < 2; pass++) {
    for (let i = i0 + 1; i < n; i++) y[i] = Math.max(y[i], y[i - 1] - 0.5 * STEP);
    for (let i = n - 2; i >= i0; i--) y[i] = Math.max(y[i], y[i + 1] - 0.5 * STEP);
  }
  return { x, y, z, lx, ly, lz };
}

// papier : blanc cassé uni avec un grain très léger (aucune ligne)
function usePaperTexture() {
  return useMemo(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    const g = c.getContext("2d")!;
    g.fillStyle = "#ffffff"; g.fillRect(0, 0, 256, 256);
    const r = rng(3);
    for (let k = 0; k < 2600; k++) { g.fillStyle = `rgba(190,182,166,${0.05 + r() * 0.08})`; g.fillRect(r() * 256, r() * 256, 1.5, 1.5); }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
    return t;
  }, []);
}
// dessus du rouleau : spires très discrètes
function useCapTexture() {
  return useMemo(() => {
    const c = document.createElement("canvas"); c.width = c.height = 256;
    const g = c.getContext("2d")!;
    g.fillStyle = "#f4f1ea"; g.fillRect(0, 0, 256, 256);
    g.strokeStyle = "rgba(170,162,146,.18)";
    for (let k = 0; k < 14; k++) { const rr = (CORE_R / R0 + (1 - CORE_R / R0) * (k / 14)) * 128; g.lineWidth = 1; g.beginPath(); g.arc(128, 128, rr, 0, Math.PI * 2); g.stroke(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
  }, []);
}

export function ToiletPaper({
  position = [0.5, 0, -0.24],
  rotation = [0, TABLE_POSE.rotationY, 0], // aligné sur la table
  scale = 1,
}: {
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
}) {
  const pile = useMemo(buildPile, []);
  const paperTex = usePaperTexture();
  const cap = useCapTexture();
  const [count, setCount] = useState(0);
  const [hovered, setHovered] = useState(false);
  const uRef = useRef(0);
  const lastR = useRef(-1);
  const basePos = useRef<Float32Array | null>(null); // positions au repos (avant le souffle du ventilateur)
  const root = useRef<THREE.Group>(null);
  const wind = useRef({ s: 0, p: new THREE.Vector3(), w: new THREE.Vector3(), fluttering: false });
  const spin = useRef(0);
  const rollY = useRef<THREE.Group>(null);
  const rollBody = useRef<THREE.Group>(null);

  // Ruban épais : 8 sommets par échantillon (dessus ×2, dessous ×2, chant gauche ×2, chant droit ×2) pour des arêtes nettes.
  const geom = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(N * 8 * 3), 3));
    const uv = new Float32Array(N * 8 * 2);
    for (let i = 0; i < N; i++) {
      const u = (i * STEP) / SHEET;
      uv.set([u, 0, u, 1, u, 0, u, 1, u, 0, u, 0.02, u, 1, u, 0.98], i * 16);
    }
    g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    const idx: number[] = [];
    for (let i = 0; i < N - 1; i++) {
      const a = i * 8, b = (i + 1) * 8;
      idx.push(a, b, a + 1, a + 1, b, b + 1); // dessus
      idx.push(a + 2, a + 3, b + 2, a + 3, b + 3, b + 2); // dessous
      idx.push(a + 4, a + 5, b + 4, a + 5, b + 5, b + 4); // chant gauche
      idx.push(a + 6, b + 6, a + 7, a + 7, b + 6, b + 7); // chant droit
    }
    g.setIndex(idx);
    g.setDrawRange(0, 0);
    return g;
  }, []);
  useEffect(() => () => geom.dispose(), [geom]);

  // positions : bascule (dépend du rayon courant du rouleau) + tas précalculé
  const fill = (R: number) => {
    const pos = geom.attributes.position as THREE.BufferAttribute;
    const arr = pos.array as Float32Array;
    const it = Math.round(TWIST / STEP);
    const end = { x: pile.x[it], y: pile.y[it], z: pile.z[it] };
    // 1) centres et latéraux
    for (let i = 0; i < N; i++) {
      if (i < it) {
        // bascule : le papier quitte le rouleau à la verticale (largeur selon y, bord bas sur la table) et se couche
        const t = i / it, e = t * t * (3 - 2 * t);
        const a = e * (Math.PI / 2);
        C.set([THREE.MathUtils.lerp(R + THICK, end.x, e), BASE + Math.cos(a) * (WIDTH / 2) + 0.0004 + e * (end.y - BASE), THREE.MathUtils.lerp(0, end.z, t)], i * 3);
        L.set([Math.sin(a), Math.cos(a), 0], i * 3); // latéral : de y (vertical) vers x (à plat)
      } else {
        C.set([pile.x[i], pile.y[i], pile.z[i]], i * 3);
        L.set([pile.lx[i], pile.ly[i], pile.lz[i]], i * 3);
      }
    }
    // 2) ruban : épaisseur le long de la normale n = tangente × latéral (orientée vers le haut / l'extérieur)
    const tn = new THREE.Vector3(), la = new THREE.Vector3(), nn = new THREE.Vector3();
    for (let i = 0; i < N; i++) {
      const a0 = Math.max(0, i - 1), a1 = Math.min(N - 1, i + 1);
      tn.set(C[a1 * 3] - C[a0 * 3], C[a1 * 3 + 1] - C[a0 * 3 + 1], C[a1 * 3 + 2] - C[a0 * 3 + 2]).normalize();
      la.fromArray(L, i * 3);
      nn.crossVectors(tn, la);
      if (nn.lengthSq() < 1e-8) nn.set(0, 1, 0);
      nn.normalize();
      if (nn.y + nn.x * 0.3 < 0) nn.negate();
      const cx = C[i * 3], cy = C[i * 3 + 1], cz = C[i * 3 + 2], lx = la.x, ly = la.y, lz = la.z;
      const hw = WIDTH / 2, h = THICK;
      const Lx = cx - lx * hw, Ly = cy - ly * hw, Lz = cz - lz * hw;
      const Rx = cx + lx * hw, Ry = cy + ly * hw, Rz = cz + lz * hw;
      const ox = nn.x * h, oy = nn.y * h, oz = nn.z * h;
      const o = i * 24;
      arr.set([Lx + ox, Ly + oy, Lz + oz, Rx + ox, Ry + oy, Rz + oz], o); // dessus
      arr.set([Lx, Ly, Lz, Rx, Ry, Rz], o + 6); // dessous
      arr.set([Lx, Ly, Lz, Lx + ox, Ly + oy, Lz + oz], o + 12); // chant gauche
      arr.set([Rx, Ry, Rz, Rx + ox, Ry + oy, Rz + oz], o + 18); // chant droit
    }
    pos.needsUpdate = true;
    basePos.current = new Float32Array(arr);
    geom.computeVertexNormals();
    geom.computeBoundingSphere();
  };

  useFrame((_, delta) => {
    const target = Math.min(count, SHEETS) * SHEET;
    const prev = uRef.current;
    uRef.current = THREE.MathUtils.lerp(prev, target, Math.min(1, delta * (target < prev ? 9 : 5)));
    if (Math.abs(uRef.current - target) < 1e-4) uRef.current = target;
    const u = uRef.current, R = radiusAt(u);

    // le rouleau (debout) tourne de du / R autour de son axe et maigrit
    spin.current += (u - prev) / Math.max(R, CORE_R);
    if (rollY.current) rollY.current.rotation.y = -spin.current;
    if (rollBody.current) rollBody.current.scale.set(R / R0, 1, R / R0);
    if (Math.abs(R - lastR.current) > 2e-4) { fill(R); lastR.current = R; }

    const samples = Math.min(N - 1, Math.floor(u / STEP));
    geom.setDrawRange(0, samples * 24);

    // souffle du ventilateur sur le tas : les feuilles frémissent, les bords se soulèvent, le bout libre plus que le reste
    const W = wind.current, base = basePos.current;
    if (root.current) {
      root.current.localToWorld(W.p.set(0.03, 0.01, 0.24));
      W.s = THREE.MathUtils.damp(W.s, windAt(W.p, W.w), 4, delta);
    }
    if (base && (W.s > 0.004 || W.fluttering)) {
      const arr = (geom.attributes.position as THREE.BufferAttribute).array as Float32Array;
      arr.set(base);
      const it = Math.round(TWIST / STEP), t = performance.now() / 1000;
      if (W.s > 0.004) {
        for (let i = it; i <= samples; i++) {
          const along = (i - it) / Math.max(1, samples - it);
          const lift = 0.022 * W.s * (0.25 + 0.75 * along ** 1.5) * (0.6 + 0.4 * Math.sin(t * 13 + i * 0.55));
          const tilt = 0.7 * Math.sin(t * 8.5 + i * 0.32);
          const o = i * 24;
          for (const v of [0, 2, 4, 5]) arr[o + v * 3 + 1] += lift * (1 + tilt); // bord gauche
          for (const v of [1, 3, 6, 7]) arr[o + v * 3 + 1] += lift * (1 - tilt); // bord droit
        }
      }
      W.fluttering = W.s > 0.004;
      geom.attributes.position.needsUpdate = true;
      geom.computeVertexNormals();
    }
  });

  const tap = useTap((e) => {
    if (deskCursor.grabbed) return;
    e.stopPropagation();
    setCount((c) => (c >= SHEETS ? 0 : c + 1));
    play("paper");
  });

  const label = count === 0 ? "Multitâche : mouchoirs, essuie-tout, support émotionnel" : count < SHEETS ? `Feuille ${count}/${SHEETS}` : "Fin du rouleau — clique pour en remettre un";

  return (
    <group
      ref={root}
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
      {/* rouleau debout (axe vertical), posé sur la table */}
      <group position={[0, WIDTH / 2 + 0.0005, 0]}>
        <group ref={rollY}>
          <mesh castShadow receiveShadow>
            <cylinderGeometry args={[CORE_R, CORE_R, WIDTH + 0.002, 32, 1, true]} />
            <meshStandardMaterial color="#b58d63" roughness={0.9} metalness={0} side={THREE.DoubleSide} />
          </mesh>
          <group ref={rollBody}>
            <mesh castShadow receiveShadow>
              <cylinderGeometry args={[R0, R0, WIDTH, 64, 1, true]} />
              <meshStandardMaterial map={paperTex} color={hovered ? "#ffffff" : "#f5f2eb"} roughness={0.88} metalness={0} />
            </mesh>
            {[1, -1].map((s) => (
              <mesh key={s} position={[0, (s * WIDTH) / 2, 0]} rotation={[(-s * Math.PI) / 2, 0, 0]} receiveShadow>
                <ringGeometry args={[CORE_R, R0, 64]} />
                <meshStandardMaterial map={cap} roughness={0.9} metalness={0} />
              </mesh>
            ))}
          </group>
        </group>
      </group>

      {/* papier déroulé : ruban épais, opaque */}
      <mesh geometry={geom} castShadow receiveShadow>
        <meshStandardMaterial map={paperTex} color="#f5f2eb" roughness={0.88} metalness={0} side={THREE.DoubleSide} />
      </mesh>

      {hovered && (
        <Html position={[0, WIDTH + 0.04, 0]} center distanceFactor={0.9} style={{ pointerEvents: "none" }}>
          <div className="whitespace-nowrap rounded-full bg-zinc-900/90 px-2.5 py-1 text-[10px] font-medium text-white shadow-sm">{label}</div>
        </Html>
      )}
    </group>
  );
}
