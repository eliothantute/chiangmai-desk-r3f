"use client";

import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { DESK_CLICK, GRAB_CHANGED, deskCursor, notebook, scroll, site } from "@/lib/scroll";
import { useTap } from "@/lib/useTap";
import { play } from "@/lib/sound";
import { laptop } from "@/lib/laptop";

// Souris du bureau : un clic dessus la « saisit ». Ensuite, quand le vrai curseur survole l'écran du MacBook, la flèche
// dessinée sur l'écran se place exactement dessous (deskCursor → ScreenUI) et la souris du bureau bouge en miroir sur
// la table. Hors de l'écran : flèche masquée, vrai curseur visible, la souris reste où elle est. Un clic sur l'écran =
// clic de la souris du bureau (bouton enfoncé, LED plus vive) ; un clic ailleurs ou Échap la relâche — elle reste
// alors à l'endroit où on l'a laissée.
// Le modèle est dessiné à l'échelle « brief » (coque de 22 cm) : `scale` (0,53) le ramène à ~12 cm.
const RANGE_X = 0.05, RANGE_Z = 0.03; // demi-amplitude du déplacement sur la table (m) quand le curseur balaie l'écran
// dalle de l'écran (comme ScreenUI) : centre, inclinaison −18° en X, 0,286 × 0,186 m
const SCREEN_C = new THREE.Vector3(0, 0.122, -0.24);
const TILT = (-18 * Math.PI) / 180;
const SCREEN_N = new THREE.Vector3(0, -Math.sin(TILT), Math.cos(TILT));
const SCREEN_UP = new THREE.Vector3(0, Math.cos(TILT), Math.sin(TILT));
const SCREEN_W = 0.286, SCREEN_H = 0.186;
const screenPlane = new THREE.Plane().setFromNormalAndCoplanarPoint(SCREEN_N, SCREEN_C);
const hit = new THREE.Vector3();
const ACTIVE_FROM = 0.25; // saisissable une fois passé derrière l'écran
// Tactile (pas de survol) : une fois la souris prise, glisser le doigt sur l'écran du MacBook déplace la flèche (et la
// souris du bureau en miroir) et allume la ligne visée, sans rien ouvrir ; taper sur la souris du bureau = clic (comme une
// vraie souris). Le défilement est bloqué tant que le doigt est sur l'écran ; toucher ailleurs relâche la souris.
// Desktop : inchangé.
const TOUCH_MARGIN = 0.06; // tolérance hors de la dalle au posé du doigt (fraction de l'écran)
const ndc = new THREE.Vector2();
const touchRay = new THREE.Raycaster();
const vibrate = (ms: number) => { try { navigator.vibrate?.(ms); } catch {} }; // Android : petit retour haptique

export function Mouse({
  position = [0.95, 0, 0.24],
  rotation = [0, -0.25, 0],
  scale = 0.53,
}: {
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const shellRef = useRef<THREE.Group>(null);
  const wheelRef = useRef<THREE.Mesh>(null);
  const ledRef = useRef<THREE.MeshStandardMaterial>(null);
  const glowRef = useRef<THREE.PointLight>(null);
  const press = useRef(0); // 1 au clic, retombe à 0

  const hovered = useRef(false);
  const offset = useRef({ x: 0, z: 0 }); // décalage courant depuis `position` (conservé quand on la lâche)
  const onScreen = useRef(false);
  const suppressTap = useRef(false); // le pointerdown qui relâche ne doit pas re-saisir au pointerup
  const touchMode = useRef(false); // dernière saisie au doigt : la position vient des touchers, pas du survol
  const touching = useRef(false); // doigt posé sur l'écran du MacBook
  const mouseTap = useRef<[number, number] | null>(null); // doigt posé sur la souris du bureau (clic au lever)
  const { camera, gl } = useThree();
  // point de l'écran du MacBook sous (cx, cy) en coordonnées (u, v), avec une marge de tolérance ; null si hors
  const aim = (cx: number, cy: number) => {
    const r = gl.domElement.getBoundingClientRect();
    ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    touchRay.setFromCamera(ndc, camera);
  };
  const onDeskMouse = (cx: number, cy: number) => {
    if (!groupRef.current) return false;
    aim(cx, cy);
    return touchRay.intersectObject(groupRef.current, true).length > 0;
  };
  const screenUV = (cx: number, cy: number, margin: number) => {
    aim(cx, cy);
    if (!touchRay.ray.intersectPlane(screenPlane, hit)) return null;
    hit.sub(SCREEN_C);
    const u = 0.5 + hit.x / SCREEN_W, v = 0.5 + hit.dot(SCREEN_UP) / SCREEN_H;
    if (u < -margin || u > 1 + margin || v < -margin || v > 1 + margin) return null;
    return [THREE.MathUtils.clamp(u, 0, 1), THREE.MathUtils.clamp(v, 0, 1)] as const;
  };
  const moveTo = (u: number, v: number) => {
    deskCursor.u = u; deskCursor.v = v;
    offset.current.x = (u - 0.5) * 2 * RANGE_X;
    offset.current.z = -(v - 0.5) * 2 * RANGE_Z;
  };
  const setGrab = (on: boolean) => {
    if (deskCursor.grabbed === on) return;
    deskCursor.grabbed = on;
    if (on) vibrate(10);
    if (!on) { deskCursor.active = false; onScreen.current = false; touching.current = false; }
    document.body.style.cursor = on ? "" : hovered.current ? "pointer" : "";
    window.dispatchEvent(new Event(GRAB_CHANGED));
    play("click");
  };
  // clic sur la souris : la saisir (la relâche se fait au pointerdown, voir plus bas)
  const tap = useTap((e) => {
    if (suppressTap.current) { suppressTap.current = false; return; }
    if (scroll.progress < ACTIVE_FROM || notebook.open || site.index >= 0) return;
    e.stopPropagation();
    if (!deskCursor.grabbed) {
      touchMode.current = e.nativeEvent.pointerType !== "mouse";
      setGrab(true);
      // au doigt : la flèche apparaît tout de suite au centre de l'écran, pour montrer ce que pilote la souris
      if (touchMode.current && laptop.c < 0.01) { moveTo(0.5, 0.5); deskCursor.active = true; }
    }
  });
  const click = () => {
    press.current = 1;
    play("click");
    vibrate(6);
    requestAnimationFrame(() => { if (deskCursor.active) window.dispatchEvent(new Event(DESK_CLICK)); });
  };

  useEffect(() => {
    // saisie : clic avec le curseur sur l'écran = clic de la souris du bureau ; clic ailleurs (vide, objet, souris) = la lâcher
    const down = (e: PointerEvent) => {
      if (!deskCursor.grabbed) return;
      if (e.pointerType !== "mouse") {
        // doigt : sur la souris → clic au lever ; sur l'écran → la flèche s'y place (pas de clic) ; ailleurs → relâche
        touchMode.current = true;
        if (onDeskMouse(e.clientX, e.clientY)) { mouseTap.current = [e.clientX, e.clientY]; return; }
        const uv = laptop.c < 0.01 ? screenUV(e.clientX, e.clientY, TOUCH_MARGIN) : null;
        if (uv) { touching.current = true; moveTo(uv[0], uv[1]); deskCursor.active = true; }
        else { suppressTap.current = true; setGrab(false); }
        return;
      }
      touchMode.current = false;
      if (deskCursor.active) click();
      else {
        suppressTap.current = true;
        setGrab(false);
      }
    };
    const move = (e: PointerEvent) => {
      if (!touching.current) return;
      const uv = screenUV(e.clientX, e.clientY, 1); // le doigt peut déborder : la flèche reste collée au bord
      if (uv) moveTo(uv[0], uv[1]);
    };
    const up = (e: PointerEvent) => {
      touching.current = false; // lever le doigt de l'écran : la flèche reste où elle est, rien ne s'ouvre
      const m = mouseTap.current;
      mouseTap.current = null;
      // tap sur la souris du bureau (doigt resté en place) = clic sur ce que vise la flèche
      if (m && e.type === "pointerup" && Math.hypot(e.clientX - m[0], e.clientY - m[1]) < 12) click();
      requestAnimationFrame(() => { suppressTap.current = false; });
    };
    // doigt sur l'écran : pas de défilement de la page (sinon la scène part pendant qu'on vise)
    const noScroll = (e: TouchEvent) => { if (touching.current) e.preventDefault(); };
    const key = (e: KeyboardEvent) => e.key === "Escape" && setGrab(false);
    window.addEventListener("pointerdown", down, true);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    window.addEventListener("touchmove", noScroll, { passive: false });
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("pointerdown", down, true);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      window.removeEventListener("touchmove", noScroll);
      window.removeEventListener("keydown", key);
      setGrab(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useFrame((state, delta) => {
    if (!groupRef.current) return;
    // la souris suit la main uniquement une fois saisie (et pas pendant la lecture du carnet ou d'un site)
    const available = scroll.progress >= ACTIVE_FROM && !notebook.open && site.index < 0;
    if (!available && deskCursor.grabbed) setGrab(false);
    const active = deskCursor.grabbed && available;
    // le vrai curseur est-il sur la dalle de l'écran ? (rayon caméra → plan de l'écran → coordonnées u, v)
    let over = false;
    if (touchMode.current) {
      // tactile : la flèche reste là où le doigt l'a laissée (comme une vraie souris posée)
      over = active && laptop.c < 0.01 && (touching.current || onScreen.current || deskCursor.active);
    } else if (active && laptop.c < 0.01) { // écran rabattu : rien à viser
      state.raycaster.setFromCamera(state.pointer, state.camera);
      if (state.raycaster.ray.intersectPlane(screenPlane, hit)) {
        hit.sub(SCREEN_C);
        const u = 0.5 + hit.x / SCREEN_W, v = 0.5 + hit.dot(SCREEN_UP) / SCREEN_H;
        over = u >= 0 && u <= 1 && v >= 0 && v <= 1;
        if (over) {
          deskCursor.u = u; deskCursor.v = v;
          // la souris du bureau bouge en miroir (pousser vers l'avant = curseur vers le haut)
          offset.current.x = (u - 0.5) * 2 * RANGE_X;
          offset.current.z = -(v - 0.5) * 2 * RANGE_Z;
        }
      }
    }
    if (over !== onScreen.current) {
      onScreen.current = over;
      if (!touchMode.current) document.body.style.cursor = over ? "none" : ""; // sur l'écran, la flèche dessinée remplace le vrai curseur
    }
    deskCursor.active = active && over;
    const k = 1 - Math.exp(-delta * 70); // quasi instantané (≈ 0,6 par image à 60 i/s)
    const prevX = groupRef.current.position.x, prevZ = groupRef.current.position.z;
    groupRef.current.position.x = THREE.MathUtils.lerp(prevX, position[0] + offset.current.x, k);
    groupRef.current.position.z = THREE.MathUtils.lerp(prevZ, position[2] + offset.current.z, k);

    // clic : la coque s'enfonce d'un poil, la molette tourne quand la souris bouge
    press.current = Math.max(0, press.current - delta * 6);
    // saisie : la souris se soulève un peu (on la tient) ; clic : la coque s'enfonce
    const lift = active ? 0.003 : hovered.current ? 0.004 : 0;
    groupRef.current.position.y = THREE.MathUtils.lerp(groupRef.current.position.y, position[1] + lift, 1 - Math.exp(-delta * 25));
    if (shellRef.current) shellRef.current.position.y = -0.0025 * press.current;
    const speed = Math.hypot(groupRef.current.position.x - prevX, groupRef.current.position.z - prevZ) / Math.max(delta, 1e-3);
    if (wheelRef.current) wheelRef.current.rotation.x += delta * Math.min(8, speed * 60);

    // LED bleue « allumée » : respiration lente, flash au clic
    const t = state.clock.elapsedTime;
    const level = (0.75 + 0.25 * Math.sin(t * 2.2)) * (1 + press.current * 0.8);
    if (ledRef.current) ledRef.current.emissiveIntensity = 5 * level;
    if (glowRef.current) glowRef.current.intensity = 0.06 * level;
  });

  return (
    <group
      ref={groupRef}
      position={position}
      rotation={rotation}
      onPointerOver={(e) => { e.stopPropagation(); hovered.current = true; if (!deskCursor.grabbed && scroll.progress >= ACTIVE_FROM) document.body.style.cursor = "pointer"; }}
      onPointerOut={() => { hovered.current = false; if (!deskCursor.grabbed) document.body.style.cursor = ""; }}
      {...tap}
    >
      <group scale={scale}>
        <group ref={shellRef}>
          {/* Coque ergonomique bombée (maillage fin : silhouette nette) */}
          <mesh position={[0, 0.022, 0]} scale={[1, 0.55, 1.55]} castShadow receiveShadow>
            <sphereGeometry args={[0.072, 64, 32, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshStandardMaterial color="#2b2d31" roughness={0.42} metalness={0.12} />
          </mesh>
          {/* Fente de séparation clic gauche / clic droit : suit la pente de la coque à l'avant */}
          <mesh position={[0, 0.0525, -0.07]} rotation={[-0.3, 0, 0]}>
            <boxGeometry args={[0.003, 0.004, 0.05]} />
            <meshStandardMaterial color="#141517" roughness={0.9} metalness={0.0} />
          </mesh>
          {/* Molette (dépasse de ~6 mm au-dessus de la coque) */}
          <mesh ref={wheelRef} position={[0, 0.0525, -0.048]} rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.012, 0.012, 0.012, 24]} />
            <meshStandardMaterial color="#52525b" roughness={0.6} metalness={0.2} />
          </mesh>
          {/* LED bleue dans la fente de la molette + halo sur la coque */}
          <mesh position={[0, 0.0535, -0.048]}>
            <boxGeometry args={[0.021, 0.003, 0.036]} />
            <meshStandardMaterial ref={ledRef} color="#0b1220" emissive="#3b82f6" emissiveIntensity={5} roughness={0.3} toneMapped={false} />
          </mesh>
          <pointLight ref={glowRef} position={[0, 0.062, -0.048]} color="#60a5fa" intensity={0.06} distance={0.06} decay={2} />
        </group>

        {/* Flanc : ferme l'espace entre la coque et la base (légèrement rentré vers le bas), un ton plus sombre */}
        <mesh position={[0, 0.012, 0]} scale={[1, 1, 1.55]} castShadow receiveShadow>
          <cylinderGeometry args={[0.072, 0.068, 0.02, 64, 1, true]} />
          <meshStandardMaterial color="#1f2024" roughness={0.6} metalness={0.05} side={THREE.DoubleSide} />
        </mesh>
        {/* Liseré à la jonction coque / flanc : contour net */}
        <mesh position={[0, 0.022, 0]} scale={[1, 1, 1.55]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.0722, 0.0011, 6, 96]} />
          <meshStandardMaterial color="#45474d" roughness={0.35} metalness={0.3} />
        </mesh>
        {/* Base plate sous la coque */}
        <mesh position={[0, 0.002, 0]} scale={[1, 1, 1.55]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <circleGeometry args={[0.068, 64]} />
          <meshStandardMaterial color="#1e1f22" roughness={0.8} metalness={0.0} />
        </mesh>
      </group>
    </group>
  );
}
