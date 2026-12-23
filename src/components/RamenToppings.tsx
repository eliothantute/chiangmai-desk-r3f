"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

// Garniture de tantanmen 100 % procédurale (géométrie + textures canvas) : même netteté et même éclairage que le bol,
// aucun asset à télécharger. Repère du bol : centre (0, 0), surface du bouillon à y = BY, paroi intérieure r ≈ 0,079.
// +x = côté baguettes (vers le paquet de chips), +z = face à la caméra de la vue d'ensemble.
export const BY = 0.067;

const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const rng = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

function canvasTex(size: number, draw: (g: CanvasRenderingContext2D, s: number) => void, srgb = true, h = size) {
  const c = document.createElement("canvas");
  c.width = size; c.height = h;
  draw(c.getContext("2d")!, size);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// ——— ingrédients posés sur le bouillon : (x, z, rayon d'ombre) — partagés avec le shader du bouillon (ombre de
// contact + huile qui s'accumule au bord de chaque ingrédient)
export const CONTACTS: [number, number, number][] = [
  [-0.04, 0.004, 0.026], [-0.03, 0.03, 0.022], // chashu
  [0.017, 0.046, 0.017], [0.043, 0.024, 0.017], // œufs
  [0.004, -0.02, 0.021], // porc haché
  [0.047, -0.03, 0.018], // pak choï
  [-0.016, 0.052, 0.012], // naruto
  [-0.012, -0.058, 0.02], // nori
  [0.03, -0.052, 0.01], // menma
];

// ——— nouilles ondulées (chijire) ———
function useNoodleGeometry() {
  return useMemo(() => {
    const r = rng(7);
    const geos: THREE.BufferGeometry[] = [];
    for (let n = 0; n < 30; n++) {
      // brins qui serpentent dans le bouillon et en émergent par arcs (le bouillon opaque masque les parties immergées)
      const a0 = r() * Math.PI * 2, span = 0.5 + r() * 0.9, rad = 0.015 + r() * 0.05;
      const pts: THREE.Vector3[] = [];
      const N = 40;
      for (let i = 0; i < N; i++) {
        const t = i / (N - 1);
        const a = a0 + (t - 0.5) * span * Math.PI;
        let rr = rad + Math.sin(t * 7 + n) * 0.008;
        rr = Math.min(rr, 0.074);
        const crimp = Math.sin(t * 46 + n * 1.7) * 0.0013; // ondulation serrée des nouilles de ramen
        const x = Math.cos(a) * (rr + crimp), z = Math.sin(a) * (rr + crimp);
        const y = BY - 0.0022 + Math.max(0, Math.sin(t * Math.PI * (2 + (n % 3)) + n * 0.9)) * 0.0042 + Math.sin(t * 52 + n) * 0.0004;
        pts.push(new THREE.Vector3(x, y, z));
      }
      geos.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 160, 0.00115, 5, false));
    }
    const g = mergeGeometries(geos)!;
    geos.forEach((x) => x.dispose());
    return g;
  }, []);
}

// ——— chashu : tranche de poitrine roulée (spirale de gras, croûte caramélisée), légèrement bombée ———
function useChashu() {
  return useMemo(() => {
    // coupe d'une poitrine roulée : bandes en spirale de maigre (rose-brun) et de gras (crème translucide), d'épaisseur
    // irrégulière, croûte caramélisée au tare sur le pourtour — calculée pixel par pixel
    const cap = canvasTex(512, (g, s) => {
      const img = g.createImageData(s, s), d = img.data, c = s / 2, r = rng(3);
      const n2 = (x: number, y: number) => Math.sin(x * 0.045 + Math.sin(y * 0.03) * 2) * 0.5 + Math.sin(y * 0.06 + x * 0.02) * 0.5;
      const grain = new Float32Array(s * s).map(() => r());
      for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
        const dx = x - c, dy = y - c, rr = Math.hypot(dx, dy) / c, i = (y * s + x) * 4;
        if (rr > 1) { d[i + 3] = 0; continue; }
        const th = Math.atan2(dy, dx);
        // spirale (≈ 3,3 tours) déformée par un bruit lent : couches irrégulières
        const band = (((rr * 3.1 - th / (Math.PI * 2) + 0.22 * n2(x, y) + 0.05 * Math.sin(th * 5)) % 1) + 1) % 1;
        const fat = (1 - smooth(0.08, 0.22, band)) * (0.75 + 0.25 * Math.sin(th * 3 + rr * 9)) + smooth(0.94, 0.99, band) * 0.5;
        const lean = [150 - 34 * rr, 86 - 26 * rr, 58 - 18 * rr]; // braisé au soja
        const fatC = [226, 196, 156]; // gras confit, légèrement ambré
        let col = lean.map((v, k) => v + (fatC[k] - v) * Math.min(1, fat) * 0.7);
        const gr = (grain[y * s + x] - 0.5) * 22; // fibres / grain
        col = col.map((v) => v + gr);
        const crust = smooth(0.8, 0.97, rr + 0.03 * n2(y, x)); // croûte caramélisée
        col = col.map((v, k) => v + ([62, 28, 12][k] - v) * crust * 0.92);
        d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; d[i + 3] = 255;
      }
      g.putImageData(img, 0, 0);
    });
    const geo = new THREE.CylinderGeometry(0.026, 0.026, 0.0055, 48, 1);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) { // tranche souple : bombée et un peu ondulée
      const x = p.getX(i), z = p.getZ(i);
      p.setY(i, p.getY(i) - 18 * (x * x + z * z) * 0.6 + Math.sin(x * 140) * 0.0006);
    }
    geo.computeVertexNormals();
    const side = new THREE.MeshPhysicalMaterial({ color: "#4a2210", roughness: 0.35, clearcoat: 0.8, clearcoatRoughness: 0.15 });
    const top = new THREE.MeshPhysicalMaterial({ map: cap, roughness: 0.42, clearcoat: 0.55, clearcoatRoughness: 0.2 }); // tare / gras luisant
    return { geo, mats: [side, top, top] };
  }, []);
}

// ——— ajitama : demi-œuf mariné (blanc teinté soja), jaune coulant ambré ———
function useEgg() {
  return useMemo(() => {
    const face = canvasTex(512, (g, s) => {
      const c = s / 2;
      g.fillStyle = "#b3834e"; g.beginPath(); g.arc(c, c, c, 0, Math.PI * 2); g.fill(); // marinade qui a pénétré le bord
      const white = g.createRadialGradient(c, c, c * 0.5, c, c, c * 0.95);
      white.addColorStop(0, "#f7f3ea"); white.addColorStop(0.85, "#efe6d4"); white.addColorStop(1, "rgba(220,190,140,0)");
      g.fillStyle = white; g.beginPath(); g.arc(c, c, c * 0.95, 0, Math.PI * 2); g.fill();
      // jaune mi-cuit : bord pâteux clair → cœur coulant orange profond
      const yc = c * 1.04, yr = c * 0.52;
      const yolk = g.createRadialGradient(c, yc, 0, c, yc, yr);
      yolk.addColorStop(0, "#c95a04"); yolk.addColorStop(0.45, "#dd7a0e"); yolk.addColorStop(0.78, "#efa632"); yolk.addColorStop(0.93, "#f5c768"); yolk.addColorStop(1, "#f1dca8");
      g.fillStyle = yolk; g.beginPath(); g.arc(c, yc, yr, 0, Math.PI * 2); g.fill();
    });
    const faceRough = canvasTex(256, (g, s) => {
      const c = s / 2;
      g.fillStyle = "rgb(110,110,110)"; g.fillRect(0, 0, s, s); // blanc satiné
      const y = g.createRadialGradient(c, c * 1.04, 0, c, c * 1.04, c * 0.5);
      y.addColorStop(0, "rgb(25,25,25)"); y.addColorStop(0.8, "rgb(45,45,45)"); y.addColorStop(1, "rgb(110,110,110)"); // jaune brillant
      g.fillStyle = y; g.fillRect(0, 0, s, s);
    }, false);
    const shell = new THREE.SphereGeometry(1, 40, 20, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2); // dôme inférieur
    shell.scale(0.0158, 0.0145, 0.0215);
    const cut = new THREE.CircleGeometry(1, 48);
    cut.rotateX(-Math.PI / 2);
    cut.scale(0.0158, 1, 0.0215);
    const shellMat = new THREE.MeshPhysicalMaterial({ color: "#c08a52", roughness: 0.3, clearcoat: 0.7, clearcoatRoughness: 0.12 });
    const faceMat = new THREE.MeshPhysicalMaterial({ map: face, roughnessMap: faceRough, roughness: 1, clearcoat: 0.6, clearcoatRoughness: 0.08 });
    return { shell, cut, shellMat, faceMat };
  }, []);
}

// ——— nori : feuille d'algue fibreuse, reflet vert sombre ———
function useNori() {
  return useMemo(() => {
    const map = canvasTex(256, (g, s) => {
      g.fillStyle = "#18241a"; g.fillRect(0, 0, s, s);
      const r = rng(11);
      for (let i = 0; i < 2500; i++) {
        g.fillStyle = r() > 0.6 ? "rgba(40,62,36,0.5)" : "rgba(5,8,5,0.5)";
        g.fillRect(r() * s, r() * s, 1 + r() * 3, 1);
      }
    });
    const geo = new THREE.PlaneGeometry(0.036, 0.046, 10, 14);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, -900 * x * x * 0.05 + Math.sin(y * 90) * 0.0005); }
    geo.computeVertexNormals();
    const mat = new THREE.MeshPhysicalMaterial({ map, roughness: 0.55, sheen: 1, sheenColor: new THREE.Color("#5f8a58"), sheenRoughness: 0.3, clearcoat: 0.25, clearcoatRoughness: 0.4, side: THREE.DoubleSide });
    return { geo, mat };
  }, []);
}

// ——— pak choï : feuille (tige pâle charnue → limbe vert foncé nervuré), découpée par alpha ———
function useBokChoy() {
  return useMemo(() => {
    const map = canvasTex(512, (g, s) => {
      const h = s / 2;
      g.clearRect(0, 0, s, h);
      // limbe
      g.fillStyle = "#2f6b1f";
      g.beginPath(); g.ellipse(s * 0.66, h / 2, s * 0.33, h * 0.46, 0, 0, Math.PI * 2); g.fill();
      const leaf = g.createLinearGradient(s * 0.35, 0, s, 0);
      leaf.addColorStop(0, "rgba(90,150,50,0.6)"); leaf.addColorStop(1, "rgba(20,60,15,0.4)");
      g.fillStyle = leaf; g.beginPath(); g.ellipse(s * 0.66, h / 2, s * 0.33, h * 0.46, 0, 0, Math.PI * 2); g.fill();
      g.strokeStyle = "rgba(170,210,130,0.55)"; g.lineWidth = 2;
      for (let i = 0; i < 7; i++) { // nervures
        const x = s * (0.42 + i * 0.07);
        g.beginPath(); g.moveTo(x, h / 2); g.quadraticCurveTo(x + 25, h * 0.2, x + 40, h * 0.1); g.stroke();
        g.beginPath(); g.moveTo(x, h / 2); g.quadraticCurveTo(x + 25, h * 0.8, x + 40, h * 0.9); g.stroke();
      }
      // tige charnue
      const stem = g.createLinearGradient(0, 0, s * 0.6, 0);
      stem.addColorStop(0, "#eef3d8"); stem.addColorStop(0.7, "#cfe3a0"); stem.addColorStop(1, "#8fbf5a");
      g.fillStyle = stem;
      g.beginPath(); g.moveTo(0, h * 0.32); g.quadraticCurveTo(s * 0.35, h * 0.26, s * 0.62, h * 0.44); g.lineTo(s * 0.62, h * 0.56);
      g.quadraticCurveTo(s * 0.35, h * 0.74, 0, h * 0.68); g.closePath(); g.fill();
    }, true, 256);
    const geo = new THREE.PlaneGeometry(0.056, 0.028, 16, 6);
    geo.rotateX(-Math.PI / 2);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, 0.003 * Math.sin((x / 0.056 + 0.5) * Math.PI) - 1.8 * z * z + 0.0007 * Math.sin(x * 300)); }
    geo.computeVertexNormals();
    const mat = new THREE.MeshPhysicalMaterial({ map, alphaTest: 0.5, roughness: 0.4, clearcoat: 0.5, clearcoatRoughness: 0.2, side: THREE.DoubleSide });
    return { geo, mat };
  }, []);
}

// ——— narutomaki : disque crénelé, spirale rose ———
function useNaruto() {
  return useMemo(() => {
    const R = 0.0125, teeth = 22;
    const shape = new THREE.Shape();
    for (let i = 0; i <= teeth * 2; i++) {
      const a = (i / (teeth * 2)) * Math.PI * 2, r = i % 2 ? R * 0.93 : R;
      if (i === 0) shape.moveTo(r, 0); else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.003, bevelEnabled: true, bevelThickness: 0.0004, bevelSize: 0.0004, bevelSegments: 2, curveSegments: 4 });
    geo.rotateX(-Math.PI / 2);
    const map = canvasTex(256, (g, s) => {
      const c = s / 2;
      g.fillStyle = "#fbf7f2"; g.fillRect(0, 0, s, s);
      g.strokeStyle = "#e46f93"; g.lineWidth = 9; g.lineCap = "round";
      g.beginPath();
      for (let th = 0; th < 11; th += 0.05) { const rr = (th / 11) * c * 0.62; const x = c + Math.cos(th) * rr, y = c + Math.sin(th) * rr; if (th === 0) g.moveTo(x, y); else g.lineTo(x, y); }
      g.stroke();
    });
    map.repeat.set(1 / (2 * R * 1.05), 1 / (2 * R * 1.05)); map.offset.set(0.5, 0.5);
    const mat = new THREE.MeshPhysicalMaterial({ map, roughness: 0.38, clearcoat: 0.4 });
    return { geo, mat };
  }, []);
}

// ——— menma : lamelles de pousse de bambou fibreuses ———
function useMenma() {
  return useMemo(() => {
    const map = canvasTex(128, (g, s) => {
      g.fillStyle = "#c08a45"; g.fillRect(0, 0, s, s);
      const r = rng(5);
      for (let i = 0; i < 40; i++) { g.fillStyle = r() > 0.5 ? "rgba(120,75,30,0.35)" : "rgba(230,190,120,0.35)"; g.fillRect(0, r() * s, s, 1 + r() * 2); }
    });
    const geo = new THREE.BoxGeometry(0.02, 0.0024, 0.0058, 8, 1, 1);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + 3 * p.getX(i) * p.getX(i));
    geo.computeVertexNormals();
    return { geo, mat: new THREE.MeshPhysicalMaterial({ map, roughness: 0.35, clearcoat: 0.5 }) };
  }, []);
}

// ——— petits éléments instanciés : porc haché épicé, negi, sésame ———
type Inst = { pos: [number, number, number]; rot: [number, number, number]; scl: [number, number, number]; col: string };
function Instances({ geo, items, mat }: { geo: THREE.BufferGeometry; items: Inst[]; mat: THREE.Material }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = ref.current!, o = new THREE.Object3D(), c = new THREE.Color();
    items.forEach((it, i) => {
      o.position.set(...it.pos); o.rotation.set(...it.rot); o.scale.set(...it.scl); o.updateMatrix();
      m.setMatrixAt(i, o.matrix); m.setColorAt(i, c.set(it.col));
    });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
  }, [items]);
  return <instancedMesh ref={ref} args={[geo, mat, items.length]} castShadow receiveShadow />;
}

const MOUND: [number, number, number] = [0.004, -0.02, 0.02]; // porc haché : centre x, z, rayon
const moundH = (x: number, z: number) => { const d = Math.hypot(x - MOUND[0], z - MOUND[1]) / MOUND[2]; return d < 1 ? 0.0075 * (1 - d * d) : 0; };

function useSmallBits() {
  return useMemo(() => {
    const r = rng(21);
    const pork: Inst[] = [];
    for (let i = 0; i < 320; i++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * MOUND[2];
      const x = MOUND[0] + Math.cos(a) * d, z = MOUND[1] + Math.sin(a) * d;
      const s = 0.0011 + r() * 0.0012;
      pork.push({ pos: [x, BY + r() * moundH(x, z) + 0.0006, z], rot: [r() * 6, r() * 6, r() * 6], scl: [s, s * (0.6 + r() * 0.5), s * (0.7 + r() * 0.6)], col: ["#5a2410", "#7a3214", "#43190a", "#8c3c17"][Math.floor(r() * 4)] });
    }
    const negi: Inst[] = [];
    for (let i = 0; i < 46; i++) {
      // la moitié en dôme sur le porc, le reste éparpillé
      const onMound = i < 26;
      let x: number, z: number;
      if (onMound) { const a = r() * Math.PI * 2, d = Math.sqrt(r()) * MOUND[2] * 0.8; x = MOUND[0] + Math.cos(a) * d; z = MOUND[1] + Math.sin(a) * d; }
      else { const a = r() * Math.PI * 2, d = 0.02 + r() * 0.05; x = Math.cos(a) * d; z = Math.sin(a) * d; }
      const s = 0.85 + r() * 0.4;
      negi.push({ pos: [x, BY + moundH(x, z) + 0.0016, z], rot: [Math.PI / 2 + (r() - 0.5) * 0.8, 0, r() * 6], scl: [s, s, s * 0.75], col: ["#e4edc4", "#a9cf68", "#6ea53a", "#c7df92"][Math.floor(r() * 4)] });
    }
    const sesame: Inst[] = [];
    for (let i = 0; i < 90; i++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 0.07, x = Math.cos(a) * d, z = Math.sin(a) * d;
      sesame.push({ pos: [x, BY + moundH(x, z) + 0.0008, z], rot: [0, r() * 6, (r() - 0.5) * 0.6], scl: [0.0011, 0.00042, 0.00068], col: r() > 0.3 ? "#f0e4c6" : "#b98a4e" });
    }
    return { pork, negi, sesame };
  }, []);
}

// fils de piment (ito togarashi) au sommet du porc
function useChiliThreads() {
  return useMemo(() => {
    const r = rng(33);
    const geos: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 22; i++) {
      const a = r() * Math.PI * 2, x0 = MOUND[0] + (r() - 0.5) * 0.012, z0 = MOUND[1] + (r() - 0.5) * 0.012;
      const pts = [0, 1, 2, 3].map((k) => new THREE.Vector3(x0 + Math.cos(a) * k * 0.004 + (r() - 0.5) * 0.002, BY + 0.0082 + r() * 0.0015 - k * 0.0005, z0 + Math.sin(a) * k * 0.004 + (r() - 0.5) * 0.002));
      geos.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, 0.00028, 4, false));
    }
    const g = mergeGeometries(geos)!;
    geos.forEach((x) => x.dispose());
    return g;
  }, []);
}

export function RamenToppings() {
  const noodles = useNoodleGeometry();
  const noodleMat = useMemo(() => new THREE.MeshPhysicalMaterial({ color: "#e7bd68", roughness: 0.32, clearcoat: 0.6, clearcoatRoughness: 0.18 }), []);
  const chashu = useChashu();
  const egg = useEgg();
  const nori = useNori();
  const bok = useBokChoy();
  const naruto = useNaruto();
  const menma = useMenma();
  const bits = useSmallBits();
  const chili = useChiliThreads();
  const shared = useMemo(() => ({
    pork: new THREE.IcosahedronGeometry(1, 0),
    porkMat: new THREE.MeshPhysicalMaterial({ roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.15 }),
    negi: new THREE.TorusGeometry(0.0029, 0.0011, 6, 14),
    negiMat: new THREE.MeshPhysicalMaterial({ roughness: 0.4, clearcoat: 0.4 }),
    seed: new THREE.SphereGeometry(1, 8, 5),
    seedMat: new THREE.MeshStandardMaterial({ roughness: 0.45 }),
    chiliMat: new THREE.MeshStandardMaterial({ color: "#c8150b", roughness: 0.5 }),
  }), []);
  const cs = { castShadow: true, receiveShadow: true };

  return (
    <group>
      <mesh geometry={noodles} material={noodleMat} {...cs} />

      {/* chashu : deux tranches qui se chevauchent, appuyées contre la paroi gauche */}
      <mesh geometry={chashu.geo} material={chashu.mats} position={[-0.04, BY + 0.004, 0.004]} rotation={[0.05, 0.3, 0.2]} {...cs} />
      <mesh geometry={chashu.geo} material={chashu.mats} position={[-0.03, BY + 0.0065, 0.03]} rotation={[0.16, -0.5, 0.12]} scale={0.92} {...cs} />

      {/* ajitama : deux moitiés, face coupée tournée vers la caméra */}
      {([[0.017, 0.046, 0.5, 0.35], [0.043, 0.024, -0.6, 0.3]] as const).map(([x, z, ry, tilt], i) => (
        <group key={i} position={[x, BY + 0.0035, z]} rotation={[tilt, ry, 0]}>
          <mesh geometry={egg.shell} material={egg.shellMat} {...cs} />
          <mesh geometry={egg.cut} material={egg.faceMat} position={[0, 0.0001, 0]} receiveShadow />
        </group>
      ))}

      {/* nori : deux feuilles plantées à l'arrière, appuyées contre la paroi */}
      <mesh geometry={nori.geo} material={nori.mat} position={[-0.026, BY + 0.008, -0.058]} rotation={[-0.62, 0.32, 0.06]} {...cs} />
      <mesh geometry={nori.geo} material={nori.mat} position={[-0.004, BY + 0.007, -0.062]} rotation={[-0.7, -0.1, -0.08]} scale={0.9} {...cs} />

      {/* pak choï */}
      <mesh geometry={bok.geo} material={bok.mat} position={[0.047, BY + 0.0012, -0.03]} rotation={[0, 2.5, 0]} {...cs} />
      <mesh geometry={bok.geo} material={bok.mat} position={[0.04, BY + 0.0028, -0.018]} rotation={[0.05, 2.05, 0]} scale={0.85} {...cs} />

      {/* naruto */}
      <mesh geometry={naruto.geo} material={naruto.mat} position={[-0.016, BY + 0.0006, 0.052]} rotation={[0.18, 0.4, 0]} {...cs} />

      {/* menma */}
      {[0, 1, 2].map((i) => (
        <mesh key={i} geometry={menma.geo} material={menma.mat} position={[0.026 + i * 0.005, BY + 0.0009 + i * 0.0011, -0.052 + i * 0.002]} rotation={[0.04, 0.5 + i * 0.35, 0.03]} {...cs} />
      ))}

      {/* porc haché épicé + negi + sésame + fils de piment */}
      <Instances geo={shared.pork} mat={shared.porkMat} items={bits.pork} />
      <Instances geo={shared.negi} mat={shared.negiMat} items={bits.negi} />
      <Instances geo={shared.seed} mat={shared.seedMat} items={bits.sesame} />
      <mesh geometry={chili} material={shared.chiliMat} castShadow />
    </group>
  );
}
