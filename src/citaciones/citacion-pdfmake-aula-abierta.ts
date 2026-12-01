import type {
  Content,
  ContextPageSize,
  StyleDictionary,
  TDocumentDefinitions,
} from "pdfmake/interfaces";

import type { PlantillaRenderContext } from "./plantilla-render";

const WATERMARK_OPACITY = 0.11;
const MARGIN: [number, number, number, number] = [52, 56, 52, 56];
const PAGE_BODY_HEIGHT = 841.89 - MARGIN[1] - MARGIN[3];
const DEFAULT_CITACIONES_POR_PAGINA = 2;

function str(context: PlantillaRenderContext, key: string): string {
  const raw = context[key];
  if (raw === undefined || raw === null) return "";
  return String(raw).trim();
}

function hasFlag(context: PlantillaRenderContext, key: string): boolean {
  const raw = str(context, key);
  if (!raw) return false;
  const lower = raw.toLowerCase();
  return raw !== "0" && lower !== "false" && lower !== "no";
}

function tituloArea(context: PlantillaRenderContext): string {
  const materia = str(context, "materia");
  const base = "CITACIÓN AULA ABIERTA";
  if (!materia) return base;
  const area = materia.toUpperCase().startsWith("ÁREA")
    ? materia.toUpperCase()
    : `ÁREA ${materia.toUpperCase()}`;
  return `${base} – ${area}`;
}

function textoInvitacion(context: PlantillaRenderContext): Content {
  const institucion = str(context, "institucion_nombre") || "U.E.";
  const fecha = str(context, "fecha_reunion").toUpperCase();
  const hora = str(context, "hora_reunion").toUpperCase();
  return {
    text: [
      "Se solicita a los padres o tutores del/la estudiante asistir a la Aula Abierta de la ",
      { text: institucion, bold: true },
      ", el día ",
      { text: fecha, bold: true },
      ", a partir de las ",
      { text: `${hora} HORAS`, bold: true },
      ".",
    ],
    style: "body",
  };
}

function lineaTemas(context: PlantillaRenderContext): Content {
  const casilla = (activo: boolean, etiqueta: string) => ({
    text: `[${activo ? "X" : " "}] ${etiqueta}`,
    fontSize: 10,
    bold: true,
    width: "auto",
  });

  return {
    columns: [
      casilla(hasFlag(context, "tema_rendimiento"), "RENDIMIENTO"),
      casilla(hasFlag(context, "tema_comportamiento"), "COMPORTAMIENTO"),
      casilla(hasFlag(context, "tema_otros"), "OTROS"),
    ],
    columnGap: 14,
    margin: [0, 4, 0, 10],
  };
}

function separadorTroquel(): Content {
  return {
    canvas: [
      {
        type: "line",
        x1: 0,
        y1: 0,
        x2: 491,
        y2: 0,
        lineWidth: 0.8,
        dash: { length: 5, space: 4 },
      },
    ],
    margin: [0, 6, 0, 14],
  };
}

const STYLES: StyleDictionary = {
  title: {
    fontSize: 13,
    bold: true,
    alignment: "center",
    margin: [0, 0, 0, 10],
    characterSpacing: 0.5,
  },
  body: {
    fontSize: 11,
    lineHeight: 1.35,
    margin: [0, 0, 0, 8],
  },
  estudiante: {
    fontSize: 11,
    margin: [0, 0, 0, 8],
  },
  pieFecha: {
    fontSize: 10,
    alignment: "right",
    margin: [0, 8, 0, 4],
  },
  cierre: {
    fontSize: 10,
    bold: true,
    alignment: "center",
    margin: [0, 6, 0, 0],
    characterSpacing: 0.3,
  },
};

/** Una citación individual (bloque troquelable). */
export function buildCitacionAulaAbiertaBlock(
  context: PlantillaRenderContext,
): Content[] {
  const ciudad = str(context, "institucion_ciudad");
  const fechaEmision = str(context, "fecha_emision");

  return [
    { text: tituloArea(context), style: "title" },
    {
      columns: [
        {
          width: "*",
          text: [
            "Estudiante: ",
            { text: str(context, "nombre").toUpperCase(), bold: true },
          ],
          style: "estudiante",
        },
        {
          width: "auto",
          text: str(context, "referencia").toUpperCase(),
          bold: true,
          alignment: "right",
          style: "estudiante",
        },
      ],
    },
    textoInvitacion(context),
    lineaTemas(context),
    {
      text: ciudad && fechaEmision ? `${ciudad}, ${fechaEmision}` : fechaEmision,
      style: "pieFecha",
    },
    {
      text: "ATTE. DIRECCIÓN Y MAESTRA DE ÁREA",
      style: "cierre",
    },
  ];
}

/** @deprecated Usar {@link buildCitacionAulaAbiertaBlock}. */
export function buildCitacionAulaAbiertaPageContent(
  context: PlantillaRenderContext,
): Content[] {
  return buildCitacionAulaAbiertaBlock(context);
}

function watermarkBackground(
  watermarkDataUri: string | undefined,
  pageSize: ContextPageSize,
): Content | null {
  if (!watermarkDataUri?.startsWith("data:")) return null;
  const width = pageSize.width * 0.52;
  const height = pageSize.height * 0.38;
  return {
    image: watermarkDataUri,
    width,
    height,
    opacity: WATERMARK_OPACITY,
    absolutePosition: {
      x: (pageSize.width - width) / 2,
      y: pageSize.height * 0.34,
    },
  };
}

function chunkContexts<T>(items: T[], size: number): T[][] {
  const groups: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    groups.push(items.slice(i, i + size));
  }
  return groups;
}

function buildPaginaFisica(
  contexts: PlantillaRenderContext[],
  citacionesPorPagina: number,
): Content {
  const slotHeight = PAGE_BODY_HEIGHT / citacionesPorPagina;
  const bloques: Content[] = [];

  contexts.forEach((context, index) => {
    if (index > 0) bloques.push(separadorTroquel());
    bloques.push({
      stack: buildCitacionAulaAbiertaBlock(context),
      margin: [0, 0, 0, Math.max(0, slotHeight - 220 - (index > 0 ? 26 : 0))],
    });
  });

  return { stack: bloques, unbreakable: true };
}

export function buildGeneracionPdfDefinition(
  pageContexts: PlantillaRenderContext[],
  watermarkDataUri?: string,
  citacionesPorPagina = DEFAULT_CITACIONES_POR_PAGINA,
): TDocumentDefinitions {
  const porPagina = Math.max(1, Math.min(20, Math.floor(citacionesPorPagina)));
  const grupos = chunkContexts(pageContexts, porPagina);
  const content: Content[] = grupos.map((grupo, index) => {
    const pagina = buildPaginaFisica(grupo, porPagina);
    if (index < grupos.length - 1) {
      return {
        stack: [pagina, { text: "", pageBreak: "after" }],
        unbreakable: true,
      };
    }
    return pagina;
  });

  return {
    pageSize: "A4",
    pageMargins: MARGIN,
    defaultStyle: { font: "Roboto", fontSize: 11 },
    styles: STYLES,
    background: watermarkDataUri
      ? (currentPage, pageSize) =>
          watermarkBackground(watermarkDataUri, pageSize)
      : undefined,
    content,
  };
}