// Son du diorama, synthétisé (Web Audio) + une musique de fond discrète (public/music, chargée seulement à l'activation). Coupé par défaut ; le bouton « Son » de
// Diorama.tsx l'active (un geste utilisateur est requis par les navigateurs pour démarrer l'audio).
// Ambiance : pluie tropicale lointaine, oiseaux le jour / grillons la nuit, scooter qui passe au loin de temps en temps,
// ronronnement du ventilateur (suit sa vitesse). Effets : clic souris, interrupteur, froissement, coup sur la table,
// papier, page, souffle de plongée dans l'écran.
import { airflow } from "./airflow";
import { ambience } from "./ambience";

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let enabled = false;
let noise: AudioBuffer | null = null;
let fanGain: GainNode | null = null, fanTone: GainNode | null = null, fanFilter: BiquadFilterNode | null = null;
let rainGain: GainNode | null = null;
let timers: number[] = [];
// musique de fond : <audio> en streaming (pas de décodage complet en mémoire) branché sur le même master que les effets
// (fondu, coupure, et audible sur iPhone en mode silencieux comme le reste) ; volume bas, et baissée un instant à chaque
// effet pour qu'elle ne le couvre jamais
const MUSIC_SRC = "/music/music-diorama.m4a";
const MUSIC_VOL = 0.16; // la piste est mastérisée fort (≈ −17 dBFS RMS) : ≈ −33 dBFS dans le mix, sous la pluie
let music: HTMLAudioElement | null = null, musicGain: GainNode | null = null;
function startMusic() {
  if (!ctx || !master || music) return;
  music = new Audio(MUSIC_SRC);
  music.loop = true; music.preload = "auto"; music.setAttribute("playsinline", "");
  musicGain = ctx.createGain(); musicGain.gain.value = 0;
  ctx.createMediaElementSource(music).connect(musicGain).connect(master);
  musicGain.gain.setTargetAtTime(MUSIC_VOL, ctx.currentTime + 0.4, 1.6); // entrée lente
}
// baisse la musique pendant un effet (`hold` s) puis la remonte en douceur
function duck(depth = 0.5, hold = 0.35) {
  if (!ctx || !musicGain) return;
  const t = ctx.currentTime, g = musicGain.gain;
  g.cancelScheduledValues(t); g.setValueAtTime(g.value, t);
  g.setTargetAtTime(MUSIC_VOL * depth, t, 0.04);
  g.setTargetAtTime(MUSIC_VOL, t + hold, 0.5);
}
let raf = 0;

export const SOUND_CHANGED = "sound-changed";

// iPhone / iPad : le Web Audio est rangé par défaut dans la catégorie « ambient », que le bouton silencieux coupe → sur la
// plupart des iPhone (en mode silencieux) on n'entendait rien. On le passe en « playback » (Safari 16.4+) ; pour les iOS
// plus anciens, un <audio> muet joué dans le geste fait basculer la page dans la même catégorie.
const IOS = typeof navigator !== "undefined" && (/iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));
let unlockEl: HTMLAudioElement | null = null;
function silentWav() {
  const n = 800, b = new ArrayBuffer(44 + n), v = new DataView(b), w = (o: number, t: string) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, "RIFF"); v.setUint32(4, 36 + n, true); w(8, "WAVE"); w(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); w(36, "data"); v.setUint32(40, n, true);
  for (let i = 0; i < n; i++) v.setUint8(44 + i, 128); // 8 bits non signé : 128 = silence
  return URL.createObjectURL(new Blob([b], { type: "audio/wav" }));
}
function unlockIOS() {
  if (!IOS) return;
  try { const s = (navigator as Navigator & { audioSession?: { type: string } }).audioSession; if (s) s.type = "playback"; } catch {}
  if (!unlockEl) {
    unlockEl = document.createElement("audio");
    unlockEl.src = silentWav(); unlockEl.loop = true; unlockEl.setAttribute("playsinline", ""); unlockEl.setAttribute("x-webkit-airplay", "deny");
  }
  unlockEl.play().catch(() => {});
}
export const isSoundOn = () => enabled;

function noiseBuffer(c: AudioContext) {
  const b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
  const d = b.getChannelData(0);
  let last = 0;
  for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = w * 0.6 + last * 3; } // blanc + un peu de brun
  return b;
}
function src(loop = false) {
  const s = ctx!.createBufferSource();
  s.buffer = noise!; s.loop = loop;
  return s;
}
function env(g: GainNode, t: number, a: number, peak: number, d: number) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
}
function burst(freq: number, q: number, peak: number, a: number, d: number, type: BiquadFilterType = "bandpass", when = 0) {
  if (!ctx || !master) return;
  const t = ctx.currentTime + when, s = src(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  f.type = type; f.frequency.value = freq; f.Q.value = q;
  s.connect(f).connect(g).connect(master);
  env(g, t, a, peak, d);
  s.start(t, Math.random() * 1.5); s.stop(t + a + d + 0.05);
}
function tone(freq: number, peak: number, a: number, d: number, type: OscillatorType = "sine", when = 0, to?: number) {
  if (!ctx || !master) return;
  const t = ctx.currentTime + when, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + a + d);
  o.connect(g).connect(master);
  env(g, t, a, peak, d);
  o.start(t); o.stop(t + a + d + 0.05);
}

// ——— effets ———
export const sfx = {
  click: () => { burst(4200, 1.2, 0.18, 0.001, 0.025, "highpass"); tone(1800, 0.03, 0.001, 0.02, "square"); },
  toggle: () => { burst(3000, 2, 0.16, 0.001, 0.03); burst(2200, 2, 0.12, 0.001, 0.04, "bandpass", 0.07); },
  crinkle: () => { for (let i = 0; i < 14; i++) burst(2500 + Math.random() * 5000, 3 + Math.random() * 4, 0.05 + Math.random() * 0.08, 0.002, 0.02 + Math.random() * 0.05, "bandpass", Math.random() * 0.45); },
  knock: () => { tone(110, 0.35, 0.002, 0.16, "sine", 0, 70); burst(400, 1, 0.2, 0.001, 0.07, "lowpass"); },
  paper: () => { burst(3200, 0.8, 0.09, 0.04, 0.32); burst(1600, 1.2, 0.05, 0.02, 0.2, "bandpass", 0.08); },
  page: () => { burst(2200, 0.7, 0.1, 0.08, 0.35); },
  // fermeture : souffle d'air chassé, puis « thock » feutré grave (aimants) + petit clic aigu, très bref
  lidClose: () => {
    burst(900, 0.7, 0.05, 0.05, 0.12, "bandpass", -0.0);
    tone(78, 0.42, 0.002, 0.2, "sine", 0.02, 52);
    burst(260, 0.9, 0.22, 0.001, 0.09, "lowpass", 0.02);
    burst(3400, 3, 0.06, 0.001, 0.02, "bandpass", 0.025);
  },
  // ouverture : petit décollement magnétique + friction douce de la charnière
  lidOpen: () => {
    burst(2600, 4, 0.05, 0.001, 0.015);
    burst(700, 6, 0.035, 0.12, 0.45, "bandpass", 0.03);
  },
  whoosh: (reverse = false) => {
    if (!ctx || !master) return;
    const t = ctx.currentTime, s = src(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    f.type = "bandpass"; f.Q.value = 0.9;
    f.frequency.setValueAtTime(reverse ? 2600 : 250, t);
    f.frequency.exponentialRampToValueAtTime(reverse ? 250 : 2600, t + 1.5);
    s.connect(f).connect(g).connect(master);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, t + 0.9); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.8);
    s.start(t); s.stop(t + 1.9);
  },
};

// ——— ambiance ———
function bird() {
  if (!ctx || ambience.night > 0.5) return;
  const base = 2200 + Math.random() * 1800, n = 2 + Math.floor(Math.random() * 4);
  for (let i = 0; i < n; i++) tone(base * (0.9 + Math.random() * 0.3), 0.025, 0.01, 0.08, "sine", i * 0.13, base * 1.35);
}
function crickets() {
  if (!ctx || ambience.night < 0.5) return;
  for (let i = 0; i < 3; i++) tone(4300 + Math.random() * 200, 0.012, 0.004, 0.035, "sine", i * 0.06);
}
function scooter() {
  if (!ctx || !master) return;
  const t = ctx.currentTime, o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  o.type = "sawtooth";
  o.frequency.setValueAtTime(85, t); o.frequency.linearRampToValueAtTime(105, t + 2); o.frequency.linearRampToValueAtTime(78, t + 4.5); // effet Doppler
  f.type = "lowpass"; f.frequency.value = 380;
  o.connect(f).connect(g).connect(master);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.03, t + 2); g.gain.exponentialRampToValueAtTime(0.0001, t + 4.8);
  o.start(t); o.stop(t + 5);
}
function every(fn: () => void, min: number, max: number) {
  const go = () => { fn(); timers.push(window.setTimeout(go, (min + Math.random() * (max - min)) * 1000)); };
  timers.push(window.setTimeout(go, (min + Math.random() * (max - min)) * 1000));
}

function startAmbience() {
  if (!ctx || !master) return;
  // pluie tropicale lointaine : bruit filtré, légère houle
  const rain = src(true), rf = ctx.createBiquadFilter(), rh = ctx.createBiquadFilter();
  rainGain = ctx.createGain();
  rf.type = "lowpass"; rf.frequency.value = 2400; rh.type = "highpass"; rh.frequency.value = 500;
  rain.connect(rh).connect(rf).connect(rainGain).connect(master);
  rainGain.gain.value = 0.035;
  rain.start();
  // ventilateur : souffle (bruit passe-bande) + ronron moteur
  const fan = src(true);
  fanFilter = ctx.createBiquadFilter(); fanFilter.type = "bandpass"; fanFilter.frequency.value = 500; fanFilter.Q.value = 0.6;
  fanGain = ctx.createGain(); fanGain.gain.value = 0;
  fan.connect(fanFilter).connect(fanGain).connect(master);
  fan.start();
  const motor = ctx.createOscillator(); motor.type = "triangle"; motor.frequency.value = 118;
  fanTone = ctx.createGain(); fanTone.gain.value = 0;
  motor.connect(fanTone).connect(master);
  motor.start();
  every(bird, 3, 8);
  every(crickets, 0.6, 1.6);
  every(scooter, 18, 40);
  const loop = () => {
    if (!ctx || !fanGain || !fanTone || !fanFilter || !rainGain) return;
    const p = airflow.power, t = ctx.currentTime;
    fanGain.gain.setTargetAtTime(0.012 + p * 0.07, t, 0.15);
    fanTone.gain.setTargetAtTime(p > 0.01 ? 0.004 + p * 0.01 : 0, t, 0.15);
    fanFilter.frequency.setTargetAtTime(400 + p * 900, t, 0.2);
    rainGain.gain.setTargetAtTime(0.03 + ambience.night * 0.025, t, 0.5); // la pluie s'entend mieux la nuit
    raf = requestAnimationFrame(loop);
  };
  loop();
}

export async function setSound(on: boolean) {
  if (on === enabled) return;
  enabled = on;
  if (on) {
    unlockIOS(); // dans le geste, avant la création du contexte
    if (!ctx) {
      ctx = new AudioContext();
      noise = noiseBuffer(ctx);
      master = ctx.createGain();
      master.gain.value = 0;
      master.connect(ctx.destination);
      startAmbience();
      startMusic();
    }
    music?.play().catch(() => {}); // dans le geste (iOS), avant tout await
    await ctx.resume();
    master!.gain.setTargetAtTime(0.9, ctx.currentTime, 0.4); // fondu d'entrée
  } else if (ctx && master) {
    master.gain.setTargetAtTime(0, ctx.currentTime, 0.15);
    const c = ctx;
    window.setTimeout(() => { if (!enabled) { c.suspend(); unlockEl?.pause(); music?.pause(); } }, 600);
  }
  try { localStorage.setItem("diorama-sound", on ? "1" : "0"); } catch {}
  window.dispatchEvent(new Event(SOUND_CHANGED));
}

// joue un effet seulement si le son est actif
export function play(name: Exclude<keyof typeof sfx, "whoosh">) { if (enabled) { duck(); sfx[name](); } }
export function playWhoosh(reverse = false) { if (enabled) { duck(0.4, 1.4); sfx.whoosh(reverse); } }

// iOS suspend le contexte quand l'onglet passe en arrière-plan (« interrupted ») : on le relance au retour
if (typeof document !== "undefined") document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && enabled && ctx && ctx.state !== "running") { unlockEl?.play().catch(() => {}); music?.play().catch(() => {}); ctx.resume().catch(() => {}); }
});

export function stopSoundEngine() {
  timers.forEach(clearTimeout); timers = [];
  cancelAnimationFrame(raf);
  ctx?.close(); ctx = null; master = null; enabled = false;
  unlockEl?.pause();
  music?.pause(); music = null; musicGain = null;
}
