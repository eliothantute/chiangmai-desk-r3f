"use client";

import { useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { deskCursor } from "@/lib/scroll";
import { airflow } from "@/lib/airflow";
import { useTap } from "@/lib/useTap";
import { play } from "@/lib/sound";

const SPEEDS = [
  { label: "OFF", speed: 0, color: "#94a3b8" },
  { label: "LENT", speed: 4, color: "#22c55e" },
  { label: "TURBO 34°C", speed: 18, color: "#f97316" },
] as const;

// Ventilateur de bureau « old school » : socle rond en tôle crème, étrier, tête à double grille chromée (fils radiaux +
// anneaux concentriques, bombée à l'avant), 5 pales, bouton de vitesse à LED, et il oscille de gauche à droite quand il tourne.
// Dessiné à l'échelle « brief » (cage Ø 23 cm) ; `scale` (0,46) le ramène à ~16 cm de haut. Posé dans le coin libre à droite de la table (le côté gauche est déjà chargé).
const CREAM = "#ebe5d6", CHROME = "#d5d9de", BLADE = "#9db5c2";

// fil rectiligne entre deux points (cylindre fin à 5 pans, fusionné ensuite dans une seule géométrie)
function wire(a: THREE.Vector3, b: THREE.Vector3, r = 0.0022) {
  const len = a.distanceTo(b);
  const g = new THREE.CylinderGeometry(r, r, len, 5, 1, true);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  g.applyMatrix4(new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1)));
  return g;
}
function ring(radius: number, z: number, r = 0.0022, seg = 40) {
  const g = new THREE.TorusGeometry(radius, r, 5, seg);
  g.translate(0, 0, z);
  return g;
}

// grille complète : devant bombée (anneaux de plus en plus avancés vers le centre), derrière plate, fils d'entretoise
function useCage() {
  return useMemo(() => {
    const parts: THREE.BufferGeometry[] = [];
    const R = 0.115, ZF = 0.03, ZB = -0.045, N = 20;
    const dome = (r: number) => ZF + 0.032 * (1 - (r / R) ** 2); // bombé vers l'avant
    // façade : 4 anneaux + fils radiaux qui suivent le dôme
    for (const f of [0.28, 0.5, 0.72, 0.9]) parts.push(ring(R * f, dome(R * f)));
    parts.push(ring(R, ZF, 0.004)); // cerclage avant
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      let prev = new THREE.Vector3(c * R, s * R, ZF);
      for (const f of [0.9, 0.72, 0.5, 0.28, 0.1]) {
        const p = new THREE.Vector3(c * R * f, s * R * f, dome(R * f));
        parts.push(wire(prev, p));
        prev = p;
      }
    }
    // arrière : 2 anneaux + 12 fils droits
    for (const f of [0.35, 0.7]) parts.push(ring(R * f, ZB));
    parts.push(ring(R, ZB, 0.004));
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      parts.push(wire(new THREE.Vector3(Math.cos(a) * R, Math.sin(a) * R, ZB), new THREE.Vector3(Math.cos(a) * R * 0.12, Math.sin(a) * R * 0.12, ZB)));
    }
    // entretoises avant ↔ arrière
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.2;
      parts.push(wire(new THREE.Vector3(Math.cos(a) * R, Math.sin(a) * R, ZF), new THREE.Vector3(Math.cos(a) * R, Math.sin(a) * R, ZB), 0.003));
    }
    const merged = mergeGeometries(parts)!;
    parts.forEach((p) => p.dispose());
    return merged;
  }, []);
}

// une pale : forme de feuille élargie vers l'extrémité, calée en incidence
function useBlade() {
  return useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(-0.011, 0.018);
    s.bezierCurveTo(-0.03, 0.045, -0.034, 0.08, -0.018, 0.1);
    s.quadraticCurveTo(0, 0.108, 0.018, 0.1);
    s.bezierCurveTo(0.03, 0.075, 0.018, 0.04, 0.011, 0.018);
    s.closePath();
    const g = new THREE.ShapeGeometry(s, 8);
    // vrillage : incidence croissante vers l'axe
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setZ(i, pos.getX(i) * 0.55 * (1 - pos.getY(i) * 4));
    g.computeVertexNormals();
    return g;
  }, []);
}

export function MiniFan({
  position = [0.5, 0, -0.37],
  rotation = [0, -0.55, 0],
  scale = 0.46,
}: {
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
}) {
  const bladesRef = useRef<THREE.Group>(null);
  const swivelRef = useRef<THREE.Group>(null);
  const currentSpeedRef = useRef(4);
  const [speedIndex, setSpeedIndex] = useState(1); // démarre sur LENT
  const [hovered, setHovered] = useState(false);
  const cage = useCage();
  const blade = useBlade();

  useFrame((state, delta) => {
    const targetSpeed = SPEEDS[speedIndex].speed;
    currentSpeedRef.current = THREE.MathUtils.lerp(currentSpeedRef.current, targetSpeed, Math.min(1, delta * 3));
    if (bladesRef.current) bladesRef.current.rotation.z -= currentSpeedRef.current * delta;
    // oscillation de la tête (± 35°) : proportionnelle à la vitesse, s'arrête avec le moteur
    if (swivelRef.current) swivelRef.current.rotation.y = Math.sin(state.clock.elapsedTime * 0.7) * 0.6 * Math.min(1, currentSpeedRef.current / 4);
    // souffle partagé (vapeur du bol, papier toilette) : LENT ≈ 0,22, TURBO = 1
    airflow.pos.set(position[0], 0.12 * scale, position[2]);
    airflow.yaw = rotation[1] + (swivelRef.current?.rotation.y ?? 0);
    airflow.power = currentSpeedRef.current / 18;
  });

  const tap = useTap((e) => {
    if (deskCursor.grabbed) return; // souris du bureau saisie : elle gère les clics
    e.stopPropagation();
    setSpeedIndex((prev) => (prev + 1) % SPEEDS.length);
    play("toggle");
  });

  return (
    <group
      position={position}
      rotation={rotation}
      scale={scale}
      onPointerOver={(e) => {
        if (deskCursor.grabbed) return;
        e.stopPropagation();
        setHovered(true);
        document.body.style.cursor = "pointer";
      }}
      onPointerOut={() => {
        setHovered(false);
        if (!deskCursor.grabbed) document.body.style.cursor = "";
      }}
      {...tap}
    >
      {/* Socle rond en tôle emboutie : disque + marche + dôme */}
      <mesh position={[0, 0.011, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.092, 0.1, 0.022, 40]} />
        <meshStandardMaterial color={CREAM} roughness={0.5} metalness={0.15} />
      </mesh>
      <mesh position={[0, 0.026, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.06, 0.088, 0.016, 40]} />
        <meshStandardMaterial color={CREAM} roughness={0.5} metalness={0.15} />
      </mesh>
      {/* liseré chromé à la base */}
      <mesh position={[0, 0.0035, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.099, 0.0025, 6, 48]} />
        <meshStandardMaterial color={CHROME} roughness={0.3} metalness={0.85} />
      </mesh>

      {/* Bouton de vitesse à LED (à l'avant du socle) */}
      <mesh position={[0, 0.022, 0.082]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.014, 0.016, 0.012, 20]} />
        <meshStandardMaterial color={CHROME} roughness={0.3} metalness={0.85} />
      </mesh>
      <mesh position={[0, 0.022, 0.0885]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.008, 0.008, 0.004, 16]} />
        <meshStandardMaterial
          color={SPEEDS[speedIndex].color}
          emissive={SPEEDS[speedIndex].color}
          emissiveIntensity={speedIndex === 0 ? 0 : 1.6}
          roughness={0.4}
          toneMapped={false}
        />
      </mesh>

      {/* Colonne */}
      <mesh position={[0, 0.075, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.014, 0.018, 0.09, 18]} />
        <meshStandardMaterial color="#c9ced4" roughness={0.4} metalness={0.55} />
      </mesh>

      {/* Tout ce qui oscille : étrier + tête */}
      <group ref={swivelRef} position={[0, 0.118, 0]}>
        {/* étrier en U */}
        <mesh position={[0, 0, 0]} castShadow>
          <boxGeometry args={[0.27, 0.012, 0.02]} />
          <meshStandardMaterial color={CREAM} roughness={0.5} metalness={0.15} />
        </mesh>
        {[-1, 1].map((sx) => (
          <mesh key={sx} position={[sx * 0.135, 0.12, 0]} castShadow>
            <boxGeometry args={[0.012, 0.24, 0.02]} />
            <meshStandardMaterial color={CREAM} roughness={0.5} metalness={0.15} />
          </mesh>
        ))}
        {/* vis de réglage de l'inclinaison */}
        {[-1, 1].map((sx) => (
          <mesh key={sx} position={[sx * 0.146, 0.12, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.011, 0.011, 0.012, 14]} />
            <meshStandardMaterial color={CHROME} roughness={0.3} metalness={0.85} />
          </mesh>
        ))}

        {/* tête (inclinée vers le haut) */}
        <group position={[0, 0.12, 0]} rotation={[-0.12, 0, 0]}>
          {/* carter moteur */}
          <mesh position={[0, 0, -0.075]} rotation={[Math.PI / 2, 0, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.044, 0.04, 0.07, 28]} />
            <meshStandardMaterial color={CREAM} roughness={0.5} metalness={0.15} />
          </mesh>
          <mesh position={[0, 0, -0.112]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <sphereGeometry args={[0.04, 24, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshStandardMaterial color={CREAM} roughness={0.5} metalness={0.15} />
          </mesh>

          {/* double grille chromée (fils + anneaux) */}
          <mesh geometry={cage} castShadow>
            <meshStandardMaterial color={CHROME} roughness={0.3} metalness={0.9} side={THREE.DoubleSide} />
          </mesh>
          {/* médaillon central de la grille avant */}
          <mesh position={[0, 0, 0.064]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.014, 0.014, 0.006, 20]} />
            <meshStandardMaterial color={CHROME} roughness={0.25} metalness={0.9} />
          </mesh>

          {/* hélice 5 pales + moyeu chromé et ogive */}
          <group ref={bladesRef} position={[0, 0, 0.01]}>
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.026, 0.026, 0.024, 20]} />
              <meshStandardMaterial color={CHROME} roughness={0.3} metalness={0.85} />
            </mesh>
            <mesh position={[0, 0, 0.016]} rotation={[Math.PI / 2, 0, 0]}>
              <coneGeometry args={[0.02, 0.022, 20]} />
              <meshStandardMaterial color={CHROME} roughness={0.25} metalness={0.9} />
            </mesh>
            {[0, 1, 2, 3, 4].map((i) => (
              <group key={i} rotation={[0, 0, (i / 5) * Math.PI * 2]}>
                <mesh geometry={blade} rotation={[0.28, 0, 0]} castShadow>
                  <meshStandardMaterial color={BLADE} roughness={0.45} metalness={0.05} side={THREE.DoubleSide} />
                </mesh>
              </group>
            ))}
          </group>

          {/* Tooltip discret au survol */}
          {hovered && (
            <Html position={[0, 0.17, 0]} center distanceFactor={0.9} style={{ pointerEvents: "none" }}>
              <div className="whitespace-nowrap rounded-full bg-zinc-900/90 px-2.5 py-1 text-[10px] font-medium text-white shadow-sm">
                {SPEEDS[speedIndex].label}
              </div>
            </Html>
          )}
        </group>
      </group>
    </group>
  );
}
