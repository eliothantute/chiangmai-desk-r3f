"use client";

import { useGLTF } from "@react-three/drei";
import { Suspense, useEffect, useRef, useState } from "react";
import * as THREE from "three";

// Charge un .glb s'il existe ; sinon affiche un placeholder (boîte colorée) pour que le rig caméra reste utilisable
// pendant que les assets IA sont en cours de génération. L'existence est testée d'abord (HEAD) :
// un 404 dans useGLTF lèverait une erreur React plutôt que de basculer sur le placeholder.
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

type Props = {
  name: string;
  placeholder?: { size: [number, number, number]; color: string };
  position?: [number, number, number];
  rotationY?: number;
  onLoad?: (scene: THREE.Group) => void;
};

export default function OptionalModel({ name, placeholder, position = [0, 0, 0], rotationY = 0, onLoad }: Props) {
  const url = `/models/glb/${name}.glb`;
  const [exists, setExists] = useState<boolean | null>(null);

  useEffect(() => {
    let alive = true;
    fetch(url, { method: "HEAD" })
      .then((r) => alive && setExists(r.ok))
      .catch(() => alive && setExists(false));
    return () => { alive = false; };
  }, [url]);

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {exists && (
        <Suspense fallback={null}>
          <Loaded url={url} onLoad={onLoad} />
        </Suspense>
      )}
      {exists === false && placeholder && (
        <mesh position={[0, placeholder.size[1] / 2, 0]}>
          <boxGeometry args={placeholder.size} />
          <meshStandardMaterial color={placeholder.color} roughness={0.6} />
        </mesh>
      )}
    </group>
  );
}
