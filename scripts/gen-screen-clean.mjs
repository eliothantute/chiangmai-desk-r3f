// Texture d'écran « nette » : capture propre de eliotlab.fr + barre de menus macOS + Firefox redessinés (vecteur, 2048 px).
// Les couleurs du chrome reprennent celles de la photo (menu bleu, onglets violet → rouge).
// Usage: node scripts/gen-screen-clean.mjs   →   public/textures/screen_eliotlab.jpg
import sharp from "sharp";

const W = 2048;
const H = Math.round((W * 1664) / 2560); // 1331 (dalle MacBook Air 2560x1664)
const MENU_H = 46, TABS_H = 44, BAR_H = 46;
const CHROME_H = MENU_H + TABS_H + BAR_H; // 136
const SIDE_W = 40;
const SIDE = `font-family="Helvetica Neue, Helvetica, Arial, sans-serif"`;
const NOTCH_W = 236;

const icon = (x, y, kind) => {
  const c = "#f4f1ff";
  switch (kind) {
    case "dot": return `<circle cx="${x}" cy="${y}" r="8" fill="${c}" opacity=".9"/>`;
    case "sq": return `<rect x="${x - 8}" y="${y - 8}" width="16" height="16" rx="4" fill="none" stroke="${c}" stroke-width="2.4"/>`;
    case "wifi": return `<g fill="none" stroke="${c}" stroke-width="2.6" stroke-linecap="round"><path d="M${x - 11} ${y - 3} q11 -10 22 0"/><path d="M${x - 7} ${y + 2} q7 -6 14 0"/><circle cx="${x}" cy="${y + 7}" r="1.8" fill="${c}"/></g>`;
    case "batt": return `<g fill="none" stroke="${c}" stroke-width="2.2"><rect x="${x - 14}" y="${y - 7}" width="26" height="14" rx="4"/><rect x="${x - 11}" y="${y - 4}" width="14" height="8" rx="2" fill="${c}"/></g>`;
    case "search": return `<g fill="none" stroke="${c}" stroke-width="2.6"><circle cx="${x - 2}" cy="${y - 2}" r="7"/><path d="M${x + 3} ${y + 3} l7 7" stroke-linecap="round"/></g>`;
    default: return "";
  }
};

const menuIcons = [["dot", 1396], ["sq", 1432], ["dot", 1468], ["sq", 1504], ["dot", 1540], ["batt", 1588], ["wifi", 1638], ["search", 1680]]
  .map(([k, x]) => icon(x, 23, k)).join("");

const tab = (x, w, title, color, active = false) => `
  <rect x="${x}" y="${MENU_H + 6}" width="${w}" height="${TABS_H - 12}" rx="9" fill="${active ? "#ffffff22" : "none"}"/>
  <circle cx="${x + 20}" cy="${MENU_H + TABS_H / 2}" r="8" fill="${color}"/>
  <text x="${x + 38}" y="${MENU_H + TABS_H / 2 + 6}" ${SIDE} font-size="17" fill="#f6f4ff" opacity="${active ? 1 : 0.8}">${title}</text>`;

const chrome = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${CHROME_H}">
  <defs>
    <linearGradient id="menu" x1="0" x2="1"><stop offset="0" stop-color="#2a2fc8"/><stop offset=".5" stop-color="#1b1fb8"/><stop offset="1" stop-color="#1328d8"/></linearGradient>
    <linearGradient id="tabs" x1="0" x2="1"><stop offset="0" stop-color="#4a4284"/><stop offset=".55" stop-color="#6a4f94"/><stop offset="1" stop-color="#a6566a"/></linearGradient>
    <linearGradient id="bar" x1="0" x2="1"><stop offset="0" stop-color="#443f82"/><stop offset=".6" stop-color="#6a4f7a"/><stop offset="1" stop-color="#9a5a6c"/></linearGradient>
  </defs>
  <rect width="${W}" height="${MENU_H}" fill="url(#menu)"/>
  <g ${SIDE} font-size="20" fill="#fff">
    <path d="M30 14 c-4 -1 -8 1 -8 6 c0 6 4 11 7 11 c1.4 0 2 -.7 3.5 -.7 s2 .7 3.5 .7 c3 0 6 -5 6 -7 c-3 -1 -4 -5 -1 -8 c-2 -3 -6 -3 -7 -1 c-1 -1 -3 -1.5 -4 -1 z" opacity=".95"/>
    <text x="74" y="31" font-weight="700">Firefox</text>
    <text x="166" y="31">Fichier</text><text x="246" y="31">Édition</text><text x="330" y="31">Affichage</text>
    <text x="434" y="31">Historique</text><text x="548" y="31">Marque-pages</text><text x="690" y="31">Profils</text><text x="764" y="31">Outils</text>
    <text x="1220" y="31">Fenêtre</text><text x="1308" y="31">Aide</text>
    <text x="2010" y="31" text-anchor="end">Jeu. 10 déc.  20:55</text>
  </g>
  ${menuIcons}
  <rect x="${(W - NOTCH_W) / 2}" y="-24" width="${NOTCH_W}" height="${MENU_H + 24}" rx="18" fill="#000"/>
  <rect y="${MENU_H}" width="${W}" height="${TABS_H}" fill="url(#tabs)"/>
  <circle cx="34" cy="${MENU_H + TABS_H / 2}" r="8" fill="#ff5f57"/><circle cx="60" cy="${MENU_H + TABS_H / 2}" r="8" fill="#febc2e"/><circle cx="86" cy="${MENU_H + TABS_H / 2}" r="8" fill="#28c840"/>
  ${tab(130, 190, "Eliot Lab", "#16c47f", true)}${tab(330, 170, "Claude", "#d97757")}${tab(510, 190, "Francesco Mc.", "#7a7a7a")}
  ${tab(710, 190, "Renfort front-e…", "#ea4335")}${tab(910, 180, "Boîte de réc…", "#ea4335")}${tab(1100, 150, "Gmail", "#4285f4")}
  ${tab(1280, 190, "Instagram · Me", "#e1306c")}${tab(1480, 190, "PixelCreate · B", "#f59e0b")}${tab(1680, 150, "Sign in", "#f5a623")}
  <rect x="1850" y="${MENU_H + 6}" width="160" height="${TABS_H - 12}" rx="20" fill="#0d0d14"/><text x="1930" y="${MENU_H + TABS_H / 2 + 6}" text-anchor="middle" ${SIDE} font-size="16" fill="#fff">Eliot Hantute</text>
  <rect y="${MENU_H + TABS_H}" width="${W}" height="${BAR_H}" fill="url(#bar)"/>
  <g fill="none" stroke="#f4f1ff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" opacity=".92">
    <path d="M60 ${MENU_H + TABS_H + 23} h22 m-9 -9 l-9 9 l9 9"/><path d="M118 ${MENU_H + TABS_H + 23} h22 m-9 -9 l9 9 l-9 9"/>
    <path d="M186 ${MENU_H + TABS_H + 14} a10 10 0 1 0 4 10 m0 -10 v8 h-8"/>
  </g>
  <rect x="250" y="${MENU_H + TABS_H + 6}" width="880" height="34" rx="9" fill="#0f0f1a" opacity=".55"/>
  <g fill="none" stroke="#c9ffe6" stroke-width="2.2"><rect x="272" y="${MENU_H + TABS_H + 18}" width="12" height="10" rx="2"/><path d="M275 ${MENU_H + TABS_H + 18} v-4 a3 3 0 0 1 6 0 v4"/></g>
  <text x="304" y="${MENU_H + TABS_H + 29}" ${SIDE} font-size="19" fill="#fbfbfe">eliotlab.fr</text>
  <g fill="#f4f1ff" opacity=".9"><circle cx="1840" cy="${MENU_H + TABS_H + 23}" r="8"/><circle cx="1884" cy="${MENU_H + TABS_H + 23}" r="8"/><circle cx="1928" cy="${MENU_H + TABS_H + 23}" r="8"/><circle cx="1972" cy="${MENU_H + TABS_H + 23}" r="8"/></g>
</svg>`;

const sidebar = `<svg xmlns="http://www.w3.org/2000/svg" width="${SIDE_W}" height="${H - CHROME_H}"><rect width="${SIDE_W}" height="${H - CHROME_H}" fill="#47407c"/>
  ${[24, 64, 104, 144].map((y) => `<circle cx="20" cy="${y}" r="7" fill="#f4f1ff" opacity=".85"/>`).join("")}</svg>`;

const PAGE_W = W - SIDE_W, PAGE_H = H - CHROME_H;
const page = await sharp("public/models/screen_eliotlab.png")
  .flatten({ background: "#ffffff" })
  .resize({ width: PAGE_W, height: PAGE_H, fit: "cover", position: "top", kernel: "lanczos3" })
  .toBuffer();

// coins arrondis de la dalle
const R = 22;
const corners = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
  <path d="M0 ${H - R} a${R} ${R} 0 0 0 ${R} ${R} H0 Z" fill="#000"/><path d="M${W} ${H - R} a${R} ${R} 0 0 1 -${R} ${R} H${W} Z" fill="#000"/>
  <path d="M0 ${R} a${R} ${R} 0 0 1 ${R} -${R} H0 Z" fill="#000"/><path d="M${W} ${R} a${R} ${R} 0 0 0 -${R} -${R} H${W} Z" fill="#000"/></svg>`;

await sharp({ create: { width: W, height: H, channels: 3, background: "#ffffff" } })
  .composite([
    { input: page, left: SIDE_W, top: CHROME_H },
    { input: Buffer.from(sidebar), left: 0, top: CHROME_H },
    { input: Buffer.from(chrome), left: 0, top: 0 },
    { input: Buffer.from(corners), left: 0, top: 0 },
  ])
  .jpeg({ quality: 90, mozjpeg: true })
  .toFile("public/textures/screen_eliotlab.jpg");
console.log(`public/textures/screen_eliotlab.jpg ${W}x${H}`);
