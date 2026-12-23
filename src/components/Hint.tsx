"use client";

import { useEffect, useRef, useState } from "react";
import { scroll } from "@/lib/scroll";
import { HALO_DAY, HALO_NIGHT } from "@/lib/ui";

// Indice discret en bas de l'écran, en deux temps (une seule fois par visite) :
// 1. au lever du rideau : « scroll pour explorer » — s'efface dès qu'on défile ;
// 2. à l'arrivée sur la vue d'ensemble : « clique les objets » — 7 s, ou jusqu'au premier clic.
type Phase = "wait" | "scroll" | "between" | "objects" | "done";
const OVERVIEW = 0.35; // progression du scroll où toute la table est visible (objets cliquables)

export default function Hint({ ready, night, hidden }: { ready: boolean; night: boolean; hidden: boolean }) {
  const [phase, setPhase] = useState<Phase>("wait");
  const ref = useRef<Phase>("wait");
  const [touch, setTouch] = useState(false);
  const go = (p: Phase) => { ref.current = p; setPhase(p); };

  useEffect(() => setTouch(matchMedia("(pointer: coarse)").matches), []);

  useEffect(() => {
    if (!ready) return;
    const start = window.setTimeout(() => { if (ref.current === "wait") go("scroll"); }, 900); // après le fondu d'entrée
    let raf = 0, stop = 0;
    const tick = () => {
      const p = scroll.progress, ph = ref.current;
      if (ph === "scroll" && p > 0.02) go("between");
      if ((ph === "scroll" || ph === "between") && p >= OVERVIEW) {
        go("objects");
        stop = window.setTimeout(() => go("done"), 7000);
      }
      if (ref.current !== "done") raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    // un clic pendant l'indice « objets » : l'utilisateur a compris
    const click = () => { if (ref.current === "objects") window.setTimeout(() => go("done"), 400); };
    window.addEventListener("pointerdown", click);
    return () => { clearTimeout(start); clearTimeout(stop); cancelAnimationFrame(raf); window.removeEventListener("pointerdown", click); };
  }, [ready]);

  const text =
    phase === "objects" || phase === "done" // garde le texte pendant le fondu de sortie
      ? touch ? "Touche les objets — lampe, ventilateur, chips…" : "Clique les objets — lampe, ventilateur, chips, écran…"
      : touch ? "Fais défiler pour explorer" : "Scroll pour explorer";
  const visible = !hidden && (phase === "scroll" || phase === "objects");
  return (
    <div
      aria-live="polite"
      className={`pointer-events-none fixed bottom-7 left-1/2 z-20 flex w-max max-w-[calc(100vw-32px)] -translate-x-1/2 flex-col items-center gap-3 text-center font-mono text-[11px] font-medium uppercase tracking-[0.22em] transition-[opacity,color] duration-700 motion-reduce:transition-none ${night ? `text-zinc-200 ${HALO_NIGHT}` : `text-zinc-800 ${HALO_DAY}`} ${visible ? "opacity-100" : "opacity-0"}`}
    >
      <span>{text}</span>
      {/* petit trait qui « coule » vers le bas : invite au défilement */}
      {phase === "scroll" && (
        <span className={`relative h-7 w-px overflow-hidden ${night ? "bg-zinc-200/25" : "bg-zinc-900/15"}`}>
          <span className={`absolute inset-x-0 top-0 h-3 animate-[hint-drop_1.8s_ease-in-out_infinite] motion-reduce:animate-none ${night ? "bg-zinc-200" : "bg-zinc-800"}`} />
        </span>
      )}
    </div>
  );
}
