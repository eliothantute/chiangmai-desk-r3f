"use client";

import { useMemo } from "react";
import { useTexture } from "@react-three/drei";
import * as THREE from "three";

// Bouteille Pocari Sweat 500 ml procédurale (profil tourné), étiquette japonaise de public/textures/pocari_label.jpg.
// Dessinée à l'échelle « brief » (30 cm de haut) : `scale` (0,78) : ~25 cm, Ø 9 cm, à la hauteur du haut de l'écran comme sur la photo.
// Plastique et liquide en transparence simple, sans « transmission » : avec la transmission, le corps de la bouteille
// disparaissait en plan rapproché (profondeur de champ) et le rendu variait selon la carte graphique.
const BODY_R = 0.058;
const LABEL_R = BODY_R + 0.001;
const LABEL_H = (2 * Math.PI * LABEL_R) / (2048 / 656); // ≈ 0,119
const LABEL_Y = 0.112;
const FILL = 0.21; // niveau du liquide (bouteille : 0,305 de haut)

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

  // Liquide : profil intérieur du corps (retrait de 2,5 mm) rempli jusqu'à FILL — au-dessus de l'étiquette,
  // dans le bas de l'épaule, pour que le niveau se voie bien (bouteille aux trois quarts)
  const liquidPoints = useMemo(
    () => [
      new THREE.Vector2(0.0, 0.004),
      new THREE.Vector2(0.05, 0.004),
      new THREE.Vector2(0.0555, 0.016),
      new THREE.Vector2(0.0555, 0.145),
      new THREE.Vector2(0.0535, 0.165),
      new THREE.Vector2(0.0555, 0.195),
      new THREE.Vector2(0.0532, FILL),
      new THREE.Vector2(0.0, FILL),
    ],
    []
  );

  return (
    <group position={position} rotation={rotation} scale={scale}>
      {/* Corps en PET transparent et brillant (pas de transmission : rendu laiteux et instable selon le GPU) */}
      <mesh castShadow receiveShadow renderOrder={2}>
        <latheGeometry args={[bottlePoints, 64]} />
        <meshPhysicalMaterial color="#ffffff" roughness={0.08} metalness={0} transparent opacity={0.35} depthWrite={false} envMapIntensity={1.2} clearcoat={1} clearcoatRoughness={0.05} side={THREE.DoubleSide} />
      </mesh>

      {/* Liquide (Pocari trouble), niveau aux trois quarts */}
      <mesh renderOrder={1}>
        <latheGeometry args={[liquidPoints, 48]} />
        <meshStandardMaterial color="#e0f2fe" roughness={0.2} metalness={0} transparent opacity={0.55} depthWrite={false} />
      </mesh>

      {/* ménisque : fin liseré bleuté à la surface du liquide, pour lire le niveau à travers le PET */}
      <mesh position={[0, FILL, 0]} rotation={[Math.PI / 2, 0, 0]} renderOrder={1}>
        <torusGeometry args={[0.0532, 0.0009, 6, 48]} />
        <meshStandardMaterial color="#8fbbe0" roughness={0.2} metalness={0} transparent opacity={0.85} />
      </mesh>

      {/* Étiquette Pocari Sweat (360°) : rayon du corps + 1 mm ; hauteur = circonférence / ratio de la texture
          (2048 × 656) pour que le texte ne soit pas étiré */}
      <mesh position={[0, LABEL_Y, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[LABEL_R, LABEL_R, LABEL_H, 64, 1, true]} />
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
