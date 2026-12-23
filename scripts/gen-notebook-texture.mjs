// Redresse la page du carnet depuis brief/IMG_9701.JPG (homographie) → public/textures/notebook_notes.jpg
// Les coins sont donnés dans l'image orientée (EXIF appliqué), dans l'ordre de la page : haut-gauche, haut-droit, bas-droit, bas-gauche.
// Usage: node scripts/gen-notebook-texture.mjs [debug.png]
import sharp from "sharp";

const SRC = "brief/IMG_9701.JPG";
const OY = 2650; // les coins ont été relevés sur un crop qui commence à y=2650
const CORNERS = [
  [-60, 1090 + OY], // haut-gauche (hors cadre, extrapolé)
  [222, 78 + OY],   // haut-droit
  [1432, 415 + OY], // bas-droit (coin KOKUYO)
  [1190, 1392 + OY],// bas-gauche (fin de la spirale)
];
const OUT_W = 1024;
const OUT_H = Math.round(OUT_W * 252 / 179); // carnet B5 Kokuyo
const PAPER = [236, 236, 232];

// homographie carré unité -> quadrilatère
function squareToQuad([[x0, y0], [x1, y1], [x2, y2], [x3, y3]]) {
  const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
  const det = dx1 * dy2 - dx2 * dy1;
  const g = (dx3 * dy2 - dx2 * dy3) / det;
  const h = (dx1 * dy3 - dx3 * dy1) / det;
  return [x1 - x0 + g * x1, x3 - x0 + h * x3, x0, y1 - y0 + g * y1, y3 - y0 + h * y3, y0, g, h];
}
const [a, b, c, d, e, f, g, h] = squareToQuad(CORNERS);

const { data, info } = await sharp(SRC).rotate().removeAlpha().raw().toBuffer({ resolveWithObject: true });
const { width: W, height: H } = info;
const out = Buffer.alloc(OUT_W * OUT_H * 3);
for (let j = 0; j < OUT_H; j++) {
  const v = j / (OUT_H - 1);
  for (let i = 0; i < OUT_W; i++) {
    const u = i / (OUT_W - 1);
    const den = g * u + h * v + 1;
    const x = (a * u + b * v + c) / den;
    const y = (d * u + e * v + f) / den;
    const o = (j * OUT_W + i) * 3;
    if (x < 0 || y < 0 || x >= W - 1 || y >= H - 1) {
      out[o] = PAPER[0]; out[o + 1] = PAPER[1]; out[o + 2] = PAPER[2];
      continue;
    }
    const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
    for (let k = 0; k < 3; k++) {
      const p = (yy, xx) => data[(yy * W + xx) * 3 + k];
      out[o + k] =
        p(y0, x0) * (1 - fx) * (1 - fy) + p(y0, x0 + 1) * fx * (1 - fy) +
        p(y0 + 1, x0) * (1 - fx) * fy + p(y0 + 1, x0 + 1) * fx * fy;
    }
  }
}

// --- retouches
const copyPx = (sx, sy, dx, dy) => {
  const s = (sy * OUT_W + sx) * 3, t = (dy * OUT_W + dx) * 3;
  out[t] = out[s]; out[t + 1] = out[s + 1]; out[t + 2] = out[s + 2];
};
const lum = (x, y) => { const o = (y * OUT_W + x) * 3; return (out[o] + out[o + 1] + out[o + 2]) / 3; };
// 1) téléphone sur le bord droit : on prolonge la bande de papier voisine (les lignes sont ~horizontales)
const PH = { x0: 880, y0: 540, y1: 940 };
for (let y = PH.y0; y < PH.y1; y++) {
  // ne remplace que la partie sombre (téléphone) + une marge
  let first = -1;
  for (let x = PH.x0; x < OUT_W; x++) if (lum(x, y) < 150) { first = x; break; }
  if (first < 0) continue;
  const start = Math.max(PH.x0, first - 14);
  for (let x = start; x < OUT_W; x++) copyPx(start - 90 + ((x - start) % 90), y, x, y);
}
// 2) bande sombre en bas (spirale / table) : on répète les dernières lignes propres
const CLEAN_Y = OUT_H - 32;
const SRC_Y0 = OUT_H - 110; // bande propre au-dessus de KOKUYO
for (let y = CLEAN_Y; y < OUT_H; y++)
  for (let x = 0; x < OUT_W; x++) copyPx(x, SRC_Y0 + ((y - CLEAN_Y) % 30), x, y);

// 3) niveaux : on cale la médiane du papier sur ~240 (garde le bleu de l'encre)
const ls = [];
for (let i = 0; i < out.length; i += 3 * 37) ls.push((out[i] + out[i + 1] + out[i + 2]) / 3);
ls.sort((p, q) => p - q);
const paper = ls[Math.floor(ls.length * 0.6)];
const gain = 240 / paper;
for (let i = 0; i < out.length; i++) out[i] = Math.min(255, out[i] * gain);

await sharp(out, { raw: { width: OUT_W, height: OUT_H, channels: 3 } })
  .modulate({ saturation: 1.35 })
  .jpeg({ quality: 88, mozjpeg: true })
  .toFile("public/textures/notebook_notes.jpg");
console.log(`public/textures/notebook_notes.jpg ${OUT_W}x${OUT_H}`);
