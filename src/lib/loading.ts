// Chargement de la scène : progression des assets (LOAD_PROGRESS, detail = 0..1) puis SCENE_READY une fois tout
// téléchargé, les shaders compilés et les premières images rendues (l'écran de chargement de Diorama.tsx se retire alors).
export const LOAD_PROGRESS = "diorama-progress";
export const SCENE_READY = "diorama-ready";
export const loadState = { ready: false };

// Assets de la première image, préchargés dès le HTML (layout.tsx) pour ne pas attendre le JS de la scène.
export const PRELOAD_MODELS = ["macbook", "noodles_bowl_sf", "lays_bag", "mini_figurine"].map((n) => `/models/glb/${n}.glb`);
export const PRELOAD_TEXTURES = ["/textures/notebook_cover.jpg", "/textures/notebook_spread.jpg", "/textures/pocari_label.jpg", "/textures/bit_studio_flyer.jpg"];
