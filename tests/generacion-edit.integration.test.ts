import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SESSION_COOKIE_NAME } from "@/citaciones/session";

const secret = "citaciones-generation-edit-test-secret-32";
const originalEnv: Record<string, string | undefined> = {};
const hoisted = vi.hoisted(() => ({ testDbDir: "" }));

function applyTestSchema(path: string) {
  process.env.DATABASE_URL = `file:${path}`;
  execFileSync(join(import.meta.dirname, "../node_modules/.bin/prisma"), ["db", "push", "--skip-generate"], {
    cwd: join(import.meta.dirname, ".."),
    env: process.env,
    stdio: "pipe",
  });
}

describe("generation edit endpoint", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let handlePatch: typeof import("@/citaciones/generacion-handlers").handlePatchGeneracion;
  let runtime: import("@/citaciones/runtime").CitacionesRuntime;
  let UsuarioSessionService: typeof import("@/citaciones/usuario-session-service").UsuarioSessionService;
  let renderGeneracionPdfBuffer: typeof import("@/citaciones/citacion-pdfmake").renderGeneracionPdfBuffer;

  beforeEach(async () => {
    for (const key of ["DATABASE_URL", "NODE_ENV"]) {
      originalEnv[key] = process.env[key];
    }
    hoisted.testDbDir = mkdtempSync(join(tmpdir(), "citaciones-edit-test-"));
    applyTestSchema(join(hoisted.testDbDir, "edit.db"));
    const g = globalThis as typeof globalThis & { prisma?: unknown };
    delete g.prisma;
    vi.resetModules();
    ({ prisma } = await import("@/lib/prisma"));
    ({ handlePatchGeneracion: handlePatch } = await import("@/citaciones/generacion-handlers"));
    ({ UsuarioSessionService } = await import("@/citaciones/usuario-session-service"));
    ({ renderGeneracionPdfBuffer } = await import("@/citaciones/citacion-pdfmake"));
    const { createCitacionesRuntime } = await import("@/citaciones/runtime");
    runtime = createCitacionesRuntime({
      sessionSecret: secret,
      allowedOrigins: ["http://localhost"],
    });
  });

  afterEach(async () => {
    await prisma?.$disconnect();
    if (hoisted.testDbDir) rmSync(hoisted.testDbDir, { recursive: true, force: true });
    hoisted.testDbDir = "";
    for (const [key, value] of Object.entries(originalEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    vi.restoreAllMocks();
  });

  it("updates only generation details, records modifier, and renders the corrected date/time", async () => {
    const creator = await prisma.usuario.create({
      data: { email: "creator@test.local", nombre: "Creator", hashContrasena: "hash", rol: "admin" },
    });
    const editor = await prisma.usuario.create({
      data: { email: "editor@test.local", nombre: "Editor", hashContrasena: "hash", rol: "admin" },
    });
    const plantilla = await prisma.plantilla.create({
      data: { nombre: "Test", usuarioCreacionId: creator.id, versionActual: 1 },
    });
    const version = await prisma.plantillaVersion.create({
      data: {
        plantillaId: plantilla.id,
        numeroVersion: 1,
        usuarioCreacionId: creator.id,
        proyectoGrapes: "{}",
        html: "",
        css: "",
      },
    });
    const generation = await prisma.generacion.create({
      data: {
        nombre: "Citación original",
        plantillaId: plantilla.id,
        plantillaVersionId: version.id,
        usuarioId: creator.id,
        usuarioCreacionId: creator.id,
        cantidadEstudiantes: 1,
        datosGeneralesJson: JSON.stringify({
          fechaEmision: "2025-12-01",
          fechaReunion: "2025-12-08",
          horaReunion: "10:00",
        }),
      },
    });
    await prisma.generacionDestinatario.create({
      data: {
        generacionId: generation.id,
        orden: 1,
        usuarioCreacionId: creator.id,
        datosJson: JSON.stringify({ nombre: "Ana", referencia: "1° A" }),
      },
    });
    const sessions = new UsuarioSessionService(secret);
    const { token } = await sessions.issue(editor.id);

    const response = await handlePatch(
      new Request(`http://localhost/api/v1/citaciones/generaciones/${generation.id}`, {
        method: "PATCH",
        headers: {
          cookie: `${SESSION_COOKIE_NAME}=${token}`,
          "content-type": "application/json",
          origin: "http://localhost",
        },
        body: JSON.stringify({
          fechaReunion: "2025-12-09",
        }),
      }),
      runtime,
      generation.id,
    );

    expect(response.status, await response.clone().text()).toBe(200);
    const after = await prisma.generacion.findUniqueOrThrow({ where: { id: generation.id } });
    const afterData = JSON.parse(after.datosGeneralesJson) as Record<string, unknown>;
    expect(afterData.fechaReunion).toBe("2025-12-09");
    expect(afterData.fechaEmision).toBe("2025-12-01");
    expect(afterData.horaReunion).toBe("10:00");
    expect(after.plantillaVersionId).toBe(version.id);
    expect(after.usuarioCreacionId).toBe(creator.id);
    expect(after.usuarioModificacionId).toBe(editor.id);

    const destinatario = await prisma.generacionDestinatario.findFirstOrThrow({ where: { generacionId: generation.id } });
    expect(destinatario.datosJson).toContain("Ana");
    expect(destinatario.usuarioModificacionId).toBe(editor.id);

    const pdf = await renderGeneracionPdfBuffer([
      {
        nombre: "Ana",
        referencia: "1° A",
        fecha_emision: String(afterData.fechaEmision),
        fecha_reunion: String(afterData.fechaReunion),
        hora_reunion: String(afterData.horaReunion),
      },
    ]);
    expect(pdf.subarray(0, 5).toString("ascii")).toBe("%PDF-");
    expect(pdf.length).toBeGreaterThan(500);
  });
});
