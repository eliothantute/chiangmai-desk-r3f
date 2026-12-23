import { readdir, stat } from "node:fs/promises";
import path from "node:path";

export const dynamic = "force-dynamic";

// Liste les .glb de public/models/glb avec leur date de modif (pour le rechargement auto)
export async function GET() {
  const dir = path.join(process.cwd(), "public/models/glb");
  const files = (await readdir(dir)).filter((f) => f.endsWith(".glb"));
  const models = await Promise.all(
    files.map(async (f) => ({
      name: f.replace(/\.glb$/, ""),
      url: `/models/glb/${f}`,
      mtime: Math.round((await stat(path.join(dir, f))).mtimeMs),
    }))
  );
  return Response.json(models.sort((a, b) => a.name.localeCompare(b.name)));
}
