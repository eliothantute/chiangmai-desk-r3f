"use client";

import { useFrame } from "@react-three/fiber";
import { useCallback, useMemo } from "react";
import * as THREE from "three";
import OptionalModel from "./OptionalModel";
import { normalizer } from "@/lib/tuneModel";

// Bol de nouilles procédural, style « low poly réaliste / studio » (aucune texture) — remplace noodles_bowl.glb.
// Mêmes dimensions que l'ancien bol : Ø ≈ 17 cm au rebord, 8,5 cm de haut, posé à y = 0, centré à l'origine du composant.
// Les valeurs du brief (nouilles de rayon 0,012…) sont ramenées à l'échelle réelle de la scène (mètres) : nouilles Ø 6 mm.
const RIM_Y = 0.0845;
const BROTH_Y = 0.062;

// profil (rayon, hauteur) d'un bol épais : pied annulaire → paroi → rebord arrondi → paroi intérieure → fond
const PROFILE: [number, number][] = [
  [0.0, 0.004], [0.03, 0.004], [0.033, 0.0], [0.037, 0.0], [0.038, 0.006],
  [0.05, 0.012], [0.065, 0.025], [0.077, 0.045], [0.084, 0.065], [0.087, 0.08],
  [0.0868, 0.0835], [0.0852, 0.0849], [0.0833, 0.0836],
  [0.081, 0.08], [0.078, 0.064], [0.071, 0.045], [0.058, 0.027], [0.042, 0.016], [0.0, 0.013],
];

const rng = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

function useNoodles(count = 10) {
  return useMemo(() => {
    const r = rng(42);
    const geos: THREE.TubeGeometry[] = [];
    for (let n = 0; n < count; n++) {
      // une nouille = boucle ondulée qui traverse le bol, posée sur le bouillon et qui en émerge par endroits
      const pts: THREE.Vector3[] = [];
      const a0 = r() * Math.PI * 2, turns = 0.8 + r() * 0.9, rad = 0.025 + r() * 0.035;
      const N = 14;
      for (let i = 0; i < N; i++) {
        const t = i / (N - 1);
        const a = a0 + t * turns * Math.PI * 2;
        const rr = Math.min(0.068, rad + Math.sin(t * Math.PI * 3 + n) * 0.012 + (r() - 0.5) * 0.008);
        const y = BROTH_Y + 0.002 + Math.max(0, Math.sin(t * Math.PI * (2 + (n % 3)) + n)) * 0.009 + r() * 0.002;
        pts.push(new THREE.Vector3(Math.cos(a) * rr, y, Math.sin(a) * rr));
      }
      geos.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 64, 0.003, 6, false));
    }
    return geos;
  }, [count]);
}

// baguette posée sur le rebord : d'un point dans les nouilles vers l'extérieur du bol
function Chopstick({ from, to, color }: { from: [number, number, number]; to: [number, number, number]; color: string }) {
  const { pos, quat, len } = useMemo(() => {
    const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to);
    const dir = b.clone().sub(a);
    const len = dir.length();
    const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    return { pos: a.clone().add(b).multiplyScalar(0.5), quat, len };
  }, [from, to]);
  return (
    <mesh position={pos} quaternion={quat} castShadow receiveShadow>
      {/* effilée : pointe (bas du cylindre, côté bol) plus fine que le manche */}
      <cylinderGeometry args={[0.0034, 0.0017, len, 10]} />
      {/* laque : couleur profonde + vernis brillant */}
      <meshPhysicalMaterial color={color} roughness={0.4} metalness={0} clearcoat={1} clearcoatRoughness={0.08} />
    </mesh>
  );
}

// ——— Contenu du ramen Sketchfab (noodles_bowl_sf.glb) posé dans le bol blanc ———
// Le .glb est d'un seul tenant (bol rouge + contenu). On ne garde que les triangles au-dessus de la paroi
// (y > CUT_Y) et à l'intérieur du rebord (r < CUT_R) — mesures du modèle optimisé : rebord y ≈ 0,097, r ≈ 0,09.
const CUT_Y = 0.086, CUT_R = 0.0832; // au-delà : paroi intérieure grise du bol d’origine (anneau visible au-dessus du bouillon)
// puis on le met à l'échelle du bol blanc (paroi intérieure r ≈ 0,079 au niveau du bouillon) et on l'abaisse :
// la surface du bouillon du ramen (y ≈ 0,09) arrive à y ≈ 0,069 dans le bol blanc.
// rotation : bouillon dégagé du côté des baguettes (+x), chashu et œufs de l'autre côté
const CONTENT_SCALE = 0.91, CONTENT_Y = -0.0135, CONTENT_ROT = 2.4 + Math.PI;

function keepContent(root: THREE.Object3D) {
  root.updateMatrixWorld(true);
  const toRoot = new THREE.Matrix4(), inv = new THREE.Matrix4().copy(root.matrixWorld).invert(), v = new THREE.Vector3();
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const g = mesh.geometry, pos = g.attributes.position;
    toRoot.multiplyMatrices(inv, mesh.matrixWorld);
    const ok = new Uint8Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(toRoot);
      ok[i] = v.y > CUT_Y && Math.hypot(v.x, v.z) < CUT_R ? 1 : 0;
    }
    const src = g.index ? Array.from(g.index.array) : Array.from({ length: pos.count }, (_, i) => i);
    const kept: number[] = [];
    for (let t = 0; t < src.length; t += 3)
      if (ok[src[t]] && ok[src[t + 1]] && ok[src[t + 2]]) kept.push(src[t], src[t + 1], src[t + 2]);
    g.setIndex(kept);
  });
}

// ——— Bouillon tantanmen : crème de sésame orange + huile pimentée (rāyu) ———
// Le découpage du modèle retire sa surface de bouillon (sous CUT_Y) : le bouillon est donc un disque plat à nous,
// sous les garnitures, avec un shader dédié : base miso-tonkotsu crémeuse (légères marbrures), flaques et gouttes
// d'huile rouge (Voronoï) avec liseré clair, huile accumulée contre la paroi, paillettes de piment ; vernis (clearcoat)
// très lisse pour l'aspect luisant, rugosité plus faible sur l'huile. L'huile dérive très lentement (uTime).
const BROTH_R = 0.0795, RAMEN_BROTH_Y = 0.067;
const brothUniforms = {
  uTime: { value: 0 },
  // empreinte des garnitures dans le bouillon (calculée au chargement du ramen, voir contactMap) : noir = rien
  uContact: { value: new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1) as THREE.Texture },
};
brothUniforms.uContact.value.needsUpdate = true;
const broth = { mesh: null as THREE.Mesh | null };

const BROTH_GLSL = /* glsl */ `
uniform float uTime;
uniform sampler2D uContact;
varying vec2 vBroth;
float bh21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float bnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(bh21(i), bh21(i + vec2(1, 0)), f.x), mix(bh21(i + vec2(0, 1)), bh21(i + 1.), f.x), f.y); }
float bfbm(vec2 p){ return 0.55 * bnoise(p) + 0.3 * bnoise(p * 2.1 + 5.2) + 0.15 * bnoise(p * 4.3 + 1.3); }
// gouttes rondes sur une grille de Voronoï : (couverture, liseré)
vec2 bdrops(vec2 p, float dens){
  vec2 i = floor(p), f = fract(p); float cov = 0., rim = 0.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(x, y), c = i + g;
    if (bh21(c + 7.1) > dens) continue;
    vec2 o = vec2(bh21(c), bh21(c + 1.7)) * 0.8 + 0.1;
    float r = mix(0.14, 0.42, bh21(c + 3.3));
    float d = length(g + o - f);
    float cv = 1. - smoothstep(r - 0.04, r, d);
    cov = max(cov, cv);
    rim = max(rim, smoothstep(r - 0.12, r - 0.02, d) * cv);
  }
  return vec2(cov, rim);
}
`;

function brothMaterial() {
  const m = new THREE.MeshPhysicalMaterial({ color: "#ffffff", roughness: 0.2, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.3 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, brothUniforms);
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vBroth;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvBroth = position.xy;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\n" + BROTH_GLSL)
      .replace(
        "#include <map_fragment>",
        /* glsl */ `#include <map_fragment>
        vec2 q = vBroth + 0.0012 * vec2(sin(uTime * 0.11), cos(uTime * 0.09));
        float rr = length(vBroth) / ${BROTH_R.toFixed(4)};
        // base tantanmen : bouillon crémeux au sésame (pâte de sésame + lait de soja), orange chaud, émulsion marbrée
        vec3 lin0 = vec3(0.55, 0.16, 0.035), lin1 = vec3(0.74, 0.30, 0.085), cream = vec3(0.86, 0.50, 0.20);
        float m1 = bfbm(q * 55.);
        vec3 broth = mix(lin0, lin1, smoothstep(0.2, 0.85, m1));
        broth = mix(broth, cream, smoothstep(0.62, 0.85, bfbm(q * 95. + 9.)) * 0.55); // volutes crémeuses
        // rāyu : larges nappes d'huile pimentée rouge + gouttes, anneau épais contre la paroi
        float pools = smoothstep(0.46, 0.62, bfbm(q * 34. + 3.));
        vec2 d1 = bdrops(q * 110., 0.38);
        vec2 d2 = bdrops(q * 260. + 3.7, 0.16);
        float edge = smoothstep(0.8, 0.98, rr) * (0.65 + 0.35 * bnoise(q * 260.));
        float oil = clamp(max(max(pools, edge), max(d1.x, d2.x * 0.85)), 0., 1.);
        float rim = max(d1.y, d2.y);
        vec3 oilCol = mix(vec3(0.42, 0.04, 0.008), vec3(0.72, 0.10, 0.012), bnoise(q * 180.));
        oilCol += rim * vec3(0.35, 0.12, 0.02); // liseré lumineux des gouttes
        // flocons de piment (sombres) dans l'huile, sésame moulu (clair) dans le bouillon
        oilCol = mix(oilCol, vec3(0.16, 0.012, 0.006), step(0.978, bh21(floor(q * 1500.))) * oil);
        broth = mix(broth, vec3(0.80, 0.62, 0.38), step(0.988, bh21(floor(q * 1100.) + 4.)) * 0.7);
        broth = mix(broth, vec3(0.30, 0.18, 0.08), step(0.99, bh21(floor(q * 1300.) + 8.)) * 0.7); // sésame grillé
        // garnitures : l'huile se rassemble en liseré autour de chacune, ombre de contact là où elles trempent
        float ct = texture2D(uContact, vBroth / ${(2 * BROTH_R).toFixed(4)} + 0.5).r;
        float ring = smoothstep(0.06, 0.22, ct) * (1. - smoothstep(0.4, 0.75, ct));
        oil = max(oil, ring * 0.9);
        diffuseColor.rgb = mix(broth, oilCol, oil * 0.88) * mix(1., 0.45, smoothstep(0.3, 0.85, ct));
        float gOil = oil;`
      )
      .replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>
        roughnessFactor = mix(0.28, 0.035, gOil); // crème satinée, huile miroir`
      );
  };
  m.customProgramCacheKey = () => "ramen-broth";
  return m;
}

function Broth() {
  const mat = useMemo(brothMaterial, []);
  useFrame((st) => { brothUniforms.uTime.value = st.clock.elapsedTime; });
  return (
    <mesh ref={(m) => { broth.mesh = m; }} position={[0, RAMEN_BROTH_Y, 0]} rotation={[-Math.PI / 2, 0, 0]} material={mat} receiveShadow>
      <circleGeometry args={[BROTH_R, 64]} />
    </mesh>
  );
}

// Matériau des garnitures : brillant « mouillé » (tare, bouillon) via un vernis léger
// et jaune d'œuf (que l'ACES poussait au rouge vif) ramené à un ambre orangé crédible.
function foodMaterial(src: THREE.MeshStandardMaterial) {
  if (src.map) src.map.anisotropy = 8;
  const m = new THREE.MeshPhysicalMaterial({
    name: src.name, map: src.map, normalMap: src.normalMap, normalScale: src.normalScale,
    metalness: 0, roughness: 0.45, clearcoat: 0.2, clearcoatRoughness: 0.14, envMapIntensity: 0.6, // vernis léger : brillance sans voile blanc
  });
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", /* glsl */ `#include <common>
        vec3 fHsv(vec3 c){ vec4 K = vec4(0., -1./3., 2./3., -1.); vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
          vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r)); float d = q.x - min(q.w, q.y);
          return vec3(abs(q.z + (q.w - q.y) / (6. * d + 1e-4)), d / (q.x + 1e-4), q.x); } // 1e-4 : 1e-10 vaut 0 en mediump → NaN sur les pixels noirs
        vec3 fRgb(vec3 c){ vec3 p = abs(fract(c.xxx + vec3(1., 2./3., 1./3.)) * 6. - 3.); return c.z * mix(vec3(1.), clamp(p - 1., 0., 1.), c.y); }`)
      .replace("#include <map_fragment>", /* glsl */ `#include <map_fragment>
        {
          vec3 sc = pow(max(diffuseColor.rgb, 0.), vec3(1. / 2.2)), h = fHsv(sc);
          // jaune d'œuf : orange-rouge pur dans la texture (teinte 0,02–0,06, saturation ≈ 1) que l'ACES pousse au rouge →
          // ramené vers l'ambre ; les nouilles / le chashu (teinte ≈ 0,08–0,09) et le rose du naruto ne sont pas touchés
          float yolk = smoothstep(0.88, 0.95, h.y) * smoothstep(0.012, 0.024, h.x) * (1. - smoothstep(0.058, 0.07, h.x))
            * smoothstep(0.54, 0.6, h.z); // la croûte du chashu a la même teinte mais elle est plus sombre
          vec3 hy = vec3(mix(h.x, 0.072, yolk), h.y * mix(1., 0.9, yolk), h.z * mix(1., 1.25, yolk));
          diffuseColor.rgb = pow(clamp(fRgb(vec3(fract(hy.x), clamp(hy.yz, 0., 1.))), 0., 1.), vec3(2.2));
        }`);
  };
  m.customProgramCacheKey = () => "ramen-food";
  return m;
}

// Empreinte des garnitures dans le bouillon : les sommets du ramen proches de la surface sont projetés sur le disque
// du bouillon et « tamponnés » dans une petite texture floutée (ombre de contact + liseré d'huile dans le shader).
function contactMap(sc: THREE.Object3D) {
  const disc = broth.mesh;
  if (!disc) return;
  sc.updateWorldMatrix(true, true);
  disc.updateWorldMatrix(true, false);
  const toDisc = new THREE.Matrix4().copy(disc.matrixWorld).invert(), m = new THREE.Matrix4(), v = new THREE.Vector3();
  const S = 256, R = BROTH_R;
  const c = document.createElement("canvas"); c.width = c.height = S;
  const g = c.getContext("2d")!;
  g.fillStyle = "#000"; g.fillRect(0, 0, S, S);
  g.fillStyle = "rgba(255,255,255,0.22)";
  sc.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry.index) return;
    m.multiplyMatrices(toDisc, mesh.matrixWorld);
    const pos = mesh.geometry.attributes.position, idx = mesh.geometry.index.array, used = new Uint8Array(pos.count);
    for (let i = 0; i < idx.length; i++) used[idx[i]] = 1; // seulement les triangles gardés par keepContent
    for (let i = 0; i < pos.count; i++) {
      if (!used[i]) continue;
      v.fromBufferAttribute(pos, i).applyMatrix4(m); // repère du disque : xy = surface, z = hauteur au-dessus
      if (v.z < -0.004 || v.z > 0.007) continue;
      const px = (v.x / (2 * R) + 0.5) * S, py = (1 - (v.y / (2 * R) + 0.5)) * S;
      g.beginPath(); g.arc(px, py, 2.2, 0, Math.PI * 2); g.fill();
    }
  });
  const out = document.createElement("canvas"); out.width = out.height = S;
  const og = out.getContext("2d")!;
  og.filter = "blur(4px)"; og.drawImage(c, 0, 0);
  const t = new THREE.CanvasTexture(out);
  brothUniforms.uContact.value.dispose();
  brothUniforms.uContact.value = t;
}

function RamenContent() {
  const onLoad = useCallback((sc: THREE.Group) => {
    keepContent(sc);
    normalizer("food")(sc);
    sc.traverse((o) => {
      const mesh = o as THREE.Mesh;
      const m = mesh.material as THREE.MeshStandardMaterial | undefined;
      if (!mesh.isMesh || !m?.isMeshStandardMaterial) return;
      mesh.material = foodMaterial(m);
    });
    contactMap(sc);
  }, []);
  return (
    <group position={[0, CONTENT_Y, 0]} rotation={[0, CONTENT_ROT, 0]} scale={CONTENT_SCALE}>
      <OptionalModel name="noodles_bowl_sf" onLoad={onLoad} />
    </group>
  );
}

// baguettes posées sur le rebord (côté +x), pointes plantées dans les nouilles
export function Chopsticks() {
  return (
    <>
      {/* pointes ≈ 6 mm sous la surface du bouillon (y ≈ 0,069), appui sur le rebord (y 0,085) */}
      <Chopstick from={[0.0, 0.063, 0.014]} to={[0.2, 0.121, 0.03]} color="#991b1b" />
      <Chopstick from={[0.006, 0.062, -0.004]} to={[0.2, 0.119, 0.01]} color="#991b1b" />
    </>
  );
}

// bol procédural + contenu du ramen Sketchfab + baguettes
// Céramique « tenmoku » artisanale : glaçure noir-brun profonde et brillante qui s'amincit en rouille sur le rebord et
// coule en fines stries « fourrure de lièvre » le long de la paroi, pied annulaire en grès brut mat. Le noir fait
// ressortir le bouillon et répond au MacBook et à la souris. Textures canvas plaquées sur les UV du tour (u = tour,
// v = profil : v = 0 au pied, v = 1 au centre du fond intérieur).
const FOOT_V = 4.5 / (PROFILE.length - 1); // les 5 premiers points du profil = pied
const RIM_V0 = 9 / (PROFILE.length - 1), RIM_V1 = 13 / (PROFILE.length - 1);
const LIP_V = 11 / (PROFILE.length - 1); // sommet de la lèvre
function useCeramicMaps() {
  return useMemo(() => {
    const W = 2048, H = 512;
    const mk = () => { const c = document.createElement("canvas"); c.width = W; c.height = H; return [c, c.getContext("2d")!] as const; };
    const yOf = (v: number) => H * (1 - v); // CanvasTexture : flipY → v = 0 en bas
    const r = rng(17);
    const [cc, g] = mk();
    // fond : glaçure noir-brun, très légère variation d'épaisseur (bandes douces autour du bol)
    g.fillStyle = "#17120f"; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 60; i++) {
      const x = r() * W, w = 40 + r() * 160;
      const gr = g.createLinearGradient(x - w, 0, x + w, 0);
      gr.addColorStop(0, "rgba(60,38,24,0)"); gr.addColorStop(0.5, `rgba(60,38,24,${0.08 + r() * 0.12})`); gr.addColorStop(1, "rgba(60,38,24,0)");
      g.fillStyle = gr; g.fillRect(x - w, yOf(RIM_V1), 2 * w, yOf(FOOT_V) - yOf(RIM_V1));
    }
    // fourrure de lièvre : stries fines qui partent du rebord et coulent vers le pied (dehors) / vers le fond (dedans)
    const streak = (x: number, v0: number, v1: number, col: string, a: number, w: number) => {
      const y0 = yOf(v0), y1 = yOf(v1);
      const gr = g.createLinearGradient(0, y0, 0, y1);
      gr.addColorStop(0, `rgba(${col},${a})`); gr.addColorStop(1, `rgba(${col},0)`);
      g.strokeStyle = gr; g.lineWidth = w;
      g.beginPath(); g.moveTo(x, y0);
      const n = 8; let xx = x;
      for (let k = 1; k <= n; k++) { xx += (r() - 0.5) * 1.6; g.lineTo(xx, y0 + (y1 - y0) * (k / n)); }
      g.stroke();
    };
    // voile brun sous le rebord (la glaçure y est plus mince), qui se perd dans le noir vers le pied
    const wash = g.createLinearGradient(0, yOf(RIM_V0 + 0.02), 0, yOf(RIM_V0 - 0.12));
    wash.addColorStop(0, "rgba(92,48,22,0.55)"); wash.addColorStop(1, "rgba(92,48,22,0)");
    g.fillStyle = wash; g.fillRect(0, yOf(RIM_V0 + 0.02), W, yOf(RIM_V0 - 0.12) - yOf(RIM_V0 + 0.02));
    for (let i = 0; i < 3200; i++) {
      const x = r() * W, len = Math.pow(r(), 3.2); // surtout courtes : quelques longues coulures seulement
      const col = r() < 0.55 ? "128,70,34" : r() < 0.6 ? "168,104,56" : "84,52,32";
      streak(x, RIM_V0 + 0.03, RIM_V0 + 0.03 - (0.03 + len * (RIM_V0 - FOOT_V - 0.05)), col, 0.12 + r() * 0.3, 0.5 + r() * 0.9); // dehors
      if (r() < 0.4) streak(x, RIM_V1 - 0.02, RIM_V1 - 0.02 + 0.02 + len * 0.1, col, 0.1 + r() * 0.25, 0.5 + r() * 0.9);        // dedans
    }
    // lèvre : la glaçure s'amincit → rouille/ambre, plus clair au sommet, bord légèrement irrégulier
    for (let x = 0; x < W; x += 2) {
      const wob = (Math.sin(x * 0.013) + Math.sin(x * 0.041 + 1.3)) * 0.008 + (r() - 0.5) * 0.006;
      const v0 = RIM_V0 + 0.02 + wob, v1 = RIM_V1 - 0.01 - wob;
      const gr = g.createLinearGradient(0, yOf(v0), 0, yOf(v1));
      gr.addColorStop(0, "rgba(120,58,22,0)");
      gr.addColorStop(0.3, "rgba(128,62,24,0.85)");
      gr.addColorStop((LIP_V - v0) / (v1 - v0), "rgba(176,104,52,1)");
      gr.addColorStop(0.8, "rgba(120,58,22,0.8)");
      gr.addColorStop(1, "rgba(120,58,22,0)");
      g.fillStyle = gr; g.fillRect(x, yOf(v1), 2, yOf(v0) - yOf(v1));
    }
    // reflets cristallins discrets dans la glaçure (petites taches bleu-gris « oil spot »)
    for (let i = 0; i < 900; i++) {
      const v = FOOT_V + 0.03 + r() * (RIM_V0 - FOOT_V - 0.03);
      g.fillStyle = `rgba(150,140,130,${0.05 + r() * 0.12})`;
      g.beginPath(); g.arc(r() * W, yOf(v), 0.6 + r() * 1.2, 0, Math.PI * 2); g.fill();
    }
    // pied : grès brut chaud, chamotte, et bourrelet de glaçure figée juste au-dessus (bord irrégulier)
    g.fillStyle = "#9a7a5c"; g.fillRect(0, yOf(FOOT_V), W, H - yOf(FOOT_V));
    for (let i = 0; i < 9000; i++) { g.fillStyle = r() < 0.5 ? `rgba(70,50,36,${0.15 + r() * 0.3})` : `rgba(200,175,140,${0.1 + r() * 0.25})`; g.fillRect(r() * W, yOf(FOOT_V) + r() * (H - yOf(FOOT_V)), 1.5, 1.5); }
    const drip: number[] = [];
    for (let x = 0; x < W; x += 2) {
      const h = 2 + Math.abs(Math.sin(x * 0.021)) * 6 + Math.max(0, Math.sin(x * 0.007 + 2)) * 8 + r() * 3;
      drip.push(h);
      g.fillStyle = "#120d0a"; g.fillRect(x, yOf(FOOT_V) - 2, 2, h);
      g.fillStyle = "rgba(90,52,30,0.9)"; g.fillRect(x, yOf(FOOT_V) - 2 + h - 2, 2, 2); // la glaçure épaissie roussit au bord
    }
    // masque glaçure (blanc) / grès (noir) → clearcoatMap ; rugosité : glaçure 0,22, rouille du rebord 0,35, grès 0,9
    const [mc, mg] = mk();
    mg.fillStyle = "#fff"; mg.fillRect(0, 0, W, H);
    mg.fillStyle = "#000";
    drip.forEach((h, i) => mg.fillRect(i * 2, yOf(FOOT_V) - 2 + h, 2, H));
    const [rc, rg] = mk();
    rg.fillStyle = "rgb(56,56,56)"; rg.fillRect(0, 0, W, H);
    rg.fillStyle = "rgb(90,90,90)"; rg.fillRect(0, yOf(RIM_V1), W, yOf(RIM_V0) - yOf(RIM_V1));
    rg.fillStyle = "rgb(230,230,230)";
    drip.forEach((h, i) => rg.fillRect(i * 2, yOf(FOOT_V) - 2 + h, 2, H));
    const tex = (c: HTMLCanvasElement, srgb: boolean) => {
      const t = new THREE.CanvasTexture(c);
      t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8;
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      return t;
    };
    return { map: tex(cc, true), clearcoatMap: tex(mc, false), roughnessMap: tex(rc, false) };
  }, []);
}

export function RamenBowl() {
  const lathe = useMemo(() => PROFILE.map(([x, y]) => new THREE.Vector2(x, y)), []);
  const ceramic = useCeramicMaps();
  return (
    <group>
      <mesh castShadow receiveShadow>
        <latheGeometry args={[lathe, 96]} />
        <meshPhysicalMaterial
          map={ceramic.map}
          roughnessMap={ceramic.roughnessMap}
          roughness={1}
          clearcoat={1}
          clearcoatMap={ceramic.clearcoatMap}
          clearcoatRoughness={0.05}
          metalness={0}
          envMapIntensity={2.2}
          side={THREE.DoubleSide}
        />
      </mesh>
      <Broth />
      <RamenContent />
      <Chopsticks />
    </group>
  );
}

export default function NoodlesBowl() {
  const lathe = useMemo(() => PROFILE.map(([x, y]) => new THREE.Vector2(x, y)), []);
  const noodles = useNoodles(10);
  return (
    <group>
      {/* bol en céramique crème + liseré anthracite sur le rebord */}
      <mesh castShadow receiveShadow>
        <latheGeometry args={[lathe, 32]} />
        <meshStandardMaterial color="#f3efe6" roughness={0.65} metalness={0} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, RIM_Y, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.0851, 0.0011, 6, 48]} />
        <meshStandardMaterial color="#2b2d31" roughness={0.5} metalness={0} />
      </mesh>

      {/* bouillon */}
      <mesh position={[0, BROTH_Y, 0]} receiveShadow>
        <cylinderGeometry args={[0.0772, 0.0772, 0.002, 32]} />
        <meshStandardMaterial color="#c87d4b" roughness={0.25} metalness={0} />
      </mesh>

      {/* nouilles */}
      {noodles.map((g, i) => (
        <mesh key={i} geometry={g} castShadow receiveShadow>
          <meshStandardMaterial color="#f4d58d" roughness={0.72} metalness={0} />
        </mesh>
      ))}

      {/* toppings : 2 demi-œufs, ciboulette */}
      {[[-0.03, 0.022, 0.4], [-0.012, 0.042, -0.3]].map(([x, z, ry], i) => (
        <group key={i} position={[x, BROTH_Y + 0.004, z]} rotation={[0, ry, 0.12]}>
          <mesh castShadow receiveShadow>
            <cylinderGeometry args={[0.016, 0.017, 0.007, 20]} />
            <meshStandardMaterial color="#faf8f5" roughness={0.5} metalness={0} />
          </mesh>
          <mesh position={[0, 0.0035, 0]} scale={[1, 0.45, 1]}>
            <sphereGeometry args={[0.0095, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshStandardMaterial color="#f59e0b" roughness={0.4} metalness={0} />
          </mesh>
        </group>
      ))}
      {[[0.025, -0.02], [0.034, -0.008], [0.018, -0.032], [-0.04, -0.025]].map(([x, z], i) => (
        <mesh key={i} position={[x, BROTH_Y + 0.0095, z]} rotation={[Math.PI / 2 + (i % 2) * 0.3, 0, i]}>
          <torusGeometry args={[0.0042, 0.0013, 6, 14]} />
          <meshStandardMaterial color="#4d7c0f" roughness={0.8} metalness={0} />
        </mesh>
      ))}

      {/* baguettes laquées posées en diagonale sur le rebord, vers l'extérieur (+x) */}
      <Chopstick from={[-0.025, 0.07, 0.004]} to={[0.2, 0.113, 0.02]} color="#991b1b" />
      <Chopstick from={[-0.02, 0.069, -0.01]} to={[0.2, 0.11, -0.004]} color="#991b1b" />
    </group>
  );
}
