import { readFileSync, existsSync } from "node:fs";
import path from "node:path";

import { CITACIONES_LOGO_SRC } from "@/lib/citaciones-branding";

const DEFAULT_PUBLIC_PATH = path.join(
  process.cwd(),
  "public",
  "logo-citacion.jpg",
);
const FALLBACK_ASSET_PATH = path.join(
  process.cwd(),
  "src",
  "asset",
  "logo-citacion.jpg",
);

let cachedDataUri: string | null = null;

/** Incrusta el fondo en HTML descargado; fallback a ruta pública. */
export function resolveFondoCitacionDataUri(): string {
  if (cachedDataUri) return cachedDataUri;

  const filePath = existsSync(DEFAULT_PUBLIC_PATH)
    ? DEFAULT_PUBLIC_PATH
    : existsSync(FALLBACK_ASSET_PATH)
      ? FALLBACK_ASSET_PATH
      : null;

  if (!filePath) {
    cachedDataUri = CITACIONES_LOGO_SRC;
    return cachedDataUri;
  }

  const bytes = readFileSync(filePath);
  cachedDataUri = `data:image/jpeg;base64,${bytes.toString("base64")}`;
  return cachedDataUri;
}
