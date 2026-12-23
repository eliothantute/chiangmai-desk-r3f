// Remplace la texture d'écran de models_src/macbook.glb par public/models/screen_eliotlab.png (page seule, sans chrome).
// Ratio dalle 2560x1664 ; la capture est plus large (1.70) : on la cale en haut, le bas est complété en blanc (fond du site).
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import sharp from "sharp";

const W = 2048, H = Math.round((W * 1664) / 2560);
const img = await sharp("public/models/screen_eliotlab.png").flatten({ background: "#ffffff" })
  .resize({ width: W, kernel: "lanczos3" }).toBuffer();
const jpg = await sharp({ create: { width: W, height: H, channels: 3, background: "#ffffff" } })
  .composite([{ input: img, left: 0, top: 0 }]).jpeg({ quality: 92, mozjpeg: true }).toBuffer();
await sharp(jpg).toFile("public/textures/screen_eliotlab.jpg");

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read("models_src/macbook.glb");
const mat = doc.getRoot().listMaterials().find((m) => m.getName() === "M_MB_Screen");
const tex = mat.getBaseColorTexture();
tex.setImage(new Uint8Array(jpg)).setMimeType("image/jpeg");
await io.write("models_src/macbook.glb", doc);
console.log("écran remplacé", W + "x" + H);
