import { EstadoRegistro } from "@prisma/client";

import { jsonResponse } from "@/http/responses";
import { prisma } from "@/lib/prisma";

import { requireCitacionesPermission, requireUsuarioSession } from "./guard";
import { runCitacionesRequest } from "./runner";
import type { CitacionesRuntime } from "./runtime";

export async function handleCitacionesDashboard(
  request: Request,
  runtime: CitacionesRuntime,
): Promise<Response> {
  return runCitacionesRequest(request, runtime, async () => {
    const auth = await requireUsuarioSession(request, runtime);
    requireCitacionesPermission(auth, "dashboard:read");

    const [plantillasActivas, plantillasTotal, generacionesTotal, recientes] =
      await Promise.all([
        prisma.plantilla.count({
          where: { estado: EstadoRegistro.ACTIVO },
        }),
        prisma.plantilla.count(),
        prisma.generacion.count({ where: { estado: EstadoRegistro.ACTIVO } }),
        prisma.generacion.findMany({
          where: { estado: EstadoRegistro.ACTIVO },
          orderBy: { creadoEn: "desc"},
          take: 5,
          select: {
            id: true,
            nombre: true,
            cantidadEstudiantes: true,
            creadoEn: true,
            plantilla: { select: { nombre: true } },
          },
        }),
      ]);

    return jsonResponse({
      plantillas: { activas: plantillasActivas, total: plantillasTotal },
      generaciones: { total: generacionesTotal, recientes },
      generatedAt: runtime.now().toISOString(),
    });
  });
}
