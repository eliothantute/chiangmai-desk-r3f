import type { ThreeEvent } from "@react-three/fiber";
import { useRef } from "react";
import * as THREE from "three";

// « Clic » fiable sur un objet 3D : pointerdown + pointerup au même endroit.
// (l'événement onClick de R3F n'est pas déclenché ici : il perd la liste des objets touchés au pointerdown.)
export function useTap(onTap: (e: ThreeEvent<PointerEvent>) => void) {
  const down = useRef<[number, number] | null>(null);
  return {
    onPointerDown: (e: ThreeEvent<PointerEvent>) => { down.current = [e.nativeEvent.clientX, e.nativeEvent.clientY]; },
    onPointerUp: (e: ThreeEvent<PointerEvent>) => {
      const d = down.current;
      down.current = null;
      if (d && Math.hypot(e.nativeEvent.clientX - d[0], e.nativeEvent.clientY - d[1]) < 8) onTap(e);
    },
  };
}

// Raycast ignoré quand le mesh est masqué : three.js teste les objets invisibles, qui « volent » alors les clics.
export function raycastIfVisible(this: THREE.Mesh, rc: THREE.Raycaster, hits: THREE.Intersection[]) {
  if (this.visible) THREE.Mesh.prototype.raycast.call(this, rc, hits);
}
