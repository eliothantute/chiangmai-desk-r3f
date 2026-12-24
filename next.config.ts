import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  turbopack: { root: __dirname },
  // assets 3D / textures / vidéo : cache navigateur 1 jour + revalidation en arrière-plan (noms non hashés :
  // une mise à jour du modèle reste visible au plus tard le lendemain, sans jamais bloquer le rendu)
  async headers() {
    return [
      {
        source: "/:dir(models|textures|videos|music)/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }],
      },
    ];
  },
};

export default nextConfig;
