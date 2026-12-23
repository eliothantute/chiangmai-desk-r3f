import type { Metadata, Viewport } from "next";
import "./globals.css";
import { PRELOAD_MODELS, PRELOAD_TEXTURES } from "@/lib/loading";

const TITLE = "Chiang Mai Setup — Eliot Lab";
const DESCRIPTION = "Diorama 3D interactif d'un bureau à Chiang Mai — porte d'entrée du portfolio d'Eliot Lab, développeur front-end créatif.";
// URL absolue des images d'aperçu (opengraph-image.jpg / twitter-image.jpg) : domaine de production fourni par Vercel
// au build (domaine personnalisé compris), sinon l'URL du déploiement, sinon local
const host = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL;
export const metadata: Metadata = {
  metadataBase: new URL(host ? `https://${host}` : "http://localhost:3100"),
  title: TITLE,
  description: DESCRIPTION,
  openGraph: { title: TITLE, description: DESCRIPTION, type: "website", locale: "fr_FR", siteName: "Eliot Lab" },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION },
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
