"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useMemo } from "react";
import * as THREE from "three";
import { NOTEBOOK_FOCUS, NOTEBOOK_POSE, sampleCamera } from "@/lib/cameraKeyframes";
import { SITE_FULL, deskCursor, focus, notebook, scroll, site } from "@/lib/scroll";

// Caméra pilotée par le scroll : interpole entre les keyframes des 4 chapitres, avec amortissement
// (le scroll Lenis est déjà lissé ; l'amortissement ici lisse les à-coups de ScrollTrigger).
const Y = new THREE.Vector3(0, 1, 0);
const nbOff = new THREE.Vector3(), nbPos = new THREE.Vector3(), nbTarget = new THREE.Vector3();
// site en direct : face à l'écran (centre de la dalle + 0,34 m le long de sa normale (0, 0.31, 0.95))
const SITE_TARGET = new THREE.Vector3(0, 0.122, -0.24);
// plongée dans l'écran : la caméra s'arrête à la distance où la dalle (0,286 × 0,186 m) COUVRE exactement la fenêtre,
// puis la page prend le relais en plein écran (événement SITE_FULL)
const SITE_N = new THREE.Vector3(0, 0.309, 0.951);
const SITE_POS = new THREE.Vector3();
// « tourner la tête » : la souris fait pivoter le regard (lacet ± 24°, tangage ± 11°) et décale un peu la tête
const HEAD_YAW = 0.42, HEAD_PITCH = 0.2, HEAD_SHIFT = 0.06;
const COARSE = typeof window !== "undefined" && matchMedia("(pointer: coarse)").matches; // tactile : pas de « tête »
const hDir = new THREE.Vector3(), hRight = new THREE.Vector3(), hLook = new THREE.Vector3();
const SITE_FOV = 34, SITE_FOV_PORTRAIT = 52;
function coverDistance(fovDeg: number, aspect: number) {
  const tv = Math.tan(THREE.MathUtils.degToRad(fovDeg) / 2), th = tv * aspect;
  return Math.min(0.093 / tv, 0.143 / th) * 0.97; // la plus proche des deux = l'écran déborde légèrement des deux côtés
}

export default function CameraRig() {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const s = useMemo(
    () => ({ p: 0, pos: new THREE.Vector3(), target: new THREE.Vector3(), look: new THREE.Vector3(), hx: 0, hy: 0 }),
    []
  );

  useFrame((state, dt) => {
    s.p += (scroll.progress - s.p) * (1 - Math.exp(-dt * 7));
    // fenêtre plus étroite que 16:9 : on garde le champ HORIZONTAL des keyframes (sinon les objets au bord de la table
    // — ventilateur, PQ — sortent du cadre), plafonné pour ne pas déformer en portrait
    const aspect = state.size.width / state.size.height;
    const portrait = aspect < 0.8; // téléphone / tablette en portrait : keyframes dédiées (cameraKeyframes.ts)
    const fov = portrait ? sampleCamera(s.p, s.pos, s.target, true) : widenForAspect(sampleCamera(s.p, s.pos, s.target), aspect);

    // tête qui suit la souris (lissée, comme un vrai mouvement de tête) ; coupée en plan serré sur l'écran, carnet ou
    // site ouverts, souris du bureau en main (le curseur sert alors à viser l'écran) et sur écran tactile
    const headOn = COARSE || deskCursor.grabbed ? 0 : THREE.MathUtils.smoothstep(s.p, 0.2, 0.4) * (1 - notebook.e) * (1 - site.e);
    s.hx = THREE.MathUtils.damp(s.hx, THREE.MathUtils.clamp(state.pointer.x, -1, 1) * headOn, 3, dt);
    s.hy = THREE.MathUtils.damp(s.hy, THREE.MathUtils.clamp(state.pointer.y, -1, 1) * headOn, 3, dt);

    // carnet ouvert : vol vers une vue penchée sur la double page (NOTEBOOK_FOCUS = spirale)
    notebook.e = THREE.MathUtils.damp(notebook.e, notebook.open ? 1 : 0, 3.2, dt);
    if (notebook.e > 0.001) {
      const e = THREE.MathUtils.smootherstep(notebook.e, 0, 1);
      const yaw = NOTEBOOK_POSE.rotationY;
      // penché au-dessus du carnet, comme pour le lire ; en portrait on recule pour que la double page tienne en largeur
      const off = nbOff.set(0, 0.42, 0.24).multiplyScalar(portrait ? 1.75 : 1).applyAxisAngle(Y, yaw);
      s.pos.lerp(nbPos.set(...NOTEBOOK_FOCUS).add(off), e);
      s.target.lerp(nbTarget.set(...NOTEBOOK_FOCUS), e);
      s.look.lerp(s.target, e); // pas de retard de visée pendant le vol
    }

    // site ouvert sur l'écran : la caméra se place face à la dalle pour pouvoir naviguer dans le site
    site.e = THREE.MathUtils.damp(site.e, site.index >= 0 ? 1 : 0, site.index >= 0 ? 2.1 : 2.6, dt); // plongée ≈ 2 s, recul un peu plus vif
    if (site.e > 0.001) {
      const e = THREE.MathUtils.smootherstep(site.e, 0, 1);
      SITE_POS.copy(SITE_TARGET).addScaledVector(SITE_N, coverDistance(portrait ? SITE_FOV_PORTRAIT : SITE_FOV, aspect));
      s.pos.lerp(SITE_POS, e);
      s.target.lerp(SITE_TARGET, e);
      s.look.lerp(s.target, e);
    }

    // dev uniquement : caméra libre pour les captures de contrôle (window.__cam = { pos, target, fov })
    const dbg = process.env.NODE_ENV !== "production" ? (globalThis as { __cam?: { pos: number[]; target: number[]; fov: number } }).__cam : undefined;
    if (dbg) { camera.position.fromArray(dbg.pos); camera.lookAt(new THREE.Vector3().fromArray(dbg.target)); focus.fromArray(dbg.target); camera.fov = dbg.fov; camera.updateProjectionMatrix(); return; }
    s.look.lerp(s.target, 1 - Math.exp(-dt * 12));
    // regard tourné : direction de visée pivotée (lacet autour de Y, tangage autour de l'axe droit) + léger décalage
    hDir.subVectors(s.look, s.pos);
    hRight.crossVectors(hDir, Y).normalize();
    camera.position.copy(s.pos).addScaledVector(hRight, s.hx * HEAD_SHIFT).addScaledVector(Y, s.hy * HEAD_SHIFT * 0.5);
    hDir.applyAxisAngle(Y, -s.hx * HEAD_YAW).applyAxisAngle(hRight, s.hy * HEAD_PITCH);
    hLook.copy(camera.position).add(hDir);
    camera.lookAt(hLook);
    focus.copy(hLook);
    let f = THREE.MathUtils.lerp(fov, portrait ? 52 : 36, THREE.MathUtils.smootherstep(notebook.e, 0, 1));
    f = THREE.MathUtils.lerp(f, portrait ? SITE_FOV_PORTRAIT : SITE_FOV, THREE.MathUtils.smootherstep(site.e, 0, 1));
    // arrivée dans l'écran → plein écran
    if (site.index >= 0 && !site.full && site.e > 0.985) { site.full = true; window.dispatchEvent(new Event(SITE_FULL)); }
    if (Math.abs(camera.fov - f) > 1e-3) {
      camera.fov = f;
      camera.updateProjectionMatrix();
    }
  });
  return null;
}

const REF_ASPECT = 16 / 9;
function widenForAspect(vfov: number, aspect: number) {
  if (aspect >= REF_ASPECT) return vfov;
  const t = Math.tan(THREE.MathUtils.degToRad(vfov) / 2) * (REF_ASPECT / aspect);
  return Math.min(THREE.MathUtils.radToDeg(2 * Math.atan(t)), 72);
}
