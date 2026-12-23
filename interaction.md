# INTERACTIONS_HANDOVER.md — Interactions, Parallaxe & Micro-animations (`eliotlab.fr` / Chiang Mai Setup)

Ce document spécifie toutes les couches interactives à intégrer sur la scène React Three Fiber (`DioramaScene.tsx` / `CameraRig.tsx`) sans casser le rendu studio (`SCENE_CONFIG`) ni la hiérarchie des modèles `.glb`.

---

## 1. Navigation & Caméra (Scrollytelling + Parallaxe)

### A. Scrollytelling (`GSAP ScrollTrigger` + `Lenis`)
- **Objectif :** Le scroll fait voyager la caméra entre 4 waypoints précis (pas d'orbite libre qui casse la composition).
- **Synchronisation :** Brancher `lenis.on('scroll', ScrollTrigger.update)` et piloter GSAP dans le même ticker.
- **Waypoints caméra suggérés :**
  1. **Overview (0 %)** — Vue d'ensemble du diorama (`position: [4, 3, 4]`, `target: [0, 0.3, 0]`).
  2. **MacBook & Clavier (33 %)** — Focus sur l'écran et les touches custom.
  3. **Bol de nouilles & Carnet (66 %)** — Vue plongeante rapprochée sur le bol et les notes.
  4. **Pocari Sweat & Lay's (100 %)** — Gros plan sur la bouteille et les snacks.

### B. Parallaxe souris ultra-douce (`useFrame` + `lerp`)
- **Objectif :** Donner une profondeur immédiate au mouvement du curseur sans jamais perdre le cadrage.
- **Implémentation :**
  - Lire `state.pointer.x` et `state.pointer.y` (normalisés entre `-1` et `1`).
  - Appliquer un léger décalage amorti sur un `<group ref={parallaxRef}>` englobant le diorama (ou sur un offset de caméra) :
    - `rotation.y = THREE.MathUtils.lerp(rotY, pointer.x * 0.08, 0.05)`
    - `rotation.x = THREE.MathUtils.lerp(rotX, -pointer.y * 0.04, 0.05)`
  - **Contrainte :** Désactiver ou réduire l'amplitude sur mobile/tactile pour éviter les à-coups.

---

## 2. Interactions sur les Objets (Hover & Clic)

### A. Feedback de survol (Curseur + Lift)
Sur chaque objet interactif (`MacBook`, `noodles_bowl`, `notebook`, `pocari_bottle`) :
- `onPointerOver` : `e.stopPropagation()`, passer `document.body.style.cursor = 'pointer'`, marquer l'objet comme `hovered`.
- `onPointerOut` : remettre le curseur en `'auto'`, désactiver `hovered`.
- **Effet *Lift* :** Dans `useFrame`, interpoler `position.y` de `baseY` à `baseY + 0.04` (lerp doux `0.12`) et ajouter une très légère augmentation d'`emissiveIntensity` (ex. `0.08`) si le matériau le supporte.

### B. Hotspots & Tooltips minimalistes (`<Html>` de `@react-three/drei`)
- Afficher de petits points cliquables discrets (style éditorial/Awwwards) ancrés sur chaque objet clé.
- Au clic sur un objet ou son hotspot, ouvrir une fiche compacte (UI overlay ou `<Html>`) :
  - **MacBook** → Stack front-end / 3D (`React`, `Three.js`, `Tailwind`, `AI-assisted`).
  - **Bol de nouilles** → Le carburant des sessions à Chiang Mai.
  - **Carnet** → Notes d'architecture & projets en cours (`Digmate`, `Spirit of Siam`).
  - **Pocari Sweat** → Hydratation post-Muay Thai.
- Permettre de fermer la fiche en cliquant dans le vide (`onPointerMissed`) ou via `Escape`.

---

## 3. Micro-animations Ambiantes (Vie de la scène)

### A. Vapeur subtile au-dessus du bol de nouilles
- **Approche légère :** 3 à 5 sprites / plans semi-transparents (ou un shader simple de bruit sinusoïdal) qui montent lentement depuis le centre du bol, s'élargissent et disparaissent (`opacity` de `0.25` à `0`).
- **Performance :** `depthWrite: false`, texture douce générée en canvas ou simple dégradé radial.

### B. Écran du MacBook vivant
- Appliquer une texture dynamique (canvas animé, code qui défile lentement ou courte vidéo muette en boucle via `useVideoTexture` / `CanvasTexture`) sur le mesh de l'écran.
- Ajouter une légère lueur (`emissive` doux) qui s'intensifie subtilement en mode nuit.

### C. Toggle d'ambiance « Studio Jour / Nuit Chiang Mai »
- Exposer un état `theme: 'day' | 'night'` piloté par un bouton discret en UI.
- Interpoler en douceur (`lerp` ou GSAP) les valeurs de `SCENE_CONFIG` :
  - **Studio Jour (défaut) :** Fond `#f4f3ef`, lumière directionnelle neutre/froide, `envIntensity: 0.6`.
  - **Nuit Chiang Mai :** Fond `#0f172a`, fog `#0f172a`, `ambientIntensity: 0.15`, `envIntensity: 0.25`, ajout d'une lumière chaude type lampe de bureau (`#ffcf99`) + lueur écran bleutée.

---

## 4. Instructions d'intégration pour Claude Code
1. Créer des composants modulaires : `CameraRig.tsx` (GSAP/Lenis + parallaxe), `InteractiveObject.tsx` (wrapper hover/lift/clic/cursor), `NoodleSteam.tsx` (vapeur légère), `HotspotOverlay.tsx` (tooltips `<Html>` ou HUD).
2. Ne jamais bloquer le thread principal : regrouper les animations dans `useFrame` avec `lerp` basé sur `delta` (ou facteur fixe doux) et éviter `setState` à chaque frame.
3. Rester compatible avec les fallbacks blockout si un `.glb` n'est pas encore chargé.
4. Centraliser les textes des tooltips et les positions des waypoints dans un fichier `src/data/dioramaData.ts`.
