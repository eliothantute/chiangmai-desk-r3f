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
import Hint from "./Hint";
import { HALO_DAY, HALO_NIGHT } from "@/lib/ui";
import { SOUND_CHANGED, isSoundOn, play, playWhoosh, setSound, stopSoundEngine } from "@/lib/sound";

const DioramaScene = dynamic(() => import("./DioramaScene"), { ssr: false });


// icône seule (sans pastille) : zone de clic de 40 px, teinte qui suit le jour / la nuit pour rester lisible
const CONTACT_URL = "https://eliotlab.fr/contact";
const ICON_BTN = "flex h-10 w-10 pointer-coarse:h-11 pointer-coarse:w-11 items-center justify-center opacity-70 transition hover:scale-110 hover:opacity-100";
// icônes au trait, 22 px, épaisseur 1,5 (dessinées ici : pas de dépendance)
const Svg = ({ children }: { children: React.ReactNode }) => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
);
const MoonIcon = () => <Svg><path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11Z" /></Svg>;
const SunIcon = () => (
  <Svg>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" />
  </Svg>
);
const Speaker = () => <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />;
const SoundOnIcon = () => <Svg><Speaker /><path d="M15.5 9.5a3.5 3.5 0 0 1 0 5M18 7a7 7 0 0 1 0 10" /></Svg>;
const SoundOffIcon = () => <Svg><Speaker /><path d="M16 9.5l5 5M21 9.5l-5 5" /></Svg>;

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
    // iOS n'accorde l'audio qu'à la fin d'un toucher (touchend), pas au pointerdown
    const gestureEvt = matchMedia("(pointer: coarse)").matches ? "touchend" : "pointerdown";
    window.addEventListener(gestureEvt, firstGesture, { once: true });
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
      window.removeEventListener(gestureEvt, firstGesture);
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
      {/* pas de transform CSS ici : R3F mesure le canvas avec getBoundingClientRect (transform compris) → un zoom
          d'entrée fige un canvas trop grand (rendu recadré, moins net, clics décalés) */}
      <div className="fixed inset-0">
        <DioramaScene />
      </div>
      <Loader ready={ready} />
      <Hint ready={ready} night={night} hidden={nbOpen || siteIdx >= 0 || grabbed} />

      {/* contact : toujours à portée (masqué quand le coin sert au carnet ou au site ouvert) */}
      <a
        href={CONTACT_URL}
        target="_blank"
        rel="noopener"
        className={`fixed right-5 top-6 z-20 flex h-10 items-center gap-1.5 px-1 font-mono text-xs uppercase tracking-[0.2em] underline-offset-4 transition-[opacity,color] duration-700 hover:underline ${night ? `text-zinc-100 ${HALO_NIGHT}` : `text-zinc-900 ${HALO_DAY}`} ${nbOpen || siteIdx >= 0 ? "pointer-events-none opacity-0" : "opacity-80 hover:opacity-100"}`}
      >
        Me contacter <span aria-hidden="true">↗</span>
      </a>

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

      {/* jour / nuit + son : icônes rondes (libellé au survol via title, et pour les lecteurs d'écran via aria-label) */}
      <div className={`fixed left-4 top-4 z-20 flex gap-1 transition-[opacity,color] duration-700 ${night ? `text-zinc-100 ${HALO_NIGHT}` : `text-zinc-900 ${HALO_DAY}`} ${siteIdx >= 0 ? "pointer-events-none opacity-0" : ""}`}>
        <button
          onClick={() => window.dispatchEvent(new Event(TOGGLE_NIGHT))}
          aria-label={night ? "Passer en mode jour" : "Passer en mode nuit"}
          title={night ? "Mode jour" : "Mode nuit"}
          className={ICON_BTN}
        >
          {night ? <SunIcon /> : <MoonIcon />}
        </button>
        <button
          onClick={() => setSound(!soundOn)}
          aria-pressed={soundOn}
          aria-label={soundOn ? "Couper le son" : "Activer le son"}
          title={soundOn ? "Couper le son" : "Activer le son"}
          className={ICON_BTN}
        >
          {soundOn ? <SoundOnIcon /> : <SoundOffIcon />}
        </button>
      </div>

      <button
        onClick={() => window.dispatchEvent(new Event(CLOSE_NOTEBOOK))}
        className={`fixed right-6 top-6 z-20 rounded-full border border-zinc-900/30 bg-[#eae6df]/70 px-4 py-2 font-mono text-xs uppercase tracking-wider text-zinc-900 backdrop-blur transition hover:bg-zinc-900 hover:text-white ${nbOpen ? "opacity-100" : "pointer-events-none opacity-0"}`}
      >
        Fermer le carnet ✕
      </button>

      {/* souris saisie : rappel discret */}
      <div className={`pointer-events-none fixed bottom-6 left-1/2 z-20 -translate-x-1/2 rounded-full border border-zinc-900/20 bg-[#eae6df]/80 px-4 py-2 font-mono text-xs uppercase tracking-wider text-zinc-900 backdrop-blur transition pointer-coarse:bottom-[max(1.5rem,env(safe-area-inset-bottom))] pointer-coarse:w-max pointer-coarse:max-w-[calc(100vw-32px)] pointer-coarse:text-center pointer-coarse:text-[11px] pointer-coarse:leading-relaxed ${grabbed ? "opacity-100" : "opacity-0"}`}>
        <span className="pointer-coarse:hidden">Souris en main — pointe l’écran pour l’utiliser · clic ailleurs pour la lâcher</span>
        {/* au doigt : la souris se pilote en touchant directement l'écran du MacBook */}
        <span className="hidden pointer-coarse:inline">Glisse sur l’écran · lève pour cliquer<br />touche ailleurs pour lâcher la souris</span>
      </div>

      {/* site en direct : retour à la liste + ouverture dans un vrai onglet */}
      {/* au doigt : en bas, dans la zone du pouce, sans masquer l'en-tête du site */}
      <div className={`fixed right-6 top-6 z-20 flex gap-2 transition pointer-coarse:top-auto pointer-coarse:right-auto pointer-coarse:left-1/2 pointer-coarse:-translate-x-1/2 pointer-coarse:bottom-[max(1.25rem,env(safe-area-inset-bottom))] pointer-coarse:w-max ${siteIdx >= 0 ? "opacity-100" : "pointer-events-none opacity-0"}`}>
        {siteIdx >= 0 && (
          <a
            href={PROJECTS[siteIdx].href}
            target="_blank"
            rel="noopener"
            className="rounded-full border border-zinc-900/30 bg-[#eae6df]/70 px-4 py-2 pointer-coarse:py-3 pointer-coarse:shadow-lg font-mono text-xs uppercase tracking-wider text-zinc-900 backdrop-blur transition hover:bg-zinc-900 hover:text-white"
          >
            Ouvrir {PROJECTS[siteIdx].name} ↗
          </a>
        )}
        <button
          onClick={() => window.dispatchEvent(new Event(CLOSE_SITE))}
          className="rounded-full border border-zinc-900/30 bg-[#eae6df]/70 px-4 py-2 pointer-coarse:py-3 pointer-coarse:shadow-lg font-mono text-xs uppercase tracking-wider text-zinc-900 backdrop-blur transition hover:bg-zinc-900 hover:text-white"
        >
          Retour ✕
        </button>
      </div>
    </div>
  );
}
