"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { NIGHT_CHANGED, TOGGLE_NIGHT, ambience } from "@/lib/ambience";
import { laptop } from "@/lib/laptop";

// ——— Soleil filtré par des palmes ———
// Une SpotLight chaude projette une silhouette de feuillage (texture canvas, `light.map` : nécessite castShadow).
// Les palmes sont pré-dessinées floues une fois ; à ~20 i/s on recompose le canvas en les faisant osciller (vent léger).
type Frond = { img: HTMLCanvasElement; x: number; y: number; rot: number; amp: number; speed: number; phase: number; scale: number };

function drawFrond(len: number, seed: number) {
  const S = 512, c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;
  let s = seed;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  g.filter = "blur(2.5px)"; // ombres nettes mais pas découpées
  g.translate(S / 2, S - 20);
  g.strokeStyle = g.fillStyle = "#000";
  // tige courbe + folioles fines de part et d'autre
  const pts: [number, number][] = [];
  for (let i = 0; i <= 30; i++) { const t = i / 30; pts.push([Math.sin(t * 1.6) * 60 * t, -t * len]); }
  g.lineWidth = 6; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
  for (let i = 3; i < pts.length - 1; i++) {
    const [x, y] = pts[i], t = i / 30;
    for (const side of [-1, 1]) {
      const l = (1 - t * 0.7) * (110 + r() * 40), a = side * (0.9 + r() * 0.3) - 0.35 * side * t;
      g.lineWidth = 9 * (1 - t * 0.5);
      g.beginPath(); g.moveTo(x, y);
      g.quadraticCurveTo(x + Math.sin(a) * l * 0.5, y - Math.cos(a) * l * 0.3, x + Math.sin(a) * l, y - Math.cos(a) * l * 0.2 + l * 0.25);
      g.stroke();
    }
  }
  return c;
}

const SUN = 2.0; // le soleil à palmes devient la lumière principale de jour (la directionnelle est baissée)

export function Sunlight() {
  const light = useRef<THREE.SpotLight>(null);
  const { canvas, ctx, tex, fronds } = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 512;
    const ctx = canvas.getContext("2d")!;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const fronds: Frond[] = [
      // palmes qui entrent par les bords et couvrent le milieu du faisceau (= la table)
      { img: drawFrond(470, 3), x: 90, y: 470, rot: 0.75, amp: 0.05, speed: 0.7, phase: 0, scale: 1.05 },
      { img: drawFrond(430, 7), x: 470, y: 470, rot: -0.85, amp: 0.06, speed: 0.55, phase: 1.7, scale: 1 },
      { img: drawFrond(400, 11), x: 330, y: 20, rot: 2.75, amp: 0.04, speed: 0.8, phase: 3.1, scale: 0.95 },
      { img: drawFrond(360, 19), x: 30, y: 150, rot: 2.1, amp: 0.05, speed: 0.62, phase: 4.4, scale: 0.9 },
    ];
    return { canvas, ctx, tex, fronds };
  }, []);
  const target = useMemo(() => new THREE.Object3D(), []);
  const tick = useRef(0);
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    target.position.set(0.05, 0, -0.15);
    scene.add(target);
    if (light.current) light.current.target = target;
    return () => { scene.remove(target); };
  }, [scene, target]);

  useFrame((state) => {
    const l = light.current;
    if (!l) return;
    // le soleil s'éteint la nuit
    l.intensity = SUN * (1 - ambience.night);
    l.visible = ambience.night < 0.98;
    if (tick.current++ % 3 !== 0 || !l.visible) return;
    const t = state.clock.elapsedTime;
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, 512, 512);
    ctx.globalAlpha = 0.92; // ombre marquée, pas noire
    for (const f of fronds) {
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.rotate(f.rot + Math.sin(t * f.speed + f.phase) * f.amp + Math.sin(t * f.speed * 2.3 + f.phase) * f.amp * 0.3);
      ctx.scale(f.scale, f.scale);
      ctx.drawImage(f.img, -256, -492);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    // vignettage rond du faisceau
    const grad = ctx.createRadialGradient(256, 256, 200, 256, 256, 256);
    grad.addColorStop(0, "rgba(0,0,0,0)"); grad.addColorStop(1, "rgba(0,0,0,1)");
    ctx.fillStyle = grad; ctx.fillRect(0, 0, 512, 512);
    tex.needsUpdate = true;
  });

  return (
    <spotLight
      ref={light}
      position={[1.1, 1.75, 0.55]}
      angle={0.42}
      penumbra={0.35}
      decay={0}
      color="#ffd7a1"
      intensity={SUN}
      map={tex}
      castShadow
      shadow-mapSize={[1024, 1024]}
      shadow-bias={-0.0002}
      shadow-normalBias={0.002}
      shadow-camera-near={0.6}
      shadow-camera-far={4}
    />
  );
}

// ——— Transition jour → nuit ———
// La nuit : pièce bleutée, lune faible, l'écran du MacBook devient la source principale (halo renforcé).
const DAY = { bg: new THREE.Color("#eae6df"), sky: new THREE.Color("#f0f9ff"), ground: new THREE.Color("#e7e5e4"), dir: new THREE.Color("#fff5e6") };
const WARM = new THREE.Color("#8a6a45");
const NIGHT = { bg: new THREE.Color("#0b0d14"), sky: new THREE.Color("#3b4a78"), ground: new THREE.Color("#15151c"), dir: new THREE.Color("#9fb3ff") };

export type AmbienceRefs = {
  ambient: React.RefObject<THREE.AmbientLight | null>;
  hemi: React.RefObject<THREE.HemisphereLight | null>;
  dir: React.RefObject<THREE.DirectionalLight | null>;
  glow: React.RefObject<THREE.RectAreaLight | null>;
};

export function Ambience({ refs, base }: { refs: AmbienceRefs; base: { ambient: number; hemi: number; dir: number; env: number; glow: number } }) {
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    // la nuit tombe : la lampe s'allume ; le jour revient : elle s'éteint (un clic sur la lampe reste possible)
    const toggle = () => { ambience.target = ambience.target > 0.5 ? 0 : 1; ambience.lampOn = ambience.target > 0.5; window.dispatchEvent(new Event(NIGHT_CHANGED)); };
    window.addEventListener(TOGGLE_NIGHT, toggle);
    return () => window.removeEventListener(TOGGLE_NIGHT, toggle);
  }, []);
  const last = useRef(-1);
  useFrame((_, dt) => {
    ambience.night = THREE.MathUtils.damp(ambience.night, ambience.target, 1.6, dt);
    if (Math.abs(ambience.night - ambience.target) < 1e-3) ambience.night = ambience.target;
    const n = ambience.night, L = ambience.lamp, lid = laptop.c;
    const key = n * 1000 + L + lid * 1e6;
    if (key === last.current) return;
    last.current = key;
    const e = n * n * (3 - 2 * n);
    if (scene.background instanceof THREE.Color) scene.background.copy(DAY.bg).lerp(NIGHT.bg, e);
    if (scene.fog) (scene.fog as THREE.Fog).color.copy(DAY.bg).lerp(NIGHT.bg, e);
    scene.environmentIntensity = THREE.MathUtils.lerp(base.env, 0.04, e);
    if (refs.ambient.current) refs.ambient.current.intensity = THREE.MathUtils.lerp(base.ambient, 0.0, e);
    const h = refs.hemi.current;
    // lampe allumée la nuit : un peu de lumière chaude renvoyée par la pièce (on distingue toute la scène)
    if (h) { h.intensity = THREE.MathUtils.lerp(base.hemi, 0.07 + 0.16 * L, e); h.color.copy(DAY.sky).lerp(NIGHT.sky, e).lerp(WARM, 0.6 * L * e); h.groundColor.copy(DAY.ground).lerp(NIGHT.ground, e); }
    const d = refs.dir.current;
    if (d) { d.intensity = THREE.MathUtils.lerp(base.dir, 0.08, e); d.color.copy(DAY.dir).lerp(NIGHT.dir, e); }
    // halo de l'écran : s'éteint quand on rabat l'écran (il fait face au clavier)
    if (refs.glow.current) refs.glow.current.intensity = THREE.MathUtils.lerp(base.glow, 2.4, e) * Math.max(0, 1 - lid * 1.6);
    document.body.style.background = `#${DAY.bg.clone().lerp(NIGHT.bg, e).getHexString()}`;
  });
  return null;
}
