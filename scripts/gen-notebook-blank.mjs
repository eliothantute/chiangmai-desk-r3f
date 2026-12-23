// Page vierge du vrai carnet (même papier, mêmes lignes, même éclairage que la photo) : on efface l'encre bleue
// de public/textures/notebook_notes.jpg. Sert de fond à l'écriture animée du carnet (NotebookWriting).
// Sortie : public/textures/notebook_blank.jpg (les lignes du cahier et la transparence du verso sont conservées).
import sharp from "sharp";

const SRC = "public/textures/notebook_notes.jpg";
const { data, info } = await sharp(SRC).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const { width: W, height: H } = info;

// masque d'encre : bleu nettement au-dessus du rouge/vert, ou trait sombre ; dilaté de 3 px
const ink = new Uint8Array(W * H);
for (let i = 0; i < W * H; i++) {
  const r = data[i * 3], g = data[i * 3 + 1], b = data[i * 3 + 2];
  if (b - (r + g) / 2 > 6 || (r + g + b) / 3 < 168) ink[i] = 1;
}
const dil = new Uint8Array(W * H);
const R = 5;
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  if (!ink[y * W + x]) continue;
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
    const xx = x + dx, yy = y + dy;
    if (xx >= 0 && yy >= 0 && xx < W && yy < H) dil[yy * W + xx] = 1;
  }
}
// remplissage : moyenne horizontale des pixels « papier » voisins (préserve les lignes horizontales du cahier)
const out = Buffer.from(data);
for (let pass = 0; pass < 3; pass++) {
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    if (!dil[i]) continue;
    let s = [0, 0, 0], n = 0;
    for (let d = 6; d <= 260 && n < 6; d += 6) for (const xx of [x - d, x + d]) {
      if (xx < 0 || xx >= W || dil[y * W + xx]) continue;
      for (let k = 0; k < 3; k++) s[k] += out[(y * W + xx) * 3 + k];
      n++;
    }
    if (n) for (let k = 0; k < 3; k++) out[i * 3 + k] = s[k] / n;
  }
}
// grain léger pour masquer les zones lissées
for (let i = 0; i < out.length; i++) out[i] = Math.max(0, Math.min(255, out[i] + (Math.random() - 0.5) * 3));
await sharp(out, { raw: { width: W, height: H, channels: 3 } }).median(3).jpeg({ quality: 88, mozjpeg: true }).toFile("public/textures/notebook_blank.jpg");

console.log(`public/textures/notebook_blank.jpg ${W}x${H}`);
