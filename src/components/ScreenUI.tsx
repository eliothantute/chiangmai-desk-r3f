"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { ThreeEvent } from "@react-three/fiber";
import { DESK_CLICK, deskCursor, scroll } from "@/lib/scroll";
import { OPEN_SITE, PROJECTS } from "@/lib/projects";
import { raycastIfVisible, useTap } from "@/lib/useTap";
import { laptop } from "@/lib/laptop";

// Interface « sur » l'écran du MacBook : un plan collé à la dalle (centre/orientation lus dans macbook.glb :
// nœud MacBook_Screen, rotation −18° en X ; dalle 0,286 × 0,186 m) qui affiche la liste des projets, cliquable.
// Dessinée sur un canvas 2D → texture : elle passe par le même post-traitement que le reste (bloom, tone mapping, DoF).
const CW = 2048, CH = 1331;
const SHOW_FROM = 0.78; // apparaît avec le dernier chapitre
const ROW_Y0 = 330, ROW_H = 300;
const MONO = `"SF Mono", ui-monospace, Menlo, Consolas, monospace`;

function draw(ctx: CanvasRenderingContext2D, hover: number) {
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, CW, CH);
  ctx.textBaseline = "alphabetic";
  // en-tête
  ctx.fillStyle = "#34d399";
  ctx.beginPath(); ctx.arc(112, 128, 18, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#0a0a0c";
  ctx.font = `800 64px ${MONO}`;
  ctx.fillText("ELIOT LAB", 146, 150);
  ctx.fillStyle = "#737373";
  ctx.font = `500 48px ${MONO}`;
  ctx.textAlign = "right";
  ctx.fillText("P R O J E T S", CW - 96, 150);
  // lignes
  PROJECTS.forEach((p, i) => {
    const y = ROW_Y0 + i * ROW_H;
    const on = hover === i;
    ctx.fillStyle = on ? "#0a0a0c" : "#fff";
    ctx.fillRect(96, y, CW - 192, ROW_H);
    ctx.fillStyle = "#d4d4d4";
    ctx.fillRect(96, y, CW - 192, 3);
    if (i === PROJECTS.length - 1) ctx.fillRect(96, y + ROW_H - 3, CW - 192, 3);
    ctx.textAlign = "left";
    ctx.fillStyle = on ? "#a3a3a3" : "#a3a3a3";
    ctx.font = `500 52px ${MONO}`;
    ctx.fillText(`0${i + 1}`, 130, y + 175);
    ctx.fillStyle = on ? "#fff" : "#0a0a0c";
    ctx.font = `800 138px ${MONO}`;
    ctx.fillText(p.name, 270, y + 190);
    ctx.textAlign = "right";
    ctx.fillStyle = on ? "#d4d4d4" : "#737373";
    ctx.font = `500 40px ${MONO}`;
    ctx.fillText("↗", CW - 130, y + 175);
  });
  ctx.textAlign = "left";
  ctx.fillStyle = "#737373";
  ctx.font = `500 42px ${MONO}`;
  ctx.fillText("DÉVELOPPEUR FRONT-END CRÉATIF — PARIS", 96, CH - 70);
}

const rowAt = (v: number) => {
  const y = (1 - v) * CH; // uv.y = 0 en bas
  const i = Math.floor((y - ROW_Y0) / ROW_H);
  return i >= 0 && i < PROJECTS.length ? i : -1;
};

// curseur macOS (flèche noire bordée de blanc) dessiné une fois sur un petit canvas
function makeCursorTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  g.translate(8, 4); g.scale(2.2, 2.2);
  g.beginPath();
  g.moveTo(0, 0); g.lineTo(0, 22); g.lineTo(5.5, 17); g.lineTo(9, 25); g.lineTo(12.5, 23.5); g.lineTo(9, 15.5); g.lineTo(16, 15.5); g.closePath();
  g.fillStyle = "#000"; g.strokeStyle = "#fff"; g.lineWidth = 1.6; g.lineJoin = "round";
  g.stroke(); g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const COARSE = typeof window !== "undefined" && matchMedia("(pointer: coarse)").matches;
// flèche ≈ 40 px sur une dalle de 1280 px ; au doigt (petit écran) un peu plus grande pour rester visible
const SCREEN_W = 0.286, SCREEN_H = 0.186, CURSOR = COARSE ? 0.017 : 0.011;

export default function ScreenUI() {
  const cursorRef = useRef<THREE.Mesh>(null);
  const cursorTex = useMemo(makeCursorTexture, []);
  const realHover = useRef(false); // vrai pointeur au-dessus de la liste : il a la priorité sur le curseur virtuel
  const mesh = useRef<THREE.Mesh>(null);
  const mat = useRef<THREE.MeshBasicMaterial>(null);
  const hover = useRef(-1);
  const { canvas, ctx, tex } = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = CW; canvas.height = CH;
    const ctx = canvas.getContext("2d")!;
    draw(ctx, -1);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return { canvas, ctx, tex };
  }, []);
  useEffect(() => () => { tex.dispose(); document.body.style.cursor = ""; }, [tex]);
  // la police mono peut arriver après le premier dessin
  useEffect(() => { document.fonts?.ready.then(() => { draw(ctx, hover.current); tex.needsUpdate = true; }); }, [ctx, tex]);

  const setHover = (i: number) => {
    if (i === hover.current) return;
    hover.current = i;
    draw(ctx, i);
    tex.needsUpdate = true;
    document.body.style.cursor = i >= 0 ? "pointer" : "";
  };

  useFrame((_, dt) => {
    if (!mesh.current || !mat.current) return;
    const target = scroll.progress >= SHOW_FROM && !laptop.closed && laptop.c < 0.01 ? 1 : 0; // écran rabattu : liste masquée
    const o = THREE.MathUtils.damp(mat.current.opacity, target, 6, dt);
    mat.current.opacity = o;
    mesh.current.visible = o > 0.01; // masqué = non cliquable
    if (target === 0 && hover.current >= 0) setHover(-1);

    // curseur virtuel piloté par la souris du bureau (Mouse.tsx)
    const c = cursorRef.current;
    if (c) {
      c.visible = deskCursor.active;
      c.position.set((deskCursor.u - 0.5) * SCREEN_W + CURSOR / 2, (deskCursor.v - 0.5) * SCREEN_H - CURSOR / 2, 0.0012);
      // il survole aussi les projets quand la liste est affichée (sans toucher au curseur du navigateur)
      if (deskCursor.active && o > 0.5 && !realHover.current) {
        const i = rowAt(deskCursor.v);
        if (i !== hover.current) { hover.current = i; draw(ctx, i); tex.needsUpdate = true; }
      } else if (!deskCursor.active && !realHover.current && hover.current >= 0) {
        // curseur sorti de l'écran ou souris lâchée : plus de surbrillance
        hover.current = -1; draw(ctx, -1); tex.needsUpdate = true;
      }
    }
  });

  // clic dans le vide de la scène = clic de la souris du bureau sur le projet sous le curseur virtuel
  useEffect(() => {
    const click = () => {
      if (!deskCursor.active || !mat.current || mat.current.opacity < 0.5) return;
      const i = rowAt(deskCursor.v);
      if (i >= 0) window.dispatchEvent(new CustomEvent(OPEN_SITE, { detail: i }));
    };
    window.addEventListener(DESK_CLICK, click);
    return () => window.removeEventListener(DESK_CLICK, click);
  }, []);

  // survol réel : souris uniquement (au doigt, un « survol » resterait bloqué et masquerait la flèche de la souris du bureau)
  const onMove = (e: ThreeEvent<PointerEvent>) => { if (deskCursor.grabbed || e.nativeEvent.pointerType !== "mouse") return; e.stopPropagation(); realHover.current = true; setHover(e.uv ? rowAt(e.uv.y) : -1); };
  const tap = useTap((e) => {
    if (deskCursor.grabbed) return; // la souris du bureau gère le clic (DESK_CLICK)
    const i = e.uv ? rowAt(e.uv.y) : -1;
    if (i < 0) return;
    e.stopPropagation();
    window.dispatchEvent(new CustomEvent(OPEN_SITE, { detail: i })); // site en direct sur l'écran (ScreenSite)
  });

  return (
    <group position={[0, 0.122, -0.24]} rotation={[(-18 * Math.PI) / 180, 0, 0]}>
      <mesh ref={mesh} position={[0, 0, 0.0007]} visible={false} raycast={raycastIfVisible} onPointerMove={onMove} onPointerOut={() => { realHover.current = false; setHover(-1); }} {...tap}>
        <planeGeometry args={[0.286, 0.186]} />
        <meshBasicMaterial ref={mat} map={tex} transparent opacity={0} color={new THREE.Color(1.08, 1.08, 1.08)} depthWrite={false} />
      </mesh>
      {/* curseur de la souris du bureau, au-dessus de la vidéo et de la liste */}
      <mesh ref={cursorRef} visible={false} raycast={() => null} renderOrder={10}>
        <planeGeometry args={[CURSOR, CURSOR]} />
        <meshBasicMaterial map={cursorTex} transparent depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  );
}
