import type { Metadata, Viewport } from "next";
import "./globals.css";
import { PRELOAD_MODELS, PRELOAD_TEXTURES } from "@/lib/loading";

export const metadata: Metadata = {
  title: "Chiang Mai Setup — Eliot Lab",
  description: "Diorama 3D interactif d'un bureau à Chiang Mai — porte d'entrée du portfolio d'Eliot Lab.",
};
export const viewport: Viewport = { themeColor: "#eae6df" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <head>
        {/* les assets de la scène partent avec le HTML, en parallèle du JS. Modèles : fetch direct dont le buffer est remis
            au cache de three (un <link rel=preload as=fetch> n'est pas réutilisé par Safari → double téléchargement) */}
        <script
          dangerouslySetInnerHTML={{
            __html: `window.__glb={};${JSON.stringify(PRELOAD_MODELS)}.forEach(function(u){window.__glb[u]=fetch(u).then(function(r){return r.ok?r.arrayBuffer():null}).catch(function(){return null})})`,
          }}
        />
        {PRELOAD_TEXTURES.map((h) => <link key={h} rel="preload" href={h} as="image" crossOrigin="anonymous" />)}
      </head>
      <body>{children}</body>
    </html>
  );
}
