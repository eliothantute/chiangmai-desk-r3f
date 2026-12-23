"use client";

import { useMemo } from "react";
import { useTexture } from "@react-three/drei";
import * as THREE from "three";

// Bouteille Pocari Sweat 500 ml procédurale (profil tourné), étiquette japonaise de public/textures/pocari_label.jpg.
// Dessinée à l'échelle « brief » (30 cm de haut) : `scale` (0,78) : ~25 cm, Ø 9 cm, à la hauteur du haut de l'écran comme sur la photo.
// Plastique et liquide en transparence simple, sans « transmission » : avec la transmission, le corps de la bouteille
// disparaissait en plan rapproché (profondeur de champ) et le rendu variait selon la carte graphique.
export function PocariBottle({
  position = [0.2, 0, -0.27],
  rotation = [0, 0, 0],
  scale = 0.78,
}: {
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
}) {
  const label = useTexture("/textures/pocari_label.jpg");
  useMemo(() => {
    label.colorSpace = THREE.SRGBColorSpace;
    label.anisotropy = 8;
    label.wrapS = THREE.RepeatWrapping;
    label.offset.x = 0.5; // face avant (ポカリスエット, au centre de la texture) tournée vers +z
  }, [label]);

  // Profil de bouteille Pocari Sweat (500 ml)
  const bottlePoints = useMemo(
    () => [
      new THREE.Vector2(0.0, 0.0), // centre base
      new THREE.Vector2(0.052, 0.0), // bord base
      new THREE.Vector2(0.058, 0.015), // courbe base
      new THREE.Vector2(0.058, 0.145), // corps bas
      new THREE.Vector2(0.056, 0.165), // légère gorge
      new THREE.Vector2(0.058, 0.195), // corps haut
      new THREE.Vector2(0.052, 0.235), // épaule
      new THREE.Vector2(0.024, 0.275), // goulot bas
      new THREE.Vector2(0.022, 0.305), // goulot haut
      new THREE.Vector2(0.0, 0.305), // centre haut
    ],
    []
  );

  return (
    <group position={position} rotation={rotation} scale={scale}>
      {/* Corps en plastique translucide légèrement bleuté */}
      <mesh castShadow receiveShadow renderOrder={2}>
        <latheGeometry args={[bottlePoints, 48]} />
        <meshPhysicalMaterial color="#eaf4ff" roughness={0.12} metalness={0} ior={1.45} transparent opacity={0.32} depthWrite={false} envMapIntensity={1.6} clearcoat={1} clearcoatRoughness={0.08} />
      </mesh>

      {/* Liquide (Pocari trouble, à moitié bu) */}
      <mesh position={[0, 0.085, 0]} renderOrder={1}>
        <cylinderGeometry args={[0.053, 0.053, 0.155, 32]} />
        <meshStandardMaterial color="#dbeafe" roughness={0.35} metalness={0} transparent opacity={0.75} />
      </mesh>

      {/* Étiquette Pocari Sweat (360°) */}
      <mesh position={[0, 0.112, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.0592, 0.0592, 0.11, 48, 1, true]} />
        <meshStandardMaterial map={label} roughness={0.45} metalness={0} envMapIntensity={0.5} side={THREE.DoubleSide} />
      </mesh>

      {/* Bouchon bleu Pocari */}
      <mesh position={[0, 0.308, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.025, 0.025, 0.026, 32]} />
        <meshStandardMaterial color="#0052cc" roughness={0.38} metalness={0.05} />
      </mesh>

      {/* Bague de sécurité sous le bouchon */}
      <mesh position={[0, 0.292, 0]}>
        <cylinderGeometry args={[0.026, 0.026, 0.006, 32]} />
        <meshStandardMaterial color="#0041a8" roughness={0.45} metalness={0.05} />
      </mesh>
    </group>
  );
}
