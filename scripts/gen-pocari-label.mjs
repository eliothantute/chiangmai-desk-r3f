// Étiquette Pocari Sweat (version japonaise de la photo) déroulée sur 360°.
// Face avant (centre, u=0.5) : ポカリスエット + vague ; à droite : panneau nutrition ; à gauche : logo POCARI SWEAT.
// Usage: node scripts/gen-pocari-label.mjs
import sharp from "sharp";

// Bouteille Ø 6,66 cm → circonférence 20,9 cm ; étiquette 6,7 cm de haut
const W = 2048;
const H = Math.round((W * 0.067) / (2 * Math.PI * 0.0333)); // ≈ 656
const BLUE = "#1a4fc4";
const BLUE_DARK = "#123d9e";
const BAND_Y = Math.round(H * 0.8);

// panneau nutrition : l'image source est déjà texte bleu sur fond blanc
const PANEL_W = 400, PANEL_H = 392;
// la source est déjà texte bleu sur fond blanc (cadre bleu) : utilisée telle quelle
const nutrition = await sharp("public/models/pocari_label_back.png")
  .resize(PANEL_W - 24, PANEL_H - 24, { fit: "fill" }).png().toBuffer();

const LOGO_W = 420;
// logo : blanc sur transparent (le bleu de l'image source ne correspond pas)
const logoMask = await sharp("public/models/pocari_label_front.png")
  .resize({ width: LOGO_W }).grayscale().linear(2.2, -180).toColourspace("b-w").raw().toBuffer({ resolveWithObject: true });
const logoMeta = logoMask.info;
const logo = await sharp({ create: { width: logoMeta.width, height: logoMeta.height, channels: 3, background: "#ffffff" } })
  .joinChannel(logoMask.data, { raw: { width: logoMeta.width, height: logoMeta.height, channels: 1 } })
  .png().toBuffer();

const jp = `font-family="Hiragino Sans, Hiragino Kaku Gothic ProN, sans-serif"`;
const lat = `font-family="Helvetica Neue, Helvetica, Arial, sans-serif"`;
// petits pictos « canette » du bandeau
const icons = Array.from({ length: 5 }, (_, i) => {
  const x = 700 + i * 62;
  return `<g transform="translate(${x},${BAND_Y + 18})" fill="none" stroke="#fff" stroke-width="5">
    <rect x="0" y="0" width="48" height="84" rx="14"/><circle cx="24" cy="28" r="11"/><circle cx="24" cy="60" r="11"/></g>`;
}).join("");

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
  <rect width="${W}" height="${H}" fill="${BLUE}"/>
  <!-- face avant -->
  <text x="1030" y="120" ${lat} font-size="30" font-weight="700" fill="#fff" text-anchor="middle" letter-spacing="3">ION SUPPLY DRINK</text>
  <g transform="translate(1030,250) scale(.68) skewX(-10)">
    <text x="0" y="0" ${jp} font-size="150" font-weight="800" fill="#fff" text-anchor="middle" letter-spacing="-4">ポカリスエット</text>
  </g>
  <path transform="translate(1025,0) scale(.68,1) translate(-1025,0)" d="M 520 345 C 760 300, 1080 330, 1530 352 L 1530 430 C 1150 400, 820 395, 520 470 Z" fill="#fff"/>
  <!-- bandeau bas -->
  <rect y="${BAND_Y}" width="${W}" height="${H - BAND_Y}" fill="${BLUE_DARK}"/>
  ${icons}
  <text x="1080" y="${BAND_Y + 60}" ${lat} font-size="22" fill="#cfe0ff">500ml · 清涼飲料水</text>
  <!-- cadre blanc du panneau nutrition -->
  <rect x="${1750 - PANEL_W / 2}" y="${(BAND_Y - PANEL_H) / 2 + 6}" width="${PANEL_W}" height="${PANEL_H}" rx="10" fill="#fff"/>
</svg>`;

await sharp(Buffer.from(svg))
  .composite([
    { input: nutrition, left: 1750 - PANEL_W / 2 + 12, top: Math.round((BAND_Y - PANEL_H) / 2 + 18) },
    { input: logo, left: 300 - LOGO_W / 2, top: Math.round((BAND_Y - logoMeta.height) / 2) },
  ])
  .jpeg({ quality: 88, mozjpeg: true })
  .toFile("public/textures/pocari_label.jpg");
console.log(`public/textures/pocari_label.jpg ${W}x${H}`);
