// Compose la texture de l'écran du MacBook : barre de menus macOS (+ encoche) + barre Firefox + capture du site.
// Ratio de l'écran MacBook Air 13,6" : 2560x1664 (1.538).
// Usage: node scripts/gen-screen-texture.mjs
import sharp from "sharp";
import { mkdirSync } from "node:fs";

const W = 2048;
const H = Math.round((W * 1664) / 2560); // 1331
const MENU_H = 46;
const TOOLBAR_H = 70;
const SITE_TOP = MENU_H + TOOLBAR_H;
const SITE_H = H - SITE_TOP;

const NOTCH_W = 230;
const font = `font-family="Helvetica Neue, Helvetica, Arial, sans-serif"`;

const chrome = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${SITE_TOP}">
  <defs>
    <linearGradient id="mb" x1="0" x2="1">
      <stop offset="0" stop-color="#2a1f4a"/><stop offset="0.5" stop-color="#1d1838"/><stop offset="1" stop-color="#2b1d47"/>
    </linearGradient>
  </defs>
  <!-- barre de menus -->
  <rect width="${W}" height="${MENU_H}" fill="url(#mb)"/>
  <g ${font} font-size="19" fill="#f1effa">
        <text x="34" y="30" font-weight="700">Firefox</text>
    <text x="116" y="30">Fichier</text>
    <text x="192" y="30">Édition</text>
    <text x="270" y="30">Affichage</text>
    <text x="366" y="30">Historique</text>
    <text x="472" y="30">Marque-pages</text>
    <text x="606" y="30">Outils</text>
    <text x="672" y="30">Fenêtre</text>
    <text x="756" y="30">Aide</text>
    <text x="${W - 30}" y="30" text-anchor="end">Jeu. 18 déc.  20:55</text>
    <text x="${W - 250}" y="30" text-anchor="end">VPN</text>
  </g>
  <!-- encoche -->
  <rect x="${(W - NOTCH_W) / 2}" y="-20" width="${NOTCH_W}" height="${MENU_H + 20}" rx="16" fill="#000"/>
  <!-- barre d'outils Firefox -->
  <rect y="${MENU_H}" width="${W}" height="${TOOLBAR_H}" fill="#2b2a33"/>
  <rect x="150" y="${MENU_H + 6}" width="260" height="28" rx="6" fill="#42414d"/>
  <text x="168" y="${MENU_H + 26}" ${font} font-size="16" fill="#fbfbfe">Eliot Lab — Développeur</text>
  <rect x="430" y="${MENU_H + 6}" width="200" height="28" rx="6" fill="#2b2a33" stroke="#3a3944"/>
  <text x="446" y="${MENU_H + 26}" ${font} font-size="16" fill="#cfcfd8">Gmail</text>
  <g fill="#ff5f57"><circle cx="34" cy="${MENU_H + 20}" r="8"/></g>
  <g fill="#febc2e"><circle cx="60" cy="${MENU_H + 20}" r="8"/></g>
  <g fill="#28c840"><circle cx="86" cy="${MENU_H + 20}" r="8"/></g>
  <rect x="150" y="${MENU_H + 39}" width="900" height="26" rx="6" fill="#1c1b22"/>
  <text x="170" y="${MENU_H + 58}" ${font} font-size="16" fill="#fbfbfe">http://localhost:3000</text>
</svg>`;

const site = await sharp("public/models/screen_eliotlab.png")
  .flatten({ background: "#ffffff" })
  .resize({ width: W, height: SITE_H, fit: "cover", position: "top" })
  .toBuffer();

mkdirSync("public/textures", { recursive: true });
await sharp({ create: { width: W, height: H, channels: 3, background: "#ffffff" } })
  .composite([
    { input: Buffer.from(chrome), top: 0, left: 0 },
    { input: site, top: SITE_TOP, left: 0 },
  ])
  .jpeg({ quality: 88, mozjpeg: true })
  .toFile("public/textures/screen_eliotlab.jpg");
console.log(`public/textures/screen_eliotlab.jpg ${W}x${H}`);
