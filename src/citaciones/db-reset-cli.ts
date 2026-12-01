import { execSync } from "node:child_process";
import { existsSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";

import {
  legacySqlitePathCandidates,
  resolveCitacionesDatabasePath,
  sqliteSidecarPaths,
} from "./sqlite-database-path";

const dbPath = resolveCitacionesDatabasePath();
const paths = new Set([
  ...sqliteSidecarPaths(dbPath),
  ...legacySqlitePathCandidates(),
]);

for (const full of paths) {
  if (existsSync(full)) {
    rmSync(full, { force: true });
    console.log(`Eliminado: ${full}`);
  }
}

mkdirSync(path.dirname(dbPath), { recursive: true });

console.log(
  "Si `next dev` sigue en marcha, detenelo antes del reset (mantiene el SQLite abierto).",
);

execSync("npm run prisma:deploy", { stdio: "inherit" });
execSync("npm run usuario:seed", { stdio: "inherit" });
execSync("npm run plantilla:seed", { stdio: "inherit" });

console.log(`Base recreada en ${dbPath} (usuario + plantilla seed).`);