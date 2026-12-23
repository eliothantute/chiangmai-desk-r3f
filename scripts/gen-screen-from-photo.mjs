// Redresse l'écran du MacBook visible sur eliotlab_reference.png (homographie) → public/textures/screen_eliotlab.jpg
// Sortie : 1024 px de large (limite du handover), ratio 2560x1664 de la dalle MacBook Air.
// Usage: node scripts/gen-screen-from-photo.mjs [debug.png]
import sharp from "sharp";

const SRC = "public/models/eliotlab_reference.png";
// coins de la dalle dans la photo (px, image 3000x4000) : haut-gauche, haut-droit, bas-droit, bas-gauche
const C = [
  [982, 716],
  [2328, 983],
  [2098, 1910],
  [883, 1565],
];
const OUT_W = 1024;
const OUT_H = Math.round((OUT_W * 1664) / 2560); // 666
const SS = 2; // sur-échantillonnage 2x puis réduction Lanczos (évite l'aliasing)

if (process.argv[2]) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1800" height="1600"><g transform="translate(-700,-500)">
    <polygon points="${C.map((p) => p.join(",")).join(" ")}" fill="none" stroke="#f0f" stroke-width="6"/>
    ${C.map((p, i) => `<circle cx="${p[0]}" cy="${p[1]}" r="14" fill="#0f0"/><text x="${p[0] + 20}" y="${p[1] - 20}" font-size="48" fill="#0f0">${i}</text>`).join("")}</g></svg>`;
  const base = await sharp(SRC).extract({ left: 700, top: 500, width: 1800, height: 1600 }).png().toBuffer();
  const ov = await sharp(Buffer.from(svg)).png().toBuffer();
  const merged = await sharp(base).composite([{ input: ov }]).png().toBuffer();
  await sharp(merged).resize({ width: 1100 }).png().toFile(process.argv[2]);
}

function squareToQuad([[x0, y0], [x1, y1], [x2, y2], [x3, y3]]) {
  const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
  const det = dx1 * dy2 - dx2 * dy1;
  const g = (dx3 * dy2 - dx2 * dy3) / det;
  const h = (dx1 * dy3 - dx3 * dy1) / det;
  return [x1 - x0 + g * x1, x3 - x0 + h * x3, x0, y1 - y0 + g * y1, y3 - y0 + h * y3, y0, g, h];
}
const [a, b, c, d, e, f, g, h] = squareToQuad(C);

const { data, info } = await sharp(SRC).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const { width: W, height: H } = info;
const TW = OUT_W * SS, TH = OUT_H * SS;
const out = Buffer.alloc(TW * TH * 3);

// interpolation bicubique (Catmull-Rom)
const cr = (t, p0, p1, p2, p3) =>
  p1 + 0.5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)));
const at = (x, y, k) => data[(Math.min(H - 1, Math.max(0, y)) * W + Math.min(W - 1, Math.max(0, x))) * 3 + k];
for (let j = 0; j < TH; j++) {
  const v = j / (TH - 1);
  for (let i = 0; i < TW; i++) {
    const u = i / (TW - 1);
    const den = g * u + h * v + 1;
    const x = (a * u + b * v + c) / den;
    const y = (d * u + e * v + f) / den;
    const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
    const o = (j * TW + i) * 3;
    for (let k = 0; k < 3; k++) {
      const rows = [];
      for (let m = -1; m <= 2; m++)
        rows.push(cr(fx, at(x0 - 1, y0 + m, k), at(x0, y0 + m, k), at(x0 + 1, y0 + m, k), at(x0 + 2, y0 + m, k)));
      out[o + k] = Math.max(0, Math.min(255, cr(fy, ...rows)));
    }
  }
}

// balance des blancs : le fond du site (zone vide en haut à gauche de la page) doit être quasi blanc
const reduced = await sharp(out, { raw: { width: TW, height: TH, channels: 3 } })
  .resize(OUT_W, OUT_H, { kernel: "lanczos3" }).raw().toBuffer();
const mean = [0, 0, 0];
let n = 0;
for (let y = 150; y < 300; y++)
  for (let x = 90; x < 330; x++) {
    const o = (y * OUT_W + x) * 3;
    for (let k = 0; k < 3; k++) mean[k] += reduced[o + k];
    n++;
  }
const target = 247;
const gain = mean.map((m) => target / (m / n));
console.log("gain RVB", gain.map((v) => v.toFixed(3)).join(" "));
await sharp(reduced, { raw: { width: OUT_W, height: OUT_H, channels: 3 } })
  .linear(gain, [0, 0, 0])
  .sharpen({ sigma: 0.7, m1: 0.35, m2: 0.8 })
  .jpeg({ quality: 90, mozjpeg: true })
  .toFile("public/textures/screen_eliotlab.jpg");
console.log(`public/textures/screen_eliotlab.jpg ${OUT_W}x${OUT_H}`);
