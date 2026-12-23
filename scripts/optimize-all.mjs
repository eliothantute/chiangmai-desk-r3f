// Optimise tous les modèles de models_src/ → public/models/glb/ (production).
// Usage: npm run optimize [nom ...]   (sans argument : tous)
// Convention : Blender exporte dans models_src/ ; ne jamais éditer public/models/glb/ à la main.
import { spawnSync } from "node:child_process";

const MODELS = {
  // modèles Blender (géométrie propre, textures déjà à la bonne échelle)
  table: ["--tex", "2048"], // grand motif : on garde la netteté des joints
  macbook: ["--tex", "2048"],
  notebook: ["--tex", "1024"],
  pocari: ["--tex", "2048"], // étiquette 2048x656
  toilet_roll: ["--tex", "512"],
  // modèles IA (Tripo) : décimation + échelle réelle (m) + pose au sol
  noodles_bowl: ["--simplify", "--tris", "30000", "--tex", "1024", "--scale", "0.277", "--ground"],
  // bol Sketchfab/Tripo (déjà léger : 17,7k tris), Ø ≈ 18 cm
  noodles_bowl_sf: ["--tex", "2048", "--tex-rm", "1024", "--scale", "0.18", "--ground"],
  lays_bag: ["--simplify", "--tris", "30000", "--tex", "1024", "--tex-rm", "512", "--scale", "0.24", "--ground"],
  // figurine ~4,5 cm de haut, souris ~11,5 cm de long
  mini_figurine: ["--simplify", "--tris", "15000", "--tex", "1024", "--tex-rm", "512", "--scale", "0.045", "--ground"],
  mouse: ["--simplify", "--tris", "15000", "--tex", "1024", "--tex-rm", "512", "--scale", "0.115", "--ground"],
};

import { existsSync } from "node:fs";
const only = process.argv.slice(2);
for (const [name, args] of Object.entries(MODELS)) {
  if (only.length && !only.includes(name)) continue;
  const src = `models_src/${name}.glb`;
  if (!existsSync(src)) { console.log(`- ${name}: pas encore de source, ignoré`); continue; }
  const r = spawnSync("node", ["scripts/optimize-glb.mjs", src, `public/models/glb/${name}.glb`, ...args], { stdio: ["ignore", "pipe", "inherit"], encoding: "utf8" });
  console.log((r.stdout || "").split("\n").filter((l) => l.includes("→ public")).join("\n") || `${name}: ÉCHEC`);
}
