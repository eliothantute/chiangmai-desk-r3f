import * as THREE from "three";

// État partagé caméra ↔ effets, mis à jour hors React (évite 60 re-renders/s).
export const scroll = { progress: 0 };
// Point de mise au point de la profondeur de champ (la cible du regard, lissée par le CameraRig).
export const focus = new THREE.Vector3();

// Carnet : `open` = demandé par l'utilisateur ; `e` = progression lissée (0 fermé → 1 ouvert) lue par CameraRig et NotebookWriting.
export const notebook = { open: false, e: 0 };

// Site en direct sur l'écran : `index` du projet affiché (-1 = aucun) ; `e` = progression lissée du rapprochement caméra.
export const site = { index: -1, e: 0, full: false };
// la caméra a fini de plonger dans l'écran : la page passe en plein écran (iframe DOM, Diorama.tsx)
export const SITE_FULL = "site-full";

// Souris du bureau pilotée par la vraie souris : position du curseur virtuel sur l'écran du MacBook (u, v ∈ [0, 1],
// v vers le haut) et état actif (visible). Écrit par Mouse.tsx, lu par ScreenUI (curseur dessiné + survol des projets).
export const deskCursor = { u: 0.5, v: 0.5, active: false, grabbed: false };
// `grabbed` : la souris a été « saisie » par un clic ; elle suit alors la main (active = grabbed et scène disponible)
export const GRAB_CHANGED = "grab-changed";
// clic « dans le vide » de la scène (aucun objet 3D cliquable touché) : transmis au curseur virtuel de l'écran
export const DESK_CLICK = "desk-click";
