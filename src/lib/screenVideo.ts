import * as THREE from "three";
import { LITE } from "./device";
import { SCENE_READY, loadState } from "./loading";

// Écran du MacBook : vraie capture animée de l'accueil eliotlab.fr (public/videos/eliotlab_home.mp4, boucle de 8,6 s
// enregistrée par scripts/record-screen.mjs). La texture fixe embarquée dans le .glb reste affichée tant que la vidéo charge.
const SRC = "/videos/eliotlab_home.mp4";
let video: HTMLVideoElement | null = null;
let texture: THREE.VideoTexture | null = null;

function getVideoTexture() {
  if (texture) return texture;
  video = document.createElement("video");
  Object.assign(video, { src: SRC, muted: true, loop: true, playsInline: true, autoplay: true, preload: "auto", crossOrigin: "anonymous" });
  video.setAttribute("playsinline", "");
  const play = () => video?.play().catch(() => {});
  play();
  // certains navigateurs (mode économie d'énergie) bloquent l'autoplay : on relance au premier geste
  window.addEventListener("pointerdown", play, { once: true });
  window.addEventListener("wheel", play, { once: true, passive: true });
  texture = new THREE.VideoTexture(video);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.flipY = false; // UV glTF
  texture.anisotropy = 8;
  return texture;
}

export function attachScreenVideo(scene: THREE.Object3D) {
  if (LITE) return; // mobile : capture fixe embarquée dans le .glb (les textures vidéo WebGL font sauter la mémoire sur iOS)
  // la vidéo (≈ 0,7 Mo) ne part qu'une fois la scène affichée : elle ne retarde pas le premier rendu
  if (!loadState.ready) { window.addEventListener(SCENE_READY, () => attachScreenVideo(scene), { once: true }); return; }
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const m = mesh.material as THREE.MeshStandardMaterial;
    if (m?.name !== "M_MB_Screen") return;
    const tex = getVideoTexture();
    const swap = () => {
      m.map = tex;
      m.emissiveMap = tex;
      m.emissive.set(0xffffff);
      m.needsUpdate = true;
    };
    // on ne bascule qu'une fois la première image décodée (pas d'écran noir pendant le chargement)
    if (video && video.readyState >= 2) swap();
    else video?.addEventListener("loadeddata", swap, { once: true });
  });
}
