import * as THREE from "three";

// Repère : y vers le haut, dessus du verre à y = 0, caméra côté +z. Unités : mètres.
// L'écran du MacBook est centré vers (0, 0.114, -0.237) et regarde vers (0, 0.31, 0.95).
export type Keyframe = { t: number; pos: THREE.Vector3; target: THREE.Vector3; fov: number };
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

const SCREEN_CENTER = v(0, 0.114, -0.237);
const SCREEN: Keyframe = { t: 0, pos: v(0, 0.2, 0.09), target: SCREEN_CENTER, fov: 34 };

export const KEYFRAMES: Keyframe[] = [
  SCREEN,                                                                                    // 0–25 %  l'illusion : plan serré sur l'écran
  { ...SCREEN, t: 0.25 },
  { t: 0.55, pos: v(0.06, 0.42, 0.66), target: v(0.02, 0.03, -0.03), fov: 38 },               // 25–55 % la révélation
  { t: 0.66, pos: v(-0.22, 0.4, 0.62), target: v(-0.2, 0.02, 0.0), fov: 36 },                 // 55–80 % détails : carnet (gauche)…
  { t: 0.8, pos: v(0.16, 0.42, 0.7), target: v(0.2, 0.05, -0.06), fov: 37 },                   // …puis rouleau de PQ et bouteille (droite)
  { t: 0.95, pos: v(0.3, 0.55, 0.5), target: v(0.015, -0.032, -0.207), fov: 48 },            // 80–100 % vue d'ensemble = point de vue de la photo (un peu reculé pour l'écran large)
  { t: 1, pos: v(0.3, 0.55, 0.5), target: v(0.015, -0.032, -0.207), fov: 48 },
];

// Portrait (téléphone) : la table (1,24 m) ne tient pas en largeur sans rendre les objets minuscules → parcours vertical
// dédié, plans plus plongeants et champ plus large (vfov 55–62 ≈ hfov 28–32° sur un écran 9:19,5).
const S_NORMAL = v(0, 0.309, 0.951);
const P_INTRO_TARGET = v(0, 0.075, -0.2);
export const KEYFRAMES_PORTRAIT: Keyframe[] = [
  // écran pleine largeur, visée un peu sous l'écran : il remonte vers le haut du cadre (plus de vide en haut, le bol respire)
  { t: 0, pos: SCREEN_CENTER.clone().addScaledVector(S_NORMAL, 0.56), target: P_INTRO_TARGET, fov: 58 },
  { t: 0.25, pos: SCREEN_CENTER.clone().addScaledVector(S_NORMAL, 0.56), target: P_INTRO_TARGET, fov: 58 },
  { t: 0.55, pos: v(0.09, 0.74, 0.44), target: v(0.09, 0.0, -0.05), fov: 58 },                          // groupe central vu de haut (cadré serré : il remplit l'écran)
  { t: 0.66, pos: v(-0.3, 0.62, 0.3), target: v(-0.3, 0.0, -0.18), fov: 56 },                            // carnet + figurine
  { t: 0.8, pos: v(0.37, 0.72, 0.27), target: v(0.36, 0.04, -0.24), fov: 56 },                            // bouteille, ventilateur, PQ
  // fin = chapitre « projets » : MacBook au centre, assez près pour que la liste de l'écran se lise et se touche du doigt
  // (la table entière rendait les lignes minuscules) ; bol, chips et bouteille restent dans le cadre
  { t: 0.95, pos: v(0.07, 0.64, 0.45), target: v(0.06, 0.05, -0.12), fov: 58 },
  { t: 1, pos: v(0.07, 0.64, 0.45), target: v(0.06, 0.05, -0.12), fov: 58 },
];

const ease = (u: number) => u * u * (3 - 2 * u);

export function sampleCamera(p: number, outPos: THREE.Vector3, outTarget: THREE.Vector3, portrait = false): number {
  const k = portrait ? KEYFRAMES_PORTRAIT : KEYFRAMES;
  let i = 0;
  while (i < k.length - 2 && p > k[i + 1].t) i++;
  const a = k[i], b = k[i + 1];
  const u = ease(THREE.MathUtils.clamp((p - a.t) / (b.t - a.t), 0, 1));
  outPos.lerpVectors(a.pos, b.pos, u);
  outTarget.lerpVectors(a.target, b.target, u);
  return THREE.MathUtils.lerp(a.fov, b.fov, u);
}

// Disposition calée sur public/models/eliotlab_reference.png : la pose de la caméra de la photo a été résolue à partir
// des 4 coins de l'écran du MacBook (PnP, erreur ≈ 3 px), puis chaque objet a été rétro-projeté sur la table.
// Le MacBook reste à l'origine ; la table, le mur et les objets sont placés autour de lui.
type Pose = { position: [number, number, number]; rotationY: number; scale?: number };
export const PHOTO_CAMERA = { pos: [0.238, 0.457, 0.387] as const, target: [0.015, -0.032, -0.207] as const, vfov: 58.8 };
export const TABLE_POSE = { position: [-0.016, 0, -0.184] as [number, number, number], rotationY: -0.253, depthScale: 0.9 };
export const WALL_POSE = { position: [0.078, 0.55, -0.55] as [number, number, number], rotationY: -0.253 };
export const PLACEMENT: Record<"bowl" | "bag" | "mouse" | "figurine" | "card" | "flyer", Pose> = {
  bowl: { position: [0.045, 0, 0.05], rotationY: 0.4 }, // centre du bol ≈ (0, 0.07) ; baguettes vers le sac
  bag: { position: [0.257, 0, -0.07], rotationY: 0.075, scale: 1.12 },
  mouse: { position: [0.2, 0, 0.13], rotationY: 1.5, scale: 1.15 }, // boutons vers l'arrière-droite
  figurine: { position: [-0.205, 0, -0.145], rotationY: 0.5 },
  card: { position: [-0.2, 0.0012, -0.33], rotationY: 0.13 },
  flyer: { position: [-0.411, 0.0015, -0.499], rotationY: 0.75 },
};
// carnet : centre de la page et orientation (recalé par rapport à la photo : ouvert, la double page doit tenir sur la table sans toucher le MacBook) (le .glb a son propre placement : centre (-0.37, 0, 0.03), lacet 0.174)
export const NOTEBOOK_POSE = { position: [-0.35, 0, -0.17] as [number, number, number], rotationY: 0.3 };
// point visé caméra quand le carnet est ouvert : la spirale (centre de la double page), à 0,095 m à gauche du centre
export const NOTEBOOK_FOCUS: [number, number, number] = [
  NOTEBOOK_POSE.position[0] - 0.095 * Math.cos(NOTEBOOK_POSE.rotationY),
  0.01,
  NOTEBOOK_POSE.position[2] + 0.095 * Math.sin(NOTEBOOK_POSE.rotationY),
];
// bouteille : centre dans le .glb, cible sur la photo (juste à droite de l'arrière du MacBook), étiquette face caméra
export const POCARI_CENTER: [number, number, number] = [0.235, 0, -0.17];
export const POCARI_TARGET: [number, number, number] = [0.2, 0, -0.27];
export const POCARI_ROT_Y = 0.25;
