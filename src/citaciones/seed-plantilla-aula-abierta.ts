import { prisma } from "@/lib/prisma";

export const PLANTILLA_AULA_ABIERTA_NOMBRE = "Citación aula abierta";

const CSS = `
* { box-sizing: border-box; }
body {
  margin: 0;
  font-family: "Segoe UI", system-ui, sans-serif;
  color: #1a1a1a;
  font-size: 11pt;
  line-height: 1.45;
}
.pagina {
  max-width: 210mm;
  margin: 0 auto;
  padding: 14mm 16mm;
}
.citacion {
  position: relative;
  width: 210mm;
  max-width: 100%;
  min-height: 297mm;
  margin: 0 auto 8mm;
  padding: 0;
  border: none;
  background-color: #fff;
  background-image: url("{{fondo_citacion}}");
  background-repeat: no-repeat;
  background-position: center top;
  background-size: 100% 100%;
  -webkit-print-color-adjust: exact;
  print-color-adjust: exact;
}
.citacion-contenido {
  position: relative;
  z-index: 1;
  padding: 12mm 14mm;
  min-height: inherit;
  box-sizing: border-box;
}
.citacion h1 {
  text-align: center;
  font-size: 14pt;
  letter-spacing: 0.04em;
  margin: 0 0 6mm;
}
.meta {
  text-align: center;
  margin-bottom: 8mm;
  font-size: 10pt;
}
.bloque {
  margin: 5mm 0;
}
.temas ul {
  margin: 2mm 0 0 1.2em;
  padding: 0;
}
.firma {
  margin-top: 12mm;
  text-align: center;
}
.firma-linea {
  border-top: 1px solid #333;
  width: 55%;
  margin: 0 auto 2mm;
  padding-top: 2mm;
}
@media print {
  .salto-pagina { break-after: page; page-break-after: always; }
}
`;

const HTML = `
<header class="bloque">
  <h1>CITACIÓN AULA ABIERTA</h1>
  <p class="meta"><strong>{{institucion_nombre}}</strong><br />{{institucion_ciudad}}</p>
  <p class="meta">Fecha de emisión: <strong>{{fecha_emision}}</strong></p>
</header>

<section class="bloque">
  <p>Estimado/a <strong>{{nombre}}</strong> ({{referencia}}):</p>
  <p>{{parrafo_invitacion}}</p>
  <p>Se solicita la asistencia de padres, madres o responsables, y del/la estudiante.</p>
</section>

<section class="bloque temas">
  <p><strong>Temas a tratar:</strong></p>
  <ul>
    {{#if tema_rendimiento}}<li>Rendimiento académico</li>{{/if}}
    {{#if tema_comportamiento}}<li>Comportamiento y convivencia</li>{{/if}}
    {{#if tema_otros}}<li>Otros: {{texto_otros}}</li>{{/if}}
  </ul>
</section>

<section class="bloque">
  <p><strong>Fecha de la reunión:</strong> {{fecha_reunion}}</p>
  <p><strong>Hora:</strong> {{hora_reunion}}</p>
  {{#if lugar_reunion}}
  <p><strong>Lugar:</strong> {{lugar_reunion}}</p>
  {{/if}}
</section>

<section class="bloque">
  <p>{{institucion_datos}}</p>
</section>

<footer class="firma">
  <div class="firma-linea">Firma autoridad / docente</div>
</footer>
`;

const VARIABLES: {
  nombreInterno: string;
  etiqueta: string;
  tipo: string;
  alcance: string;
  obligatorio: boolean;
  orden: number;
  descripcion?: string;
}[] = [
  { nombreInterno: "institucion_nombre", etiqueta: "Institución", tipo: "texto", alcance: "general", obligatorio: true, orden: 0 },
  { nombreInterno: "institucion_ciudad", etiqueta: "Ciudad", tipo: "texto", alcance: "general", obligatorio: false, orden: 1 },
  { nombreInterno: "institucion_datos", etiqueta: "Datos institución", tipo: "texto", alcance: "general", obligatorio: false, orden: 2 },
  { nombreInterno: "fecha_emision", etiqueta: "Fecha emisión", tipo: "fecha", alcance: "general", obligatorio: true, orden: 3 },
  { nombreInterno: "fecha_reunion", etiqueta: "Fecha reunión", tipo: "fecha", alcance: "general", obligatorio: true, orden: 4 },
  { nombreInterno: "hora_reunion", etiqueta: "Hora reunión", tipo: "texto", alcance: "general", obligatorio: true, orden: 5 },
  { nombreInterno: "lugar_reunion", etiqueta: "Lugar", tipo: "texto", alcance: "general", obligatorio: false, orden: 6 },
  { nombreInterno: "tema_rendimiento", etiqueta: "Tema rendimiento", tipo: "booleano", alcance: "general", obligatorio: false, orden: 7 },
  { nombreInterno: "tema_comportamiento", etiqueta: "Tema comportamiento", tipo: "booleano", alcance: "general", obligatorio: false, orden: 8 },
  { nombreInterno: "tema_otros", etiqueta: "Tema otros", tipo: "booleano", alcance: "general", obligatorio: false, orden: 9 },
  { nombreInterno: "texto_otros", etiqueta: "Detalle otros", tipo: "texto", alcance: "general", obligatorio: false, orden: 10 },
  { nombreInterno: "nombre", etiqueta: "Nombre estudiante", tipo: "texto", alcance: "destinatario", obligatorio: true, orden: 20 },
  { nombreInterno: "referencia", etiqueta: "Curso / referencia", tipo: "texto", alcance: "destinatario", obligatorio: true, orden: 21 },
  { nombreInterno: "materia", etiqueta: "Materia", tipo: "texto", alcance: "destinatario", obligatorio: false, orden: 22, descripcion: "Opcional" },
];

export async function ensurePlantillaAulaAbierta(): Promise<
  "created" | "updated" | "unchanged"
> {
  const existing = await prisma.plantilla.findFirst({
    where: { nombre: PLANTILLA_AULA_ABIERTA_NOMBRE, eliminadaEn: null },
  });

  if (!existing) {
    await prisma.$transaction(async (tx) => {
      const plantilla = await tx.plantilla.create({
        data: {
          nombre: PLANTILLA_AULA_ABIERTA_NOMBRE,
          descripcion:
            "Modelo recomendado: reunión de aula abierta con temas RENDIMIENTO / COMPORTAMIENTO / OTROS.",
          activa: true,
          citacionesPorPagina: 2,
          tamanoPagina: "A4",
          orientacion: "vertical",
          versionActual: 1,
        },
      });

      const version = await tx.plantillaVersion.create({
        data: {
          plantillaId: plantilla.id,
          numeroVersion: 1,
          proyectoGrapes: "{}",
          html: HTML.trim(),
          css: CSS.trim(),
        },
      });

      await tx.plantillaVariable.createMany({
        data: VARIABLES.map((v) => ({
          plantillaVersionId: version.id,
          ...v,
          descripcion: v.descripcion ?? null,
        })),
      });
    });
    return "created";
  }

  const version = await prisma.plantillaVersion.findFirst({
    where: {
      plantillaId: existing.id,
      numeroVersion: existing.versionActual,
    },
  });

  if (!version) {
    await prisma.$transaction(async (tx) => {
      const v = await tx.plantillaVersion.create({
        data: {
          plantillaId: existing.id,
          numeroVersion: existing.versionActual || 1,
          proyectoGrapes: "{}",
          html: HTML.trim(),
          css: CSS.trim(),
        },
      });
      await tx.plantillaVariable.deleteMany({
        where: { plantillaVersionId: v.id },
      });
      await tx.plantillaVariable.createMany({
        data: VARIABLES.map((variable) => ({
          plantillaVersionId: v.id,
          ...variable,
          descripcion: variable.descripcion ?? null,
        })),
      });
    });
    return "updated";
  }

  if (version.html.trim() === HTML.trim() && version.css.trim() === CSS.trim()) {
    if (existing.citacionesPorPagina !== 2) {
      await prisma.plantilla.update({
        where: { id: existing.id },
        data: { citacionesPorPagina: 2 },
      });
      return "updated";
    }
    return "unchanged";
  }

  const nextVersion = existing.versionActual + 1;
  await prisma.$transaction(async (tx) => {
    const v = await tx.plantillaVersion.create({
      data: {
        plantillaId: existing.id,
        numeroVersion: nextVersion,
        proyectoGrapes: version.proyectoGrapes,
        html: HTML.trim(),
        css: CSS.trim(),
      },
    });
    await tx.plantillaVariable.createMany({
      data: VARIABLES.map((variable) => ({
        plantillaVersionId: v.id,
        ...variable,
        descripcion: variable.descripcion ?? null,
      })),
    });
    await tx.plantilla.update({
      where: { id: existing.id },
      data: { versionActual: nextVersion, activa: true },
    });
  });

  return "updated";
}
