# HANDOVER.md — Chiang Mai Setup 3D Diorama (`eliotlab.fr`)

## 1. Objectif & Stack
- **Projet :** Diorama 3D interactif « Chiang Mai Setup » pour le portfolio `eliotlab.fr`.
- **Stack :** Next.js / React, Three.js / React Three Fiber (`@react-three/drei`), GSAP (+ `ScrollTrigger`), Lenis (smooth scroll), Tailwind CSS.
- **Stratégie :** Scène fonctionnelle immédiatement avec blockout/fallbacks, puis remplacement progressif des assets P1 → P3 sans casser le rig caméra.

---

## 2. Inventaire des Assets & Priorités
| Priorité | Asset | Source / Méthode | Fichier cible |
| :--- | :--- | :--- | :--- |
| **P1** | MacBook + clavier custom | Blender MCP + texture 2D | `public/models/macbook.glb` + `public/textures/keyboard_custom.png` |
| **P1** | Bol de nouilles + baguettes | Détourage PNG → Tripo/Meshy | `public/models/noodles_bowl.glb` |
| **P1** | Carnet spirale & notes | Texture 2D stack technique | `public/textures/notebook_notes.png` |
| **P2** | Bouteille Pocari Sweat | Cylindre / `MeshPhysicalMaterial` + étiquettes | `public/textures/pocari_label.png` |
| **P2** | Sachet Lay's Max | Détourage → Tripo/Meshy | `public/models/lays_bag.glb` |
| **P3** | Mini figurine, souris, rouleau PQ | Blockout → IA / Blender | `public/models/props_p3.glb` |

---

## 3. Arborescence du projet
```text
chiang-mai-diorama/
├── HANDOVER.md
├── public/
│   ├── models/
│   │   └── chiang_mai_diorama.glb
│   └── textures/
│       ├── keyboard_custom.png
│       ├── notebook_notes.png
│       └── pocari_label.png
└── src/
    ├── components/
    │   ├── DioramaScene.tsx
    │   └── CameraRig.tsx
    └── app/
