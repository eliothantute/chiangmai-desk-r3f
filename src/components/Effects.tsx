"use client";

import { Bloom, DepthOfField, EffectComposer, N8AO, SMAA, ToneMapping, Vignette } from "@react-three/postprocessing";
import { ToneMappingMode } from "postprocessing";
import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import { focus, notebook } from "@/lib/scroll";

// Tone mapping ACES Filmic (exposition : SCENE_CONFIG.exposure, via toneMappingExposure du renderer).
// Niveaux de qualité : 2 = tout (desktop), 1 = sans profondeur de champ (GPU modeste), 0 = tone mapping + AA seulement (mobile).
// Un composant par niveau : les hooks du niveau 2 (DoF) ne doivent pas dépendre d'un return anticipé, sinon
// la baisse de qualité en cours de route (PerformanceMonitor) fait planter React (« Rendered fewer hooks »).
export default function Effects({ quality }: { quality: 0 | 1 | 2 }) {
  if (quality === 0) return <EffectsLow />;
  if (quality === 1) return <EffectsMedium />;
  return <EffectsHigh />;
}

function EffectsLow() {
  return (
    <EffectComposer multisampling={0} enableNormalPass={false}>
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      <SMAA />
    </EffectComposer>
  );
}

function EffectsMedium() {
  return (
    <EffectComposer multisampling={0} enableNormalPass={false}>
      <N8AO aoRadius={0.06} distanceFalloff={0.5} intensity={2.2} quality="medium" halfRes />
      <Bloom mipmapBlur intensity={0.25} luminanceThreshold={1.08} luminanceSmoothing={0.2} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      <Vignette offset={0.3} darkness={0.25} />
      <SMAA />
    </EffectComposer>
  );
}

function EffectsHigh() {
  // profondeur de champ coupée quand on lit le carnet (la page doit être nette)
  const dof = useRef<any>(null);
  useFrame(() => { if (dof.current) dof.current.bokehScale = 1.4 * (1 - Math.min(1, notebook.e * 1.6)); });
  return (
    <EffectComposer multisampling={0} enableNormalPass={false}>
      <N8AO aoRadius={0.07} distanceFalloff={0.5} intensity={2.6} quality="high" />
      <DepthOfField ref={dof} target={focus} focalLength={0.05} focusRange={0.12} bokehScale={1.4} />
      <Bloom mipmapBlur intensity={0.3} luminanceThreshold={1.08} luminanceSmoothing={0.2} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      <Vignette offset={0.3} darkness={0.25} />
      <SMAA />
    </EffectComposer>
  );
}
