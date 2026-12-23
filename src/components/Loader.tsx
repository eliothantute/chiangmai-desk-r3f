"use client";

import { useEffect, useState } from "react";
import { LOAD_PROGRESS } from "@/lib/loading";

// Écran de chargement : rendu dans le HTML statique (visible dès la première image, avant tout JS), même fond que la
// scène pour un fondu sans raccord. La barre suit les vrais téléchargements ; elle ne touche 100 % qu'au SCENE_READY
// (shaders compilés), puis l'écran s'efface.
export default function Loader({ ready }: { ready: boolean }) {
  const [p, setP] = useState(0);
  const [gone, setGone] = useState(false);
  useEffect(() => {
    // 1re moitié : modèles téléchargés dès le HTML (window.__glb, layout.tsx) ; 2de : décodage / textures (LOAD_PROGRESS)
    let files = 0, assets = 0;
    const glb = Object.values((window as { __glb?: Record<string, Promise<unknown>> }).__glb ?? {});
    const push = () => setP((v) => Math.max(v, (glb.length ? (files / glb.length) * 0.5 : 0.5) + assets * 0.5));
    glb.forEach((pr) => pr.then(() => { files++; push(); }));
    const on = (e: Event) => { assets = Math.max(assets, (e as CustomEvent<number>).detail); push(); };
    window.addEventListener(LOAD_PROGRESS, on);
    return () => window.removeEventListener(LOAD_PROGRESS, on);
  }, []);
  useEffect(() => {
    if (!ready) return;
    const t = window.setTimeout(() => setGone(true), 1400); // retiré du DOM après le fondu
    return () => clearTimeout(t);
  }, [ready]);
  if (gone) return null;
  const shown = ready ? 1 : 0.06 + p * 0.86; // le reste = compilation des shaders
  return (
    <div
      aria-hidden={ready}
      role="status"
      className={`fixed inset-0 z-30 flex flex-col items-center justify-center bg-[#eae6df] font-mono text-zinc-900 transition-opacity delay-200 duration-1000 ease-out motion-reduce:transition-none ${ready ? "pointer-events-none opacity-0" : "opacity-100"}`}
    >
      <div className="flex items-center gap-2.5 text-sm font-extrabold tracking-[0.2em]">
        <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
        ELIOT LAB
      </div>
      <div className="mt-2 text-[10px] uppercase tracking-[0.35em] text-zinc-500">Chiang Mai Setup</div>
      <div className="mt-8 h-px w-44 overflow-hidden bg-zinc-900/10">
        <div className="h-full origin-left bg-zinc-900 transition-transform duration-500 ease-out" style={{ transform: `scaleX(${shown})` }} />
      </div>
      <div className="mt-3 text-[10px] tabular-nums tracking-[0.25em] text-zinc-500">{String(Math.round(shown * 100)).padStart(3, "0")} %</div>
    </div>
  );
}
