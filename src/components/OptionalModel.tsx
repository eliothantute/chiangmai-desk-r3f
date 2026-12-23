"use client";

import { useGLTF } from "@react-three/drei";
import { Component, useEffect, useRef, type ReactNode } from "react";
import * as THREE from "three";

// Charge un .glb ; s'il manque (404), affiche un placeholder (boîte colorée) au lieu de casser la scène.
// Pas de <Suspense> ici : le chargement remonte jusqu'au <Suspense> unique de DioramaScene, si bien que toute la scène
// apparaît d'un bloc (rien ne « pop » après coup) derrière l'écran de chargement.
function Loaded({ url, onLoad }: { url: string; onLoad?: (scene: THREE.Group) => void }) {
  const { scene } = useGLTF(url);
  // une seule fois par scène chargée (les réglages de matériaux ne sont pas idempotents : teintes multipliées)
  const done = useRef<THREE.Object3D | null>(null);
  useEffect(() => {
    if (done.current === scene) return;
    done.current = scene;
    onLoad?.(scene);
  }, [scene, onLoad]);
  return <primitive object={scene} />;
}

class Fallback extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

type Props = {
  name: string;
  placeholder?: { size: [number, number, number]; color: string };
  position?: [number, number, number];
  rotationY?: number;
  onLoad?: (scene: THREE.Group) => void;
};

export default function OptionalModel({ name, placeholder, position = [0, 0, 0], rotationY = 0, onLoad }: Props) {
  const url = `/models/glb/${name}.glb`;
  const box = placeholder ? (
    <mesh position={[0, placeholder.size[1] / 2, 0]}>
      <boxGeometry args={placeholder.size} />
      <meshStandardMaterial color={placeholder.color} roughness={0.6} />
    </mesh>
  ) : null;
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <Fallback fallback={box}>
        <Loaded url={url} onLoad={onLoad} />
      </Fallback>
    </group>
  );
}
