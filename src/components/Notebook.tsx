"use client";

import { useTexture } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { NOTEBOOK_POSE } from "@/lib/cameraKeyframes";
import { CLOSE_NOTEBOOK, OPEN_NOTEBOOK } from "@/lib/notebook";
import { deskCursor, notebook } from "@/lib/scroll";
import { useTap } from "@/lib/useTap";

// Carnet Campus (Kokuyo B5) à spirale : fermé par défaut, la couverture pivote de 180° autour de la spirale (bord gauche)
// et dévoile la double page de notes (vraie photo : public/textures/notebook_spread.jpg).
// Repère local : x = largeur (spirale en −x), z = hauteur de la page (haut en −z), y = vers le haut.
// Dimensions réelles d'un B5 au ratio de la texture de couverture (3:4) : 0,19 × 0,253 m.
const W = 0.19, D = 0.253, T = 0.008, COVER_T = 0.0012;
const PAPER = { metalness: 0, roughness: 0.85, envMapIntensity: 0.4 } as const;

// face arrière de la couverture : une fois ouverte (rotation π autour de z), elle doit se lire à l'endroit
// → base (u, v, n) = (−x, −z, −y) avant ouverture
const BACK_FACE_Q = new THREE.Quaternion().setFromRotationMatrix(
  new THREE.Matrix4().makeBasis(new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, -1, 0)),
);

function Spiral() {
  const ref = useRef<THREE.InstancedMesh>(null);
  const COUNT = 24;
  useEffect(() => {
    const m = new THREE.Matrix4();
    for (let i = 0; i < COUNT; i++) {
      m.makeTranslation(-W / 2, T / 2 + COVER_T / 2, -D / 2 + 0.012 + (i * (D - 0.024)) / (COUNT - 1));
      ref.current?.setMatrixAt(i, m);
    }
    if (ref.current) ref.current.instanceMatrix.needsUpdate = true;
  }, []);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, COUNT]} castShadow>
      <torusGeometry args={[0.0065, 0.0008, 6, 20]} />
      <meshStandardMaterial color="#1b1c1f" metalness={0.8} roughness={0.35} />
    </instancedMesh>
  );
}

export default function Notebook() {
  const [cover, spread] = useTexture(["/textures/notebook_cover.jpg", "/textures/notebook_spread.jpg"]);
  // deux moitiés de la double page : gauche (dos de la couverture) et droite (dessus du bloc)
  const { left, right } = useMemo(() => {
    for (const t of [cover, spread]) { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; }
    const left = spread.clone(); left.repeat.set(0.5, 1); left.offset.set(0, 0); left.needsUpdate = true;
    const right = spread.clone(); right.repeat.set(0.5, 1); right.offset.set(0.5, 0); right.needsUpdate = true;
    return { left, right };
  }, [cover, spread]);

  const [isOpen, setIsOpen] = useState(false);
  const [hovered, setHovered] = useState(false);
  const root = useRef<THREE.Group>(null);
  const coverRef = useRef<THREE.Group>(null);

  // ouverture synchronisée avec la scène (caméra qui se penche, scroll figé, Échap pour refermer)
  useEffect(() => {
    const o = () => setIsOpen(true), c = () => setIsOpen(false);
    window.addEventListener(OPEN_NOTEBOOK, o);
    window.addEventListener(CLOSE_NOTEBOOK, c);
    return () => { window.removeEventListener(OPEN_NOTEBOOK, o); window.removeEventListener(CLOSE_NOTEBOOK, c); };
  }, []);
  const tap = useTap((e) => {
    if (deskCursor.grabbed) return;
    e.stopPropagation();
    window.dispatchEvent(new Event(notebook.open ? CLOSE_NOTEBOOK : OPEN_NOTEBOOK));
  });

  useFrame((_, dt) => {
    const k = 1 - Math.exp(-dt * 6); // ≈ lerp 0.1 à 60 i/s, indépendant de la fréquence
    if (coverRef.current) coverRef.current.rotation.z = THREE.MathUtils.lerp(coverRef.current.rotation.z, isOpen ? Math.PI : 0, k);
    if (root.current) root.current.position.y = THREE.MathUtils.lerp(root.current.position.y, 0.002 + (hovered && !isOpen ? 0.015 : 0), 1 - Math.exp(-dt * 10));
  });

  return (
    <group
      ref={root}
      position={[NOTEBOOK_POSE.position[0], 0.002, NOTEBOOK_POSE.position[2]]}
      rotation={[0, NOTEBOOK_POSE.rotationY, 0]}
      onPointerOver={(e) => { if (deskCursor.grabbed) return; e.stopPropagation(); setHovered(true); document.body.style.cursor = "pointer"; }}
      onPointerOut={() => { setHovered(false); document.body.style.cursor = ""; }}
      {...tap}
    >
      {/* bloc de pages + dos (fixe) */}
      <mesh position={[0, T / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[W, T, D]} />
        <meshStandardMaterial color="#ece8de" {...PAPER} />
      </mesh>
      {/* page de droite de la double page, sur le dessus du bloc */}
      <mesh position={[0, T + 0.0002, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[W, D]} />
        <meshStandardMaterial map={right} {...PAPER} />
      </mesh>

      {/* couverture : pivot sur la spirale (bord gauche du bloc) */}
      <group ref={coverRef} position={[-W / 2, T + COVER_T / 2 + 0.0004, 0]}>
        <group position={[W / 2, 0, 0]}>
          <mesh castShadow>
            <boxGeometry args={[W, COVER_T, D]} />
            <meshStandardMaterial color="#e9e3d4" {...PAPER} />
          </mesh>
          {/* recto : couverture Campus */}
          <mesh position={[0, COVER_T / 2 + 0.0001, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[W, D]} />
            <meshStandardMaterial map={cover} {...PAPER} />
          </mesh>
          {/* verso : page de gauche (lisible une fois la couverture rabattue à gauche) */}
          <mesh position={[0, -COVER_T / 2 - 0.0001, 0]} quaternion={BACK_FACE_Q}>
            <planeGeometry args={[W, D]} />
            <meshStandardMaterial map={left} {...PAPER} />
          </mesh>
        </group>
      </group>

      <Spiral />
    </group>
  );
}
