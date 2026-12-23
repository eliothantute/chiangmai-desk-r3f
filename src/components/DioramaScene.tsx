"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { ContactShadows, Environment, Lightformer, PerformanceMonitor, RoundedBox, useGLTF, useProgress } from "@react-three/drei";
import { Suspense, use, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import * as THREE from "three";
import { RectAreaLightUniformsLib } from "three/examples/jsm/lights/RectAreaLightUniformsLib.js";
import CameraRig from "./CameraRig";
import Effects from "./Effects";
import OptionalModel from "./OptionalModel";
import Notebook from "./Notebook";
import { KeyCard, Leaflet } from "./Props";
import ScreenSite from "./ScreenSite";
import ScreenUI from "./ScreenUI";
import { MiniFan } from "./MiniFan";
import { Mouse } from "./Mouse";
import { PocariBottle } from "./PocariBottle";
import { ToiletPaper } from "./ToiletPaper";
import { RamenBowl } from "./NoodlesBowl";
import { Ambience, Sunlight } from "./Ambience";
import { DeskLamp } from "./DeskLamp";
import { LaptopLid } from "./LaptopLid";
import { laptop } from "@/lib/laptop";
import { Squash, Wobble } from "./Reactions";
import { TABLE_TAP } from "@/lib/airflow";
import { useTap } from "@/lib/useTap";
import { deskCursor, scroll, site } from "@/lib/scroll";
import Steam from "./Steam";
import { PLACEMENT, POCARI_TARGET, TABLE_POSE } from "@/lib/cameraKeyframes";
import { normalizer } from "@/lib/tuneModel";
import { attachScreenVideo } from "@/lib/screenVideo";
import { LITE } from "@/lib/device";
import { play } from "@/lib/sound";
import { LOAD_PROGRESS, PRELOAD_MODELS, SCENE_READY, loadState } from "@/lib/loading";

// Les .glb sont téléchargés dès le HTML (script de layout.tsx → window.__glb) : leurs buffers sont versés dans le cache
// de three, que GLTFLoader consulte avant tout réseau. La scène attend ces téléchargements (<AfterPrefetch>) pour ne
// jamais relancer une requête en double. Cache vidé et coupé une fois la scène prête (Ready).
const prefetched: Promise<void> | null =
  typeof window === "undefined"
    ? null
    : Promise.all(
        PRELOAD_MODELS.map((u) =>
          ((window as { __glb?: Record<string, Promise<ArrayBuffer | null>> }).__glb?.[u] ?? Promise.resolve(null)).then((buf) => {
            if (buf) { THREE.Cache.enabled = true; THREE.Cache.add(`file:${u}`, buf); } // clé de FileLoader
          }),
        ),
      ).then(() => PRELOAD_MODELS.forEach((u) => useGLTF.preload(u)));
function AfterPrefetch({ children }: { children: ReactNode }) {
  if (prefetched) use(prefetched);
  return children;
}

// progression des téléchargements → écran de chargement (Diorama.tsx) ; jamais en arrière (le total grossit
// quand les textures embarquées des .glb s'ajoutent à la file)
function Progress() {
  const max = useRef(0);
  useEffect(() => useProgress.subscribe((st) => {
    const p = st.total ? st.loaded / st.total : 0;
    if (p <= max.current) return;
    max.current = p;
    window.dispatchEvent(new CustomEvent(LOAD_PROGRESS, { detail: p }));
  }), []);
  return null;
}

// monté avec la scène complète (même <Suspense>) : compile tous les shaders hors écran puis laisse passer quelques
// images (cuisson de l'environnement et des ombres) avant de lever l'écran de chargement → aucune saccade au lever
function Ready() {
  const { gl, scene, camera } = useThree();
  useEffect(() => {
    let alive = true;
    const done = () => {
      let n = 0;
      const f = () => {
        if (!alive) return;
        if (++n < 4) { requestAnimationFrame(f); return; }
        loadState.ready = true;
        THREE.Cache.clear(); THREE.Cache.enabled = false;
        window.dispatchEvent(new Event(SCENE_READY));
        (globalThis as { __ready?: number }).__ready = Math.round(performance.now()); // mesure (scripts de test)
      };
      requestAnimationFrame(f);
    };
    gl.compileAsync(scene, camera).then(done, done);
    return () => { alive = false; };
  }, [gl, scene, camera]);
  return null;
}

// Rendu « studio » clair (jour). Toutes les valeurs d'ambiance sont ici pour pouvoir basculer vers un futur mode « Nuit Chiang Mai ».
// La scène est en mètres réels (table 1,24 m) : les distances (fog, lumière, ombres) sont à l'échelle de la scène.
export const SCENE_CONFIG = {
  background: "#eae6df",
  fogNear: 3, // ≈ 10/24 d'une scène 3,4× plus grande, ramené à l'échelle réelle
  fogFar: 7,
  fov: 34,
  exposure: 1.05,
  ambientIntensity: 0.15,
  hemisphereIntensity: 0.9,
  dirLightIntensity: 1.8,
  envIntensity: 0.55,
  contactShadowOpacity: 0.55,
  tableColor: "#e6dfd5",
  screenGlow: 0.9, // halo de l'écran du MacBook sur la table
} as const;

// Halo de l'écran : le MacBook est la source de lumière « froide » de la scène (rebond bleu/rose sur clavier, carnet, bouteille).
// Position/normale de la dalle : voir cameraKeyframes.ts (centre ≈ (0, 0.114, -0.237), normale ≈ (0, 0.31, 0.95)).
function ScreenGlow({ lightRef }: { lightRef: React.RefObject<THREE.RectAreaLight | null> }) {
  const ref = lightRef;
  useLayoutEffect(() => {
    RectAreaLightUniformsLib.init();
  }, []);
  useLayoutEffect(() => {
    ref.current?.lookAt(0, 0.114 + 0.31, -0.237 + 0.95);
  }, []);
  return <rectAreaLight ref={ref} position={[0, 0.114, -0.232]} args={["#d9defa", SCENE_CONFIG.screenGlow, 0.27, 0.17]} />;
}

// Le composer de post-traitement met renderer.autoClear à false : ContactShadows rend alors sa carte de profondeur
// sans l'effacer, et les ombres des objets qui bougent (la souris) restent imprimées en pointillés. On réactive
// l'effacement juste pour ContactShadows (les useFrame de même priorité s'exécutent dans l'ordre de montage).
const autoClearState = { prev: false };
function AutoClear({ on }: { on: boolean }) {
  const gl = useThree((st) => st.gl);
  useFrame(() => {
    if (on) { autoClearState.prev = gl.autoClear; gl.autoClear = true; }
    else gl.autoClear = autoClearState.prev;
  });
  return null;
}

function Scene({ quality, mobile }: { quality: 0 | 1 | 2; mobile: boolean }) {
  const bowl = PLACEMENT.bowl;
  // clic sur le plateau = petit coup sur la table (la figurine et la bouteille vacillent)
  const laptopTap = useTap((e) => {
    if (deskCursor.grabbed || isScreenHit(e.object) || scroll.progress < 0.3 || site.index >= 0) return;
    e.stopPropagation();
    laptop.closed = !laptop.closed;
  });
  const tableTap = useTap((e) => {
    if (deskCursor.grabbed) return;
    window.dispatchEvent(new CustomEvent(TABLE_TAP, { detail: { x: e.point.x, z: e.point.z } }));
    play("knock");
  });
  const refs = {
    ambient: useRef<THREE.AmbientLight>(null),
    hemi: useRef<THREE.HemisphereLight>(null),
    dir: useRef<THREE.DirectionalLight>(null),
    glow: useRef<THREE.RectAreaLight>(null),
  };
  return (
    <>
      {/* fond studio doux + brouillard assorti (remplace le dôme sombre et le mur en lattes) */}
      <color attach="background" args={[SCENE_CONFIG.background]} />
      <fog attach="fog" args={[SCENE_CONFIG.background, SCENE_CONFIG.fogNear, SCENE_CONFIG.fogFar]} />

      {/* éclairage studio : ciel/sol doux + clé chaude qui porte les ombres */}
      <ambientLight ref={refs.ambient} intensity={SCENE_CONFIG.ambientIntensity} />
      <hemisphereLight ref={refs.hemi} args={["#f0f9ff", "#e7e5e4", SCENE_CONFIG.hemisphereIntensity]} />
      <directionalLight
        ref={refs.dir}
        position={[1.2, 2.1, 1.5]}
        intensity={SCENE_CONFIG.dirLightIntensity}
        color="#fff5e6"
        castShadow
        shadow-mapSize={mobile ? [1024, 1024] : [2048, 2048]}
        shadow-radius={3}
        shadow-bias={-0.0001}
        shadow-normalBias={0.002}
        shadow-camera-left={-0.9}
        shadow-camera-right={0.9}
        shadow-camera-top={0.9}
        shadow-camera-bottom={-0.9}
        shadow-camera-near={0.5}
        shadow-camera-far={5}
      />
      <ScreenGlow lightRef={refs.glow} />
      {/* soleil filtré par des palmes (ombres de feuilles qui bougent) — desktop seulement (ombres coupées en lite) */}
      {!mobile && <Sunlight />}
      {/* jour ↔ nuit (bouton de Diorama.tsx) */}
      <Ambience
        refs={refs}
        base={{ ambient: mobile ? SCENE_CONFIG.ambientIntensity : 0.05, hemi: mobile ? SCENE_CONFIG.hemisphereIntensity : SCENE_CONFIG.hemisphereIntensity * 0.5, dir: mobile ? SCENE_CONFIG.dirLightIntensity : SCENE_CONFIG.dirLightIntensity * 0.45, env: SCENE_CONFIG.envIntensity, glow: SCENE_CONFIG.screenGlow }}
      />
      <Environment resolution={mobile ? 128 : 256} frames={1} environmentIntensity={SCENE_CONFIG.envIntensity}>
        <Lightformer intensity={2} position={[0, 5, 1]} rotation-x={Math.PI / 2} scale={[10, 5, 1]} color="#ffffff" />
        <Lightformer intensity={1.5} position={[-5, 2, -2]} rotation-y={Math.PI / 2} scale={[8, 4, 1]} color="#dbeafe" />
      </Environment>

      {/* plateau : bloc arrondi propre (remplace le verre à motif qui scintillait) ; dessus à y = 0 */}
      <group position={TABLE_POSE.position} rotation={[0, TABLE_POSE.rotationY, 0]}>
        <RoundedBox args={[1.24, 0.04, 0.79 * TABLE_POSE.depthScale]} radius={0.012} smoothness={4} position={[0, -0.02, 0]} castShadow receiveShadow {...tableTap}>
          <meshStandardMaterial color={SCENE_CONFIG.tableColor} roughness={0.85} metalness={0} />
        </RoundedBox>
      </group>
      {/* MacBook : clic sur le châssis (hors écran) = fermer / ouvrir l'écran */}
      <group
        {...laptopTap}
        onPointerOver={(e) => { if (deskCursor.grabbed || isScreenHit(e.object)) return; e.stopPropagation(); document.body.style.cursor = "pointer"; }}
        onPointerOut={() => { if (!deskCursor.grabbed) document.body.style.cursor = ""; }}
      >
        <OptionalModel name="macbook" onLoad={(sc) => { normalizer("macbook")(sc); attachScreenVideo(sc); laptop.pivot = sc.getObjectByName("MacBook_LidPivot") ?? null; }} />
      </group>
      <LaptopLid />
      <ScreenUI />
      <ScreenSite />
      <KeyCard />
      <Leaflet />
      {/* carnet Campus : fermé, s'ouvre au clic (couverture sur charnière) */}
      <Notebook />
      {/* bouteille Pocari procédurale, étiquette tournée vers la caméra de la photo */}
      <Wobble position={POCARI_TARGET} gain={0.6}>
        <PocariBottle position={[0, 0, 0]} rotation={[0, 0.22, 0]} /> {/* ≈ 12,5° : étiquette face aux caméras de la vue d’ensemble */}
      </Wobble>
      <ToiletPaper />
      <group position={bowl.position} rotation={[0, bowl.rotationY, 0]} scale={bowl.scale ?? 1}>
        {/* bol blanc procédural garni du contenu du ramen Sketchfab (noodles_bowl_sf.glb) + baguettes */}
        <group position={[-0.049, 0, 0]}>
          <RamenBowl />
        </group>
        {/* vapeur : naît au-dessus du rebord (0,085) pour ne pas voiler le bouillon */}
        <group position={[-0.049, 0.09, 0]}>
          <Steam count={16} radius={0.04} height={0.12} intensity={0.32} />
        </group>
      </group>
      <group position={PLACEMENT.bag.position} rotation={[0, PLACEMENT.bag.rotationY, 0]} scale={PLACEMENT.bag.scale ?? 1}>
        {/* clic : le paquet s'écrase et rebondit */}
        <Squash>
          <OptionalModel name="lays_bag" onLoad={normalizer("food")} />
        </Squash>
      </group>
      {/* souris procédurale interactive : axe long orienté comme sur la photo (boutons vers l'arrière) */}
      {/* lampe de bureau articulée : éclaire la scène la nuit, clic = allumer / éteindre */}
      <DeskLamp shadows={!mobile} />
      <MiniFan />
      <Mouse position={PLACEMENT.mouse.position} rotation={[0, PLACEMENT.mouse.rotationY - Math.PI / 2, 0]} />
      {/* figurine : vacille quand on tapote la table */}
      <Wobble position={PLACEMENT.figurine.position} gain={1.3}>
        <OptionalModel name="mini_figurine" rotationY={PLACEMENT.figurine.rotationY} onLoad={normalizer("figurine")} placeholder={{ size: [0.035, 0.045, 0.035], color: "#c9a27a" }} />
      </Wobble>

      {/* ombres de contact douces sous chaque objet (en plus de l'ombre portée de la clé) */}
      <AutoClear on />
      <ContactShadows position={[0, 0.002, 0]} scale={3.5} far={0.4} blur={1.8} opacity={SCENE_CONFIG.contactShadowOpacity} color="#1e1b18" resolution={mobile ? 512 : 1024} />
      <AutoClear on={false} />

      <CameraRig />
      {/* lite : aucun post-traitement (cibles de rendu plein écran) ; le tone mapping ACES du renderer suffit */}
      {!mobile && <Effects quality={quality} />}
    </>
  );
}

const MOBILE = LITE;
// la dalle et son cadre restent à ScreenUI (liste des projets) : ils ne ferment pas l'ordinateur
const isScreenHit = (o: THREE.Object3D) => o.name === "MacBook_Screen" || o.name === "MacBook_Bezel"; // mobile / tablette (voir src/lib/device.ts)

// Mode lite : retire les normal maps des modèles IA au fil des chargements (les .glb arrivent de façon asynchrone).
// NB : on ne réduit PAS les textures ici — une texture déjà envoyée au GPU garde sa taille d'allocation (texStorage) :
// une image plus petite ré-uploadée n'en remplit qu'un coin (écran « en double », tout brouillé).
function LiteTextures() {
  const scene = useThree((st) => st.scene);
  const done = useRef(new WeakSet<object>());
  const frame = useRef(0);
  useFrame(() => {
    // toutes les 15 images pendant ~30 s (le temps que tous les .glb soient chargés)
    if (frame.current++ % 15 !== 0 || frame.current > 1800) return;
    scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      for (const m of (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) as THREE.MeshStandardMaterial[]) {
        if (done.current.has(m)) continue;
        done.current.add(m);
        if (m.normalMap && m.name.startsWith("tripo")) { m.normalMap = null; m.needsUpdate = true; }
      }
    });
  });
  return null;
}

export default function DioramaScene() {
  // ?q=0|1|2 force un niveau de qualité (debug / comparaison)
  const [quality, setQuality] = useState<0 | 1 | 2>(() => {
    const forced = new URLSearchParams(location.search).get("q");
    if (forced === "0" || forced === "1" || forced === "2") return Number(forced) as 0 | 1 | 2;
    return MOBILE ? 0 : 2;
  });
  // contexte WebGL perdu (mémoire GPU saturée sur mobile) : message + rechargement plutôt qu'un écran vide
  const [lost, setLost] = useState(false);
  if (lost)
    return (
      <div className="flex h-full items-center justify-center p-8 text-center font-mono text-xs uppercase tracking-wider text-zinc-700">
        <button onClick={() => location.reload()}>La scène 3D a été interrompue par le navigateur — toucher pour recharger</button>
      </div>
    );
  return (
    <Canvas
      shadows={LITE ? false : "percentage"} // lite : ombres de contact seulement
      dpr={[1, 2]} // mobile en lite : sans post-traitement, on peut rendre en vraie résolution 2× (net) ; DPR 3 plafonné
      gl={{ antialias: true, powerPreference: "high-performance", toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: SCENE_CONFIG.exposure }}
      onCreated={({ gl, scene }) => {
        gl.domElement.addEventListener("webglcontextlost", (e) => { e.preventDefault(); setLost(true); });
        if (process.env.NODE_ENV !== "production") (globalThis as { __three?: unknown }).__three = { gl, scene }; // inspection mémoire (dev)
      }}
      camera={{ fov: SCENE_CONFIG.fov, near: 0.02, far: 10, position: [0, 0.2, 0.09] }} // position réelle : CameraRig (scroll)
    >
      <PerformanceMonitor flipflops={3} onDecline={() => setQuality((q) => (Math.max(0, q - 1) as 0 | 1 | 2))} />
      <Progress />
      <Suspense fallback={null}>
        <AfterPrefetch>
          <Scene quality={quality} mobile={MOBILE} />
          <Ready />
        </AfterPrefetch>
      </Suspense>
      {LITE && <LiteTextures />}
    </Canvas>
  );
}
