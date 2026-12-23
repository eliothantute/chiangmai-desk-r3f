import * as THREE from "three";

// Unification des matériaux : les assets viennent de 3 sources (Blender, Tripo, textures 2D) avec des réglages
// PBR hétérogènes. On les ramène ici à un même rendu physique, par nom de matériau.
type Mat = THREE.MeshStandardMaterial & Partial<THREE.MeshPhysicalMaterial>;

const OVERRIDES: Record<string, (m: Mat) => void> = {
  // l'écran est la source de lumière de la scène : émissif pur, légèrement brillant (reflets d'environnement)
  M_MB_Screen: (m) => {
    m.color.set(0x000000);
    m.emissiveIntensity = 0.95; // un peu sous 1 : l'écran blanc ne crame pas en ACES
    m.roughness = 0.1;
    m.envMapIntensity = 1.2;
  },
  // motif sous le verre : plus sombre pour ne pas laver sous la lumière de scène
  M_Table_Pattern: (m) => {
    m.color.multiplyScalar(0.85);
    m.roughness = 0.8;
  },
  M_Table_Glass: (m) => {
    m.roughness = 0.06;
    m.envMapIntensity = 1.3;
    if ("thickness" in m) m.thickness = 0.008;
  },
  M_MB_Alu: (m) => { m.envMapIntensity = 1.3; },
  // bouteille : PET + liquide en transparence classique (pas de transmission : rendu identique sur tous les GPU,
  // et le liquide écrit la profondeur → la profondeur de champ ne « traverse » plus la bouteille en plan serré)
  M_Pocari_PET: (m) => {
    m.transmission = 0;
    m.transparent = true;
    m.opacity = 0.28;
    m.depthWrite = false;
    m.roughness = 0.05;
    m.metalness = 0;
    m.color.set("#eef5ff");
    m.envMapIntensity = 2.2;
    m.specularIntensity = 1;
  },
  M_Pocari_Liquid: (m) => {
    m.transmission = 0;
    m.transparent = true;
    m.opacity = 0.72;
    m.depthWrite = true;
    m.color.set("#b7d3f0");
    m.roughness = 0.25;
    m.envMapIntensity = 1.2;
  },
  M_Pocari_Label: (m) => { m.roughness = 0.3; m.envMapIntensity = 1.2; },
  M_Pocari_Cap: (m) => { m.roughness = 0.35; },
  M_NB_Page: (m) => { m.color.multiplyScalar(0.82); m.envMapIntensity = 0.6; },
  M_TP_Paper: (m) => { m.roughness = 1; m.envMapIntensity = 0.7; },
};

const textureKeys = ["map", "emissiveMap", "normalMap", "roughnessMap", "metalnessMap", "aoMap"] as const;

export function tuneModel(scene: THREE.Object3D) {
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mats = (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) as Mat[];
    let transmissive = false;
    for (const m of mats) {
      OVERRIDES[m.name]?.(m);
      if ((m.transmission ?? 0) > 0) transmissive = true;
      for (const k of textureKeys) {
        const t = m[k] as THREE.Texture | null | undefined;
        if (t) t.anisotropy = 8;
      }
      // matériaux IA : on évite les métaux / brillances aberrantes issus des cartes roughness-metal compressées
      if (m.name.startsWith("tripo") || m.name === "") m.envMapIntensity = 0.9;
      m.needsUpdate = true;
    }
    // les objets transmissifs ne projettent pas d'ombre dure (verre) ; le reste, oui
    mesh.castShadow = !transmissive;
    mesh.receiveShadow = !transmissive;
  });
}

// ——— Presets « studio » : on ne remplace jamais le matériau ni ses textures (map conservée), on ajuste ses paramètres PBR. ———
export type Preset = "macbook" | "notebook" | "food" | "pocari" | "toiletRoll" | "figurine";
type Tune = { metalness?: number; roughness?: number; envMapIntensity?: number; color?: string; dropPbrMaps?: boolean };
const set = (m: Mat, t: Tune) => {
  if (t.dropPbrMaps) { m.roughnessMap = null; m.metalnessMap = null; } // cartes IA trop brillantes : valeurs scalaires seules
  if (t.metalness !== undefined) m.metalness = t.metalness;
  if (t.roughness !== undefined) m.roughness = t.roughness;
  if (t.envMapIntensity !== undefined) m.envMapIntensity = t.envMapIntensity;
  if (t.color) m.color.set(t.color);
};
const PRESETS: Record<Preset, (m: Mat) => void> = {
  macbook: (m) => {
    if (m.name === "M_MB_Screen") return;
    if (m.name === "M_MB_KeyboardCover") return set(m, { metalness: 0, roughness: 0.85, envMapIntensity: 0.5 });
    // aluminium anodisé « Noir sidéral » (MacBook Pro M4) : noir légèrement chaud, métal satiné, reflets nets mais
    // retenus (l'anodisation absorbe) — plus sombre et moins bleuté que l'ancien « Minuit »
    if (m.name === "M_MB_Alu" || m.name === "M_MB_Hinge")
      return set(m, { color: "#232325", metalness: 0.88, roughness: 0.34, envMapIntensity: 1.05 });
    // trackpad : verre dépoli, un ton au-dessus de la coque, plus lisse
    if (m.name === "M_MB_Trackpad") return set(m, { color: "#2a2a2d", metalness: 0.35, roughness: 0.22, envMapIntensity: 1 });
    // cadre d'écran : verre noir brillant
    if (m.name === "M_MB_Bezel") return set(m, { color: "#07080a", metalness: 0, roughness: 0.12, envMapIntensity: 1.2 });
    // fond du clavier et puits de touches : noir mat
    if (m.name === "M_MB_KeyWell" || m.name === "M_MB_KeyboardSkin") return set(m, { color: "#141518", metalness: 0, roughness: 0.7, envMapIntensity: 0.4 });
  },
  notebook: (m) => set(m, { metalness: 0, roughness: 0.85, envMapIntensity: 0.4 }),
  food: (m) => set(m, { metalness: 0, roughness: 0.78, envMapIntensity: 0.35, dropPbrMaps: true }),
  pocari: (m) => {
    if (m.name === "M_Pocari_PET" || m.name === "M_Pocari_Liquid") return set(m, { metalness: 0, roughness: 0.2, envMapIntensity: 1.1 });
  },
  toiletRoll: (m) => set(m, { color: "#f5f2eb", metalness: 0, roughness: 0.7, envMapIntensity: 0.3 }),
  // figurine (Shin-chan) : vinyle peint verni, lumineux — reflets nets mais sans « miroir » sur la table
  figurine: (m) => {
    set(m, { metalness: 0, roughness: 0.32, envMapIntensity: 0.95, dropPbrMaps: true });
    m.color.multiplyScalar(1.12); // texture IA un peu terne
    if (m.map) { m.emissiveMap = m.map; m.emissive.set("#ffffff"); m.emissiveIntensity = 0.16; } // éclat propre, sans dépendre de la lumière
  },
};

// Parcourt le .glb : réglages par nom (tuneModel) puis preset studio ; ombres portées et reçues partout.
export function normalizeMaterials(scene: THREE.Object3D, preset: Preset) {
  tuneModel(scene);
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    for (const m of (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) as Mat[]) {
      PRESETS[preset](m);
      m.needsUpdate = true;
    }
  });
}
export const normalizer = (preset: Preset) => (scene: THREE.Object3D) => normalizeMaterials(scene, preset);
