import type { Content, StyleDictionary, TDocumentDefinitions } from "pdfmake/interfaces";

import type { PlantillaRenderContext } from "./plantilla-render";

const WATERMARK_OPACITY = 0.1;
/** Márgenes mínimos para aprovechar la hoja. */
const MARGIN: [number, number, number, number] = [36, 12, 36, 22];
/** Logo pequeño: más citaciones por hoja. */
const WATERMARK_LOGO_SIZE = 62;
/** 1.ª citación: posición de la marca de agua. */
const WATERMARK_LOGO_TOP = 50;
const TEXTO_SOLAPE_SOBRE_LOGO = 52;
/** Citaciones tras el troquel: menos hueco arriba del título. */
const WATERMARK_LOGO_TOP_SIGUIENTE = 18;
const TEXTO_SOLAPE_SOBRE_LOGO_SIGUIENTE = 44;
/** Solo la 1.ª citación del flujo (evita solapar bloques). */
const CITACION_MARGEN_SUPERIOR_PRIMERA = -10;
/** Espacio bajo el cierre y encima de la línea de corte. */
const TROQUEL_MARGEN_SUP = 5;
/** Bajo la línea: casi nada; el acercamiento lo hace la citación siguiente. */
const TROQUEL_MARGEN_INF = 0;
/** Tira arriba la citación que sigue al troquel (sin mover la línea). */
const CITACION_MARGEN_DESPUES_TROQUEL = -22;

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
    fontSize: 8,
    bold: true,
    width: "auto",
  });

  return {
    columns: [
      casilla(hasFlag(context, "tema_rendimiento"), "RENDIMIENTO"),
      casilla(hasFlag(context, "tema_comportamiento"), "COMPORTAMIENTO"),
      casilla(hasFlag(context, "tema_otros"), "OTROS"),
    ],
    columnGap: 8,
    margin: [0, 0, 0, 2],
  };
}

const STYLES: StyleDictionary = {
  title: {
    fontSize: 9,
    bold: true,
    alignment: "center",
    margin: [0, 0, 0, 2],
    characterSpacing: 0.3,
  },
  body: {
    fontSize: 8,
    lineHeight: 1.12,
    margin: [0, 0, 0, 2],
  },
  estudiante: {
    fontSize: 8,
    margin: [0, 0, 0, 2],
  },
  pieFecha: {
    fontSize: 7.5,
    alignment: "right",
    margin: [0, 2, 0, 0],
  },
  cierre: {
    fontSize: 7.5,
    bold: true,
    alignment: "center",
    margin: [0, 1, 0, 0],
    characterSpacing: 0.2,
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

/** Línea de troquel al pie del bloque, debajo de «ATTE. DIRECCIÓN…». */
function lineaTroquelAlPie(): Content {
  return {
    canvas: [
      {
        type: "line",
        x1: 0,
        y1: 0,
        x2: 507,
        y2: 0,
        lineWidth: 0.85,
        dash: { length: 5, space: 4 },
      },
    ],
    margin: [0, TROQUEL_MARGEN_SUP, 0, TROQUEL_MARGEN_INF],
  };
}

/** Texto de la citación con logo de fondo centrado en ese bloque. */
function buildCitacionConMarcaDeAgua(
  context: PlantillaRenderContext,
  watermarkDataUri: string | undefined,
  indiceEnFlujo: number,
  hayCitacionDespues: boolean,
): Content {
  const contenido = buildCitacionAulaAbiertaBlock(context);
  const margenSuperior =
    indiceEnFlujo === 0
      ? CITACION_MARGEN_SUPERIOR_PRIMERA
      : CITACION_MARGEN_DESPUES_TROQUEL;
  const margenBloque: [number, number, number, number] = [
    0,
    margenSuperior,
    0,
    0,
  ];

  const capaContenido: Content[] = [...contenido];
  if (hayCitacionDespues) {
    capaContenido.push(lineaTroquelAlPie());
  }

  const esPrimeraEnFlujo = indiceEnFlujo === 0;
  const logoTop = esPrimeraEnFlujo
    ? WATERMARK_LOGO_TOP
    : WATERMARK_LOGO_TOP_SIGUIENTE;
  const solapeTexto = esPrimeraEnFlujo
    ? TEXTO_SOLAPE_SOBRE_LOGO
    : TEXTO_SOLAPE_SOBRE_LOGO_SIGUIENTE;

  if (!watermarkDataUri?.startsWith("data:")) {
    return {
      stack: capaContenido,
      unbreakable: true,
      margin: margenBloque,
    };
  }

  return {
    stack: [
      {
        image: watermarkDataUri,
        width: WATERMARK_LOGO_SIZE,
        height: WATERMARK_LOGO_SIZE,
        opacity: WATERMARK_OPACITY,
        alignment: "center",
        margin: [0, logoTop, 0, 0],
      },
      {
        stack: capaContenido,
        margin: [0, -solapeTexto, 0, 0],
      },
    ],
    unbreakable: true,
    margin: margenBloque,
  };
}

function buildFlujoCitaciones(
  contexts: PlantillaRenderContext[],
  watermarkDataUri?: string,
): Content[] {
  const content: Content[] = [];
  contexts.forEach((context, index) => {
    content.push(
      buildCitacionConMarcaDeAgua(
        context,
        watermarkDataUri,
        index,
        index < contexts.length - 1,
      ),
    );
  });
  return content;
}

export function buildGeneracionPdfDefinition(
  pageContexts: PlantillaRenderContext[],
  watermarkDataUri?: string,
): TDocumentDefinitions {
  return {
    pageSize: "A4",
    pageMargins: MARGIN,
    defaultStyle: { font: "Roboto", fontSize: 8 },
    styles: STYLES,
    content: buildFlujoCitaciones(pageContexts, watermarkDataUri),
  };
}