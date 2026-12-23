// Enregistre l'accueil d'eliotlab (serveur local du site) en frames via le screencast CDP (Chromium headless + GPU Metal),
// pour la vidéo d'écran du MacBook. Prérequis : playwright + ffmpeg (ex. paquet ffmpeg-static), hors dépendances du projet.
// Usage : node scripts/record-screen.mjs http://localhost:3006/ 10 rec
//   puis : ffmpeg -framerate 30 -i rec/f%04d.jpg -filter_complex "[0]split[x][y];[x]trim=start=1:end=9.6,setpts=PTS-STARTPTS[a];
//          [y]trim=start=0:end=1,setpts=PTS-STARTPTS[b];[a][b]xfade=transition=fade:duration=1:offset=7.6,scale=1280:832:flags=lanczos,format=yuv420p"
//          -c:v libx264 -preset slow -crf 22 -movflags +faststart -an public/videos/eliotlab_home.mp4   (fondu = boucle sans saut)
import { chromium } from "playwright";
import { writeFileSync, mkdirSync } from "node:fs";
const [url = "http://localhost:3006/", seconds = "10", dir = "rec1"] = process.argv.slice(2);
mkdirSync(dir, { recursive: true });
const b = await chromium.launch({ args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
const p = await b.newPage({ viewport: { width: 1440, height: 936 }, deviceScaleFactor: 1 });
await p.goto(url, { waitUntil: "load" });
await p.waitForTimeout(3000);
const hidden = await p.evaluate(() => {
  const out = [];
  for (const el of document.querySelectorAll("body *")) {
    const t = (el.textContent || "").trim();
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    if (/DEV HUD/.test(t) && el.children.length < 6 && cs.position === "fixed") { el.style.display = "none"; out.push("hud:" + el.tagName); }
    if (cs.position === "fixed" && r.width < 40 && r.height < 40 && !t) { el.style.opacity = "0"; out.push("dot:" + String(el.className).slice(0, 30)); }
    // anneau du curseur custom (« ELIOT LAB // 3D ») : suit la souris, masqué
    if (/\/\/\s*3D/.test(t.replace(/\s+/g, " ")) && r.width > 0 && r.width < 200 && r.height < 200) { el.style.visibility = "hidden"; out.push("ring:" + el.tagName); }
  }
  return out;
});
console.log("masqués", hidden);
// pas de mouvement de souris : l'anneau du curseur custom n'apparaît qu'après un premier mouvement
await p.waitForTimeout(1500);
const cdp = await p.context().newCDPSession(p);
const frames = [];
cdp.on("Page.screencastFrame", async (f) => {
  frames.push({ t: f.metadata.timestamp, data: f.data });
  await cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {});
});
await cdp.send("Page.startScreencast", { format: "jpeg", quality: 95, maxWidth: 1440, maxHeight: 936, everyNthFrame: 1 });
await p.waitForTimeout(Number(seconds) * 1000);
await cdp.send("Page.stopScreencast");
const t0 = frames[0].t, FPS = 30, N = Math.floor((frames.at(-1).t - t0) * FPS);
let j = 0;
for (let i = 0; i < N; i++) {
  const t = t0 + i / FPS;
  while (j + 1 < frames.length && frames[j + 1].t <= t) j++;
  writeFileSync(`${dir}/f${String(i).padStart(4, "0")}.jpg`, Buffer.from(frames[j].data, "base64"));
}
console.log(`${frames.length} frames capturées (${(frames.length / (frames.at(-1).t - t0)).toFixed(1)} i/s) → ${N} frames à 30 i/s dans ${dir}`);
await b.close();
