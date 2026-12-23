# HANDOVER.md — Chiang Mai Setup 3D Diorama (`eliotlab.fr`)

## 1. Objectif & Contexte
- **Projet :** Diorama 3D interactif « Chiang Mai Setup » pour le portfolio `eliotlab.fr` (pièce maîtresse humoristique & technique).
- **Stack cible :** Next.js / React, Three.js / React Three Fiber (R3F), GSAP (+ ScrollTrigger), Lenis (smooth scroll), Tailwind CSS.
- **Stratégie de déploiement :** Démarrer avec un **blockout / placeholders** fonctionnel immédiatement, puis remplacer progressivement les assets P1 → P3 sans casser la scène ni le rig caméra.

## 2. Workflow Hybride (Règle d'or)
- **Assets organiques (IA Image-to-3D — Tripo / Meshy) :** Toujours détourer (fond propre/transparent en `.png`) avant l'upload IA pour éviter la fusion avec la table, les reflets ou les objets voisins.
- **Géométrie propre & assemblage (Blender MCP) :** Table, MacBook, bouteilles/cylindres, UVs de contrôle et export `.glb` final optimisé.
- **Textures 2D :** Plaquer les textures via `public/textures/` (et utiliser un cylindre `openEnded` légèrement décalé pour éviter le *z-fighting* sur les étiquettes).

## 3. Inventaire des Assets & Priorités
| Priorité | Asset | Source / Méthode | Fichier cible |
| :--- | :--- | :--- | :--- |
| **P1** | MacBook + clavier custom | Blender MCP + texture 2D | `public/models/macbook.glb` + `public/textures/keyboard_custom.png` |
| **P1** | Bol de nouilles + baguettes | Détourage PNG (baguettes non tronquées) → Tripo/Meshy | `public/models/noodles_bowl.glb` |
| **P1** | Carnet spirale & notes | Texture 2D stack technique + blocage | `public/textures/notebook_notes.png` |
| **P2** | Bouteille Pocari Sweat | Cylindre/MeshPhysicalMaterial + étiquettes | `public/textures/pocari_label.png` |
| **P2** | Sachet Lay's Max | Détourage → Tripo/Meshy | `public/models/lays_bag.glb` |
| **P3** | Mini figurine, souris, rouleau PQ | Blockout → IA/Blender selon rendu | `public/models/props_p3.glb` |

## 4. Arborescence attendue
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
