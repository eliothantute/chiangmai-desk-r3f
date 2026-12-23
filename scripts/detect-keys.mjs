// Détecte les rectangles des touches dans keyboard_custom.png (fond beige = silicone)
// → public/textures/keyboard_custom.jpg + scripts/keyboard_keys.json (coords normalisées 0..1, origine en haut à gauche)
// Usage: node scripts/detect-keys.mjs
import sharp from "sharp";
import { writeFileSync, mkdirSync } from "node:fs";

const SRC = "public/models/keyboard_custom.png";
const { data, info } = await sharp(SRC).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const { width: W, height: H } = info;
const px = (x, y) => {
  const i = (y * W + x) * 3;
  return [data[i], data[i + 1], data[i + 2]];
};

// couleur de fond = médiane des pixels du bord
const border = [];
for (let x = 0; x < W; x += 4) border.push(px(x, 2), px(x, H - 3));
for (let y = 0; y < H; y += 4) border.push(px(2, y), px(W - 3, y));
const med = (k) => border.map((c) => c[k]).sort((a, b) => a - b)[border.length >> 1];
const BG = [med(0), med(1), med(2)];

const THR = 38;
const mask = new Uint8Array(W * H);
for (let y = 0; y < H; y++)
  for (let x = 0; x < W; x++) {
    const [r, g, b] = px(x, y);
    const d = Math.hypot(r - BG[0], g - BG[1], b - BG[2]);
    mask[y * W + x] = d > THR ? 1 : 0;
  }
const M = (x, y) => mask[y * W + x];

// bandes de rangées
const rowFrac = [];
for (let y = 0; y < H; y++) {
  let s = 0;
  for (let x = 0; x < W; x++) s += M(x, y);
  rowFrac.push(s / W);
}
const bands = [];
let start = -1;
for (let y = 0; y <= H; y++) {
  const on = y < H && rowFrac[y] > 0.25;
  if (on && start < 0) start = y;
  if (!on && start >= 0) {
    if (y - start > 15) bands.push([start, y - 1]);
    start = -1;
  }
}

const runsAt = (y, x0 = 0, x1 = W - 1) => {
  const runs = [];
  let s = -1, gap = 0;
  for (let x = x0; x <= x1 + 1; x++) {
    const on = x <= x1 && M(x, y);
    if (on) {
      if (s < 0) s = x;
      gap = 0;
    } else if (s >= 0) {
      gap++;
      if (gap > 7 || x > x1) {
        const e = x - gap;
        if (e - s > 18) runs.push([s, e]);
        s = -1;
        gap = 0;
      }
    }
  }
  return runs;
};

// étendue verticale d'une touche dans une bande, mesurée sur sa colonne centrale (tolère de petits trous)
const vExtent = (cx, y, b0, b1) => {
  let top = y, bot = y, miss = 0;
  for (let yy = y; yy >= b0; yy--) { if (M(cx, yy)) { top = yy; miss = 0; } else if (++miss > 7) break; }
  miss = 0;
  for (let yy = y; yy <= b1; yy++) { if (M(cx, yy)) { bot = yy; miss = 0; } else if (++miss > 7) break; }
  return [top, bot];
};

const keys = [];
const overlaps = (a, b) => !(a.x1 < b.x0 || b.x1 < a.x0 || a.y1 < b.y0 || b.y1 < a.y0);
for (const [b0, b1] of bands) {
  for (const f of [0.5, 0.22, 0.78]) {
    const y = Math.round(b0 + (b1 - b0) * f);
    for (const [s, e] of runsAt(y)) {
      // étendue verticale = union sur plusieurs colonnes (une lettre claire peut couper la colonne centrale)
      let t = y, bt = y;
      for (const fx of [0.2, 0.35, 0.5, 0.65, 0.8]) {
        const [tt, bb] = vExtent(Math.round(s + (e - s) * fx), y, b0, b1);
        t = Math.min(t, tt); bt = Math.max(bt, bb);
      }
      if (bt - t < 18) continue;
      const k = { x0: s, x1: e, y0: t, y1: bt };
      if (!keys.some((o) => overlaps(o, k))) keys.push(k);
    }
  }
}

// sépare les touches empilées (flèches haut/bas) : ligne quasi vide au milieu de la touche
for (let i = 0; i < keys.length; i++) {
  const k = keys[i];
  const h = k.y1 - k.y0;
  for (let y = Math.round(k.y0 + h * 0.3); y <= k.y0 + h * 0.7; y++) {
    let s = 0;
    for (let x = k.x0; x <= k.x1; x++) s += M(x, y);
    if (s / (k.x1 - k.x0 + 1) < 0.35) {
      let y2 = y;
      while (y2 < k.y1) { let s2 = 0; for (let x = k.x0; x <= k.x1; x++) s2 += M(x, y2); if (s2 / (k.x1 - k.x0 + 1) >= 0.35) break; y2++; }
      keys.push({ x0: k.x0, x1: k.x1, y0: y2, y1: k.y1 });
      k.y1 = y - 1;
      break;
    }
  }
}

// flèches haut/bas : touche pleine hauteur entre deux flèches demi-hauteur (←/→) → couper en deux
{
  const last = bands[bands.length - 1];
  const bandH = last[1] - last[0];
  const inLast = keys.filter((k) => k.y0 >= last[0] - 5);
  const half = inLast.filter((k) => k.y1 - k.y0 < bandH * 0.6);
  for (const k of inLast) {
    if (k.y1 - k.y0 < bandH * 0.8) continue;
    const hasL = half.some((h) => Math.abs(h.x1 - k.x0) < 40);
    const hasR = half.some((h) => Math.abs(h.x0 - k.x1) < 40);
    if (hasL && hasR) {
      const mid = Math.round((k.y0 + k.y1) / 2);
      keys.push({ x0: k.x0, x1: k.x1, y0: mid + 3, y1: k.y1 });
      k.y1 = mid - 3;
    }
  }
}

const out = keys.map((k) => ({
  x0: k.x0 / W, x1: (k.x1 + 1) / W, y0: k.y0 / H, y1: (k.y1 + 1) / H,
}));
writeFileSync("scripts/keyboard_keys.json", JSON.stringify({ width: W, height: H, bg: BG, keys: out }, null, 1));
mkdirSync("public/textures", { recursive: true });
await sharp(SRC).removeAlpha().jpeg({ quality: 88, mozjpeg: true }).toFile("public/textures/keyboard_custom.jpg");

// image de contrôle
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${keys
  .map((k) => `<rect x="${k.x0}" y="${k.y0}" width="${k.x1 - k.x0}" height="${k.y1 - k.y0}" fill="none" stroke="#f0f" stroke-width="3"/>`)
  .join("")}</svg>`;
await sharp(SRC).removeAlpha().composite([{ input: Buffer.from(svg) }]).png().toFile(process.argv[2] || "keys_debug.png");
console.log(`bg=${BG} bands=${bands.length} keys=${keys.length}`);
