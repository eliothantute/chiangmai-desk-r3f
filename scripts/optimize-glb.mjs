// Optimise un .glb pour le web : weld → décimation → textures redimensionnées en WebP → compression Meshopt.
// Usage: node scripts/optimize-glb.mjs <in.glb> <out.glb> [--tris 30000] [--tex 1024] [--tex-rm 512] [--simplify] [--raw] [--scale 0.277] [--ground]
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS, EXTMeshoptCompression } from "@gltf-transform/extensions";
import { dedup, prune, weld, simplify, textureCompress, resample, quantize, meshopt, getBounds } from "@gltf-transform/functions";
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from "meshoptimizer";
import sharp from "sharp";
import { statSync } from "node:fs";

const [inp, out, ...rest] = process.argv.slice(2);
const opt = (name, def) => {
  const i = rest.indexOf(`--${name}`);
  return i >= 0 ? rest[i + 1] : def;
};
const TARGET_TRIS = Number(opt("tris", 30000));
const TEX = Number(opt("tex", 1024));
const TEX_RM = Number(opt("tex-rm", 512));
const DO_SIMPLIFY = rest.includes("--simplify");
const SCALE = Number(opt("scale", 1));
const GROUND = rest.includes("--ground"); // centre XZ et pose le bas du modèle à y=0
const RAW = rest.includes("--raw"); // sans quantification ni Meshopt (pour relire dans Blender)

await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ "meshopt.decoder": MeshoptDecoder, "meshopt.encoder": MeshoptEncoder });

const doc = await io.read(inp);
const root = doc.getRoot();
const countTris = () =>
  root.listMeshes().reduce((s, m) => s + m.listPrimitives().reduce((t, p) => t + (p.getIndices()?.getCount() ?? p.getAttribute("POSITION").getCount()) / 3, 0), 0);

const before = countTris();
if (DO_SIMPLIFY && before > TARGET_TRIS) {
  const ratio = TARGET_TRIS / before;
  await doc.transform(
    weld({ tolerance: 1e-5 }),
    simplify({ simplifier: MeshoptSimplifier, ratio, error: 0.02, lockBorder: false })
  );
}
await doc.transform(dedup(), prune());

// échelle réelle + recalage au sol (appliqués directement aux sommets : pas de transform résiduelle)
if (SCALE !== 1 || GROUND) {
  const scene = root.getDefaultScene() ?? root.listScenes()[0];
  const b = getBounds(scene);
  const off = GROUND ? [-(b.min[0] + b.max[0]) / 2, -b.min[1], -(b.min[2] + b.max[2]) / 2] : [0, 0, 0];
  const seen = new Set();
  for (const mesh of root.listMeshes())
    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute("POSITION");
      if (seen.has(pos)) continue;
      seen.add(pos);
      const v = [0, 0, 0];
      for (let i = 0; i < pos.getCount(); i++) {
        pos.getElement(i, v);
        pos.setElement(i, [(v[0] + off[0]) * SCALE, (v[1] + off[1]) * SCALE, (v[2] + off[2]) * SCALE]);
      }
    }
  const nb = getBounds(scene);
  console.log(`bbox (m) ${nb.min.map((x) => x.toFixed(3))} → ${nb.max.map((x) => x.toFixed(3))}`);
}

// textures : taille max selon l'usage, sortie WebP
for (const slots of [
  { pattern: /^(baseColor|emissive|occlusion)Texture$/, size: TEX },
  { pattern: /^normalTexture$/, size: TEX },
  { pattern: /^metallicRoughnessTexture$/, size: TEX_RM },
]) {
  await doc.transform(
    textureCompress({ encoder: sharp, targetFormat: "webp", resize: [slots.size, slots.size], slots: slots.pattern, quality: slots.pattern.source.startsWith("^normal") ? 90 : 85 })
  );
}

if (!RAW) {
  await doc.transform(
    resample(),
    quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12 }),
    meshopt({ encoder: MeshoptEncoder, level: "high" })
  );
  doc.createExtension(EXTMeshoptCompression).setRequired(true);
}
await io.write(out, doc);

const mb = (f) => (statSync(f).size / 1e6).toFixed(2) + " Mo";
console.log(`${inp} → ${out} | triangles ${Math.round(before)} → ${Math.round(countTris())} | ${mb(inp)} → ${mb(out)}`);
