// Bol (Tripo) : l'extérieur en céramique bleu-vert de la photo sort quasi noir dans la texture générée.
// On éclaircit uniquement les texels sombres à dominante bleu-vert (les nouilles, orangées, ne bougent pas).
// Usage : node scripts/fix-bowl-texture.mjs   (modifie models_src/noodles_bowl.glb, puis npm run optimize noodles_bowl)
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import sharp from "sharp";

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read("models_src/noodles_bowl.glb");
const tex = doc.getRoot().listTextures()[0];
if (tex.getName().endsWith("_lifted")) { console.log("déjà traité"); process.exit(0); } // idempotent
const { data, info } = await sharp(tex.getImage()).removeAlpha().raw().toBuffer({ resolveWithObject: true });
let n = 0;
for (let i = 0; i < data.length; i += 3) {
  const r = data[i], g = data[i + 1], b = data[i + 2];
  const max = Math.max(r, g, b);
  if (max < 110 && (g + b) / 2 >= r) {
    // céramique émaillée bleu canard : gain fort dans les sombres, un peu plus de bleu
    const k = 2.3 - (max / 110) * 0.9;
    data[i] = Math.min(255, r * k * 0.85);
    data[i + 1] = Math.min(255, g * k * 1.0);
    data[i + 2] = Math.min(255, b * k * 1.25 + 6);
    n++;
  }
}
const png = await sharp(data, { raw: { width: info.width, height: info.height, channels: 3 } }).png().toBuffer();
tex.setImage(new Uint8Array(png)).setMimeType("image/png").setName(tex.getName() + "_lifted");
await io.write("models_src/noodles_bowl.glb", doc);
console.log(`bol : ${n} texels éclaircis`);
