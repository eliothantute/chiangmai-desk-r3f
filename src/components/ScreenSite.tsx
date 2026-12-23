"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import { CSS3DObject, CSS3DRenderer } from "three/examples/jsm/renderers/CSS3DRenderer.js";
import * as THREE from "three";
import { CLOSE_SITE, OPEN_SITE, PROJECTS } from "@/lib/projects";
import { SITE_FULL, site } from "@/lib/scroll";

// Site en direct sur l'écran du MacBook : une <iframe> placée exactement sur la dalle par un CSS3DRenderer
// (calque DOM synchronisé avec la caméra three.js, au-dessus du canvas). Dalle : centre (0, 0.122, −0.24),
// inclinée de −18° en X, 0,286 × 0,186 m → iframe 1280 × 832 px (largeur « desktop », le site garde sa mise en page).
const PX_W = 1280, PX_H = 832;
const SCREEN_W = 0.286;

export default function ScreenSite() {
  const { camera, size, gl } = useThree();
  const { renderer, scene, frame, iframe } = useMemo(() => {
    const renderer = new CSS3DRenderer();
    Object.assign(renderer.domElement.style, { position: "absolute", inset: "0", pointerEvents: "none", zIndex: "1" });
    const frame = document.createElement("div");
    Object.assign(frame.style, {
      width: `${PX_W}px`, height: `${PX_H}px`, background: "#fff", opacity: "0", transition: "opacity .5s ease",
      pointerEvents: "none", overflow: "hidden", borderRadius: "10px",
    });
    frame.setAttribute("data-lenis-prevent", ""); // la molette défile dans le site, pas dans la page
    const iframe = document.createElement("iframe");
    Object.assign(iframe.style, { width: "100%", height: "100%", border: "0", display: "block" });
    iframe.setAttribute("loading", "lazy");
    iframe.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
    frame.appendChild(iframe);
    const obj = new CSS3DObject(frame);
    obj.position.set(0, 0.122, -0.24 + 0.0008);
    obj.rotation.x = (-18 * Math.PI) / 180;
    obj.position.add(new THREE.Vector3(0, Math.sin((18 * Math.PI) / 180), Math.cos((18 * Math.PI) / 180)).multiplyScalar(0.0012));
    obj.scale.setScalar(SCREEN_W / PX_W);
    const scene = new THREE.Scene();
    scene.add(obj);
    return { renderer, scene, frame, iframe };
  }, []);

  useEffect(() => {
    const parent = gl.domElement.parentElement;
    parent?.appendChild(renderer.domElement);
    const open = (e: Event) => {
      const i = (e as CustomEvent<number>).detail;
      if (!PROJECTS[i]) return;
      site.index = i;
      if (iframe.src !== PROJECTS[i].href) iframe.src = PROJECTS[i].href;
      frame.style.opacity = "1";
      frame.style.pointerEvents = "auto";
    };
    // plein écran : la page DOM (Diorama.tsx) prend le relais ; l'écran garde le site pour la sortie
    const full = () => { frame.style.pointerEvents = "none"; };
    // retour : la caméra ressort de l'écran en montrant encore le site, qui s'efface en fin de recul (useFrame)
    const close = () => {
      site.index = -1;
      frame.style.pointerEvents = "none";
    };
    window.addEventListener(OPEN_SITE, open);
    window.addEventListener(CLOSE_SITE, close);
    window.addEventListener(SITE_FULL, full);
    return () => {
      window.removeEventListener(SITE_FULL, full);
      window.removeEventListener(OPEN_SITE, open);
      window.removeEventListener(CLOSE_SITE, close);
      renderer.domElement.remove();
      site.index = -1;
    };
  }, [gl, renderer, frame, iframe]);

  useEffect(() => renderer.setSize(size.width, size.height), [renderer, size]);
  useFrame(() => {
    // fin du recul : on masque puis on décharge le site
    if (site.index < 0 && frame.style.opacity === "1" && site.e < 0.35) {
      frame.style.opacity = "0";
      setTimeout(() => { if (site.index < 0) iframe.src = "about:blank"; }, 600);
    }
    if (frame.style.opacity === "0" && site.e < 0.001) return; // rien à afficher
    renderer.render(scene, camera);
  });
  return null;
}
