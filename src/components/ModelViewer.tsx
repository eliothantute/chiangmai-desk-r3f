"use client";

// Viewer de dev : affiche tous les .glb de public/models/glb, se recharge à chaque nouvel export.
import { Canvas } from "@react-three/fiber";
import { ContactShadows, Environment, OrbitControls, useGLTF } from "@react-three/drei";
import { Suspense, useEffect, useState } from "react";

type ModelInfo = { name: string; url: string; mtime: number };

function Model({ url }: { url: string }) {
  const { scene } = useGLTF(url);
  return <primitive object={scene} />;
}

export default function ModelViewer() {
  const [models, setModels] = useState<ModelInfo[]>([]);
  const [hidden, setHidden] = useState<Record<string, boolean>>({});

  useEffect(() => {
    let alive = true;
    const poll = async () => {
      try {
        const res = await fetch("/api/models", { cache: "no-store" });
        const next: ModelInfo[] = await res.json();
        if (!alive) return;
        setModels((prev) =>
          JSON.stringify(prev) === JSON.stringify(next) ? prev : next
        );
      } catch {}
    };
    poll();
    const id = setInterval(poll, 1500);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);

  return (
    <div className="relative h-screen w-screen">
      <Canvas
        dpr={[1, 2]}
        camera={{ position: [0.35, 0.55, 0.95], fov: 40, near: 0.01, far: 50 }}
      >
        <color attach="background" args={["#0b0b0d"]} />
        {/* lumière chaude au plafond + fill doux + rebond bleu/rose de l'écran */}
        <ambientLight intensity={0.25} />
        <directionalLight position={[0.3, 2, 0.4]} intensity={1.6} color="#ffe6c7" />
        <pointLight position={[0, 0.25, -0.15]} intensity={0.6} color="#a9b8ff" distance={1.5} />
        <Environment preset="apartment" environmentIntensity={0.35} />
        <Suspense fallback={null}>
          {models
            .filter((m) => !hidden[m.name])
            .map((m) => (
              <Model key={`${m.name}-${m.mtime}`} url={`${m.url}?v=${m.mtime}`} />
            ))}
        </Suspense>
        <ContactShadows position={[0, -0.04, 0]} opacity={0.5} scale={2} blur={2.5} far={0.5} />
        <OrbitControls makeDefault target={[0, 0, 0]} />
      </Canvas>

      <div className="pointer-events-auto absolute left-4 top-4 rounded-lg bg-black/60 p-3 text-sm backdrop-blur">
        <div className="mb-2 font-semibold tracking-wide">Modèles</div>
        {models.length === 0 && <div className="opacity-60">aucun .glb</div>}
        {models.map((m) => (
          <label key={m.name} className="flex cursor-pointer items-center gap-2 py-0.5">
            <input
              type="checkbox"
              checked={!hidden[m.name]}
              onChange={() => setHidden((h) => ({ ...h, [m.name]: !h[m.name] }))}
            />
            {m.name}
          </label>
        ))}
        <div className="mt-2 text-xs opacity-50">rechargement auto à chaque export</div>
      </div>
    </div>
  );
}
