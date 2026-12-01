import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const PRISMA_DIR = path.join(process.cwd(), "prisma");

/** Valor por defecto: `.data/citaciones.db` en la raíz del proyecto. */
const DEFAULT_DATABASE_URL = "file:../.data/citaciones.db";

function readDatabaseUrlFromDotEnv(): string | undefined {
  const envPath = path.join(process.cwd(), ".env");
  if (!existsSync(envPath)) return undefined;
  const content = readFileSync(envPath, "utf8");
  for (const line of content.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    if (trimmed.slice(0, eq).trim() !== "DATABASE_URL") continue;
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    return value;
  }
  return undefined;
}

/**
 * Ruta absoluta del archivo SQLite.
 * Las rutas relativas de `DATABASE_URL` se resuelven igual que Prisma: desde `prisma/`.
 */
export function resolveCitacionesDatabasePath(): string {
  const url =
    process.env.DATABASE_URL ??
    readDatabaseUrlFromDotEnv() ??
    DEFAULT_DATABASE_URL;
  const raw = url.replace(/^file:/, "");
  if (path.isAbsolute(raw)) return raw;
  return path.resolve(PRISMA_DIR, raw);
}

export function sqliteSidecarPaths(dbPath: string): string[] {
  return [dbPath, `${dbPath}-wal`, `${dbPath}-shm`];
}

/** Ubicaciones que dejaron de usarse o que el reset antiguo intentaba borrar. */
export function legacySqlitePathCandidates(): string[] {
  const cwd = process.cwd();
  const bases = ["citaciones.db", "sidn.db"];
  const dirs = [path.join(cwd, ".data"), path.join(cwd, "prisma", ".data")];
  return dirs.flatMap((dir) =>
    bases.flatMap((base) => sqliteSidecarPaths(path.join(dir, base))),
  );
}