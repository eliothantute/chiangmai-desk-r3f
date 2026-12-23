// Génère la texture du motif sous le verre de la table (cubes isométriques gris + joints clairs + grain tissu).
// Usage: node scripts/gen-table-texture.mjs
import sharp from "sharp";
import { mkdirSync } from "node:fs";

// Table réelle ~120 x 75 cm → 17 px/cm
const PX_PER_CM = 17;
const TABLE_W_CM = 120;
const TABLE_H_CM = 75;
const W = TABLE_W_CM * PX_PER_CM; // 2040
const H = TABLE_H_CM * PX_PER_CM; // 1275

const S = 30 * PX_PER_CM; // côté d'hexagone : 30 cm
const HEX_W = Math.sqrt(3) * S;
const LINE = 0.9 * PX_PER_CM; // joints ~1 cm

const COLORS = {
  top: "#606265",
  left: "#2f3033",
  right: "#46484b",
  line: "#9a9c9f",
};

const pt = (x, y) => `${x.toFixed(1)},${y.toFixed(1)}`;
const polys = [];

// Décalage pour que le motif ne soit pas parfaitement centré (plus naturel)
const OX = -0.18 * HEX_W;
const OY = -0.35 * S;

for (let row = -1; row * 1.5 * S < H + 2 * S; row++) {
  for (let col = -1; col * HEX_W < W + 2 * HEX_W; col++) {
    const cx = OX + col * HEX_W + (row % 2 ? HEX_W / 2 : 0);
    const cy = OY + row * 1.5 * S;
    const C = [cx, cy];
    const T = [cx, cy - S];
    const UR = [cx + HEX_W / 2, cy - S / 2];
    const LR = [cx + HEX_W / 2, cy + S / 2];
    const B = [cx, cy + S];
    const LL = [cx - HEX_W / 2, cy + S / 2];
    const UL = [cx - HEX_W / 2, cy - S / 2];
    const faces = [
      ["top", [C, UL, T, UR]],
      ["left", [C, UL, LL, B]],
      ["right", [C, UR, LR, B]],
    ];
    for (const [k, p] of faces) {
      polys.push(
        `<polygon points="${p.map((v) => pt(...v)).join(" ")}" fill="${COLORS[k]}" stroke="${COLORS.line}" stroke-width="${LINE}" stroke-linejoin="miter"/>`
      );
    }
  }
}

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <!-- grain brossé type tissu/feutre -->
    <filter id="brushed" x="0" y="0" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency="0.0035 0.09" numOctaves="3" seed="7" result="n1"/>
      <feColorMatrix in="n1" type="saturate" values="0" result="g1"/>
      <feComponentTransfer in="g1" result="g1c">
        <feFuncA type="linear" slope="0" intercept="0.22"/>
      </feComponentTransfer>
      <feComposite in="g1c" in2="SourceGraphic" operator="in" result="g1m"/>
      <feBlend in="g1m" in2="SourceGraphic" mode="overlay" result="b1"/>
      <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="3" result="n2"/>
      <feColorMatrix in="n2" type="saturate" values="0" result="g2"/>
      <feComponentTransfer in="g2" result="g2c">
        <feFuncA type="linear" slope="0" intercept="0.12"/>
      </feComponentTransfer>
      <feBlend in="g2c" in2="b1" mode="overlay"/>
    </filter>
  </defs>
  <g filter="url(#brushed)">
    <rect width="${W}" height="${H}" fill="${COLORS.left}"/>
    ${polys.join("\n    ")}
  </g>
</svg>`;

mkdirSync("public/textures", { recursive: true });
await sharp(Buffer.from(svg))
  .jpeg({ quality: 86, mozjpeg: true })
  .toFile("public/textures/table_pattern.jpg");
console.log(`public/textures/table_pattern.jpg ${W}x${H}`);
