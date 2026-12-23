"use client";

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { GRAB_CHANGED, SITE_FULL, deskCursor, notebook, scroll, site } from "@/lib/scroll";
import { CLOSE_NOTEBOOK, OPEN_NOTEBOOK } from "@/lib/notebook";
import { CLOSE_SITE, OPEN_SITE, PROJECTS } from "@/lib/projects";
import { NIGHT_CHANGED, TOGGLE_NIGHT, ambience } from "@/lib/ambience";
import { SCENE_READY, loadState } from "@/lib/loading";
import Loader from "./Loader";
import { SOUND_CHANGED, isSoundOn, play, playWhoosh, setSound, stopSoundEngine } from "@/lib/sound";

const DioramaScene = dynamic(() => import("./DioramaScene"), { ssr: false });


export default function Diorama() {
  const container = useRef<HTMLDivElement>(null);
  const [nbOpen, setNbOpen] = useState(false);
  const [siteIdx, setSiteIdx] = useState(-1);
  const [grabbed, setGrabbed] = useState(false);
  const [night, setNight] = useState(false);
  const [soundOn, setSoundOn] = useState(false);
  const [full, setFull] = useState(false); // page du projet en plein écran (fin de la plongée dans l'écran)
  const [ready, setReady] = useState(false); // scène chargée + shaders compilés : l'écran de chargement s'efface

  useEffect(() => {
    if (loadState.ready) { setReady(true); return; }
    const on = () => setReady(true);
    window.addEventListener(SCENE_READY, on);
    const safety = window.setTimeout(on, 30000); // filet : ne jamais rester bloqué derrière l'écran de chargement
    return () => { window.removeEventListener(SCENE_READY, on); clearTimeout(safety); };
  }, []);

  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const lenis = new Lenis({ lerp: 0.09, smoothWheel: true });
    lenis.on("scroll", ScrollTrigger.update);
    const tick = (time: number) => lenis.raf(time * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);

    // carnet : ouvert = scroll figé, caméra sur la page (CameraRig) ; Échap / clic sur la page / bouton pour refermer
    const open = () => { notebook.open = true; setNbOpen(true); lenis.stop(); play("page"); };
    const close = () => { if (notebook.open) play("page"); notebook.open = false; setNbOpen(false); lenis.start(); document.body.style.cursor = ""; };
    // site en direct sur l'écran : même principe (scroll figé, caméra face à l'écran)
    const openSite = (e: Event) => { setSiteIdx((e as CustomEvent<number>).detail); lenis.stop(); playWhoosh(); };
    const closeSite = () => { if (site.index >= 0 || site.full) playWhoosh(true); setSiteIdx(-1); setFull(false); site.full = false; lenis.start(); };
    const siteFull = () => setFull(true);
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (notebook.open) close();
      else window.dispatchEvent(new Event(CLOSE_SITE));
    };
    window.addEventListener(OPEN_NOTEBOOK, open);
    window.addEventListener(CLOSE_NOTEBOOK, close);
    const grab = () => setGrabbed(deskCursor.grabbed);
    window.addEventListener(GRAB_CHANGED, grab);
    const nightChanged = () => setNight(ambience.target > 0.5);
    window.addEventListener(NIGHT_CHANGED, nightChanged);
    window.addEventListener(OPEN_SITE, openSite);
    window.addEventListener(CLOSE_SITE, closeSite);
    window.addEventListener(SITE_FULL, siteFull);
    // son : préférence mémorisée → réactivé au premier geste (les navigateurs exigent une interaction)
    const soundChanged = () => setSoundOn(isSoundOn());
    window.addEventListener(SOUND_CHANGED, soundChanged);
    let wantSound = false;
    try { wantSound = localStorage.getItem("diorama-sound") === "1"; } catch {}
    const firstGesture = () => { if (wantSound) setSound(true); };
    window.addEventListener("pointerdown", firstGesture, { once: true });
    window.addEventListener("keydown", key);

    const st = ScrollTrigger.create({
      trigger: container.current,
      start: "top top",
      end: "bottom bottom",
      onUpdate: (self) => {
        scroll.progress = self.progress;
      },
    });
    return () => {
      window.removeEventListener(OPEN_NOTEBOOK, open);
      window.removeEventListener(CLOSE_NOTEBOOK, close);
      window.removeEventListener(GRAB_CHANGED, grab);
      window.removeEventListener(NIGHT_CHANGED, nightChanged);
      window.removeEventListener(OPEN_SITE, openSite);
      window.removeEventListener(CLOSE_SITE, closeSite);
      window.removeEventListener(SITE_FULL, siteFull);
      window.removeEventListener(SOUND_CHANGED, soundChanged);
      window.removeEventListener("pointerdown", firstGesture);
      stopSoundEngine();
      window.removeEventListener("keydown", key);
      notebook.open = false;
      st.kill();
      gsap.ticker.remove(tick);
      lenis.destroy();
      scroll.progress = 0;
    };
  }, []);

  return (
    <div ref={container} className="relative" style={{ height: "700vh" }}>
      {/* léger recul de la scène au lever du rideau */}
      <div className={`fixed inset-0 transition-transform duration-[1800ms] ease-out motion-reduce:transition-none ${ready ? "scale-100" : "scale-[1.04]"}`}>
        <DioramaScene />
      </div>
      <Loader ready={ready} />

      {/* page du projet en plein écran : préchargée (invisible) pendant la plongée, fondu à l'arrivée de la caméra */}
      {siteIdx >= 0 && (
        <iframe
          key={siteIdx}
          src={PROJECTS[siteIdx].href}
          title={PROJECTS[siteIdx].name}
          data-lenis-prevent=""
          referrerPolicy="strict-origin-when-cross-origin"
          className={`fixed inset-0 z-10 h-full w-full border-0 bg-white transition-opacity duration-500 ${full ? "opacity-100" : "pointer-events-none opacity-0"}`}
        />
      )}

      {/* jour / nuit */}
      <button
        onClick={() => window.dispatchEvent(new Event(TOGGLE_NIGHT))}
        aria-label={night ? "Passer en mode jour" : "Passer en mode nuit"}
        className={`fixed left-6 top-6 z-20 ${siteIdx >= 0 ? "pointer-events-none opacity-0" : ""} rounded-full border border-zinc-900/30 bg-[#eae6df]/70 px-4 py-2 font-mono text-xs uppercase tracking-wider text-zinc-900 backdrop-blur transition hover:bg-zinc-900 hover:text-white`}
      >
        {night ? "☀ Jour" : "☾ Nuit"}
      </button>

      {/* son (coupé par défaut) */}
      <button
        onClick={() => setSound(!soundOn)}
        aria-pressed={soundOn}
        aria-label={soundOn ? "Couper le son" : "Activer le son"}
        className={`fixed left-[7.5rem] top-6 z-20 rounded-full border border-zinc-900/30 bg-[#eae6df]/70 px-4 py-2 font-mono text-xs uppercase tracking-wider text-zinc-900 backdrop-blur transition hover:bg-zinc-900 hover:text-white ${siteIdx >= 0 ? "pointer-events-none opacity-0" : ""}`}
      >
        {soundOn ? "♪ Son on" : "♪ Son off"}
      </button>

      <button
        onClick={() => window.dispatchEvent(new Event(CLOSE_NOTEBOOK))}
        className={`fixed right-6 top-6 z-20 rounded-full border border-zinc-900/30 bg-[#eae6df]/70 px-4 py-2 font-mono text-xs uppercase tracking-wider text-zinc-900 backdrop-blur transition hover:bg-zinc-900 hover:text-white ${nbOpen ? "opacity-100" : "pointer-events-none opacity-0"}`}
      >
        Fermer le carnet ✕
      </button>

      {/* souris saisie : rappel discret */}
      <div className={`pointer-events-none fixed bottom-6 left-1/2 z-20 -translate-x-1/2 rounded-full border border-zinc-900/20 bg-[#eae6df]/80 px-4 py-2 font-mono text-xs uppercase tracking-wider text-zinc-900 backdrop-blur transition ${grabbed ? "opacity-100" : "opacity-0"}`}>
        Souris en main — pointe l’écran pour l’utiliser · clic ailleurs pour la lâcher
      </div>

      {/* site en direct : retour à la liste + ouverture dans un vrai onglet */}
      <div className={`fixed right-6 top-6 z-20 flex gap-2 transition ${siteIdx >= 0 ? "opacity-100" : "pointer-events-none opacity-0"}`}>
        {siteIdx >= 0 && (
          <a
            href={PROJECTS[siteIdx].href}
            target="_blank"
            rel="noopener"
            className="rounded-full border border-zinc-900/30 bg-[#eae6df]/70 px-4 py-2 font-mono text-xs uppercase tracking-wider text-zinc-900 backdrop-blur transition hover:bg-zinc-900 hover:text-white"
          >
            Ouvrir {PROJECTS[siteIdx].name} ↗
          </a>
        )}
        <button
          onClick={() => window.dispatchEvent(new Event(CLOSE_SITE))}
          className="rounded-full border border-zinc-900/30 bg-[#eae6df]/70 px-4 py-2 font-mono text-xs uppercase tracking-wider text-zinc-900 backdrop-blur transition hover:bg-zinc-900 hover:text-white"
        >
          Retour ✕
        </button>
      </div>
    </div>
  );
}
