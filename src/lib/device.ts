// Mode « lite » (mobiles, surtout iPhone à 3–4 Go de RAM : Safari / Chrome iOS ferment l'onglet au-delà de leur quota
// mémoire) : pas de post-traitement, pas de vidéo sur l'écran, pas d'ombres temps réel, textures plafonnées à 1024 px.
// Forçable pour tester : ?lite=1 / ?lite=0.
function detect() {
  if (typeof window === "undefined") return false;
  const forced = new URLSearchParams(location.search).get("lite");
  if (forced === "1") return true;
  if (forced === "0") return false;
  return matchMedia("(pointer: coarse)").matches || Math.min(screen.width, screen.height) < 600;
}
export const LITE = detect();
export const LITE_MAX_TEX = 1024;
