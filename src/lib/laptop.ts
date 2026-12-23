import * as THREE from "three";

// Écran du MacBook (rabattable) : `closed` = consigne, `c` = 0 ouvert … 1 fermé (animé par <LaptopLid />).
// Le pivot du .glb (MacBook_LidPivot, sur la charnière) est enregistré au chargement du modèle.
export const laptop = { closed: false, c: 0, pivot: null as THREE.Object3D | null };
export const LID_OPEN = -0.314, LID_CLOSED = 1.553; // rotation X du pivot (rad)

if (typeof window !== "undefined" && process.env.NODE_ENV !== "production") (window as unknown as { __laptop: unknown }).__laptop = laptop;
