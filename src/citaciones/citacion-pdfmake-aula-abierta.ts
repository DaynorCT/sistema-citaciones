import type { Content, StyleDictionary, TDocumentDefinitions } from "pdfmake/interfaces";

import { TEXTO_INVITACION_AULA_ABIERTA } from "./plantilla-aula-abierta-kit";
import { plantillaPdfATrozoTexto } from "./plantilla-pdf-texto";
import type { PlantillaRenderContext } from "./plantilla-render";

const WATERMARK_OPACITY = 0.1;
const BODY_FONT_SIZE = 11;
const STUDENT_FONT_SIZE = 9;
/** Márgenes mínimos para aprovechar la hoja; el superior reducido acerca la primera citación al borde. */
const MARGIN: [number, number, number, number] = [36, 0, 36, 22];
/** Logo pequeño: más citaciones por hoja. */
const WATERMARK_LOGO_SIZE = 62;
/** 1.ª citación: posición de la marca de agua. */
const WATERMARK_LOGO_TOP = 68;
const TEXTO_SOLAPE_SOBRE_LOGO = 62;
/** Citaciones tras el troquel: menos hueco arriba del título. */
const WATERMARK_LOGO_TOP_SIGUIENTE = 42;
const TEXTO_SOLAPE_SOBRE_LOGO_SIGUIENTE = 54;
/** Solo la 1.ª citación del flujo (evita solapar bloques). */
const CITACION_MARGEN_SUPERIOR_PRIMERA = -38;
/** Espacio bajo el cierre y encima de la línea de corte. */
const TROQUEL_MARGEN_SUP = 5;
/** Bajo la línea: casi nada; el acercamiento lo hace la citación siguiente. */
const TROQUEL_MARGEN_INF = 0;
/** Tira arriba la citación que sigue al troquel (sin mover la línea). */
const CITACION_MARGEN_DESPUES_TROQUEL = -38;

const MESES_ES = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
] as const;

const DIAS_ES = [
  "domingo",
  "lunes",
  "martes",
  "miércoles",
  "jueves",
  "viernes",
  "sábado",
] as const;

function parseIsoFecha(
  valor: string,
): { anio: number; mes: number; dia: number } | null {
  const trimmed = valor.trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!iso) return null;
  const anio = Number(iso[1]);
  const mes = Number(iso[2]);
  const dia = Number(iso[3]);
  if (mes < 1 || mes > 12 || dia < 1 || dia > 31) return null;
  return { anio, mes, dia };
}

/** Pie derecho: «El Alto, 20 de noviembre de 2026». */
export function formatearFechaEmisionLarga(valor: string): string {
  const trimmed = valor.trim();
  if (!trimmed) return "";
  const partes = parseIsoFecha(trimmed);
  if (!partes) return trimmed;
  return `${partes.dia} de ${MESES_ES[partes.mes - 1]} de ${partes.anio}`;
}

/** Texto de invitación: «LUNES 23 DE NOVIEMBRE» (si viene en ISO). */
/** Hora en formato boliviano: 24 h (`16:00`), sin segundos ni a. m./p. m. */
export function formatearHoraReunionBolivia(valor: string): string {
  const trimmed = valor.trim();
  if (!trimmed) return "";

  const h24 = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(trimmed);
  if (h24) {
    const horas = Number(h24[1]);
    const minutos = h24[2];
    if (horas >= 0 && horas <= 23) {
      return `${String(horas).padStart(2, "0")}:${minutos}`;
    }
  }

  const h12 = /^(\d{1,2}):(\d{2})\s*(a\.?\s*m\.?|p\.?\s*m\.?)$/i.exec(trimmed);
  if (h12) {
    let horas = Number(h12[1]) % 12;
    const minutos = h12[2];
    if (/p/i.test(h12[3])) horas += 12;
    return `${String(horas).padStart(2, "0")}:${minutos}`;
  }

  return trimmed.replace(/\s*a\.?\s*m\.?\s*$/i, "").trim();
}

export function formatearFechaReunionCitacion(valor: string): string {
  const trimmed = valor.trim();
  if (!trimmed) return "";
  const partes = parseIsoFecha(trimmed);
  if (!partes) return trimmed.toUpperCase();
  const fecha = new Date(partes.anio, partes.mes - 1, partes.dia);
  const diaSemana = DIAS_ES[fecha.getDay()] ?? "";
  const cuerpo = `${partes.dia} de ${MESES_ES[partes.mes - 1]}`.toUpperCase();
  return diaSemana ? `${diaSemana.toUpperCase()} ${cuerpo}` : cuerpo;
}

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
  const base = str(context, "citacion_titulo") || "CITACIÓN AULA ABIERTA";
  if (!materia) return base;
  const texto = materia.toUpperCase();
  if (hasFlag(context, "materias_multiples")) return `${base} – ÁREAS ${texto}`;
  return `${base} – ${texto.startsWith("ÁREA") ? texto : `ÁREA ${texto}`}`;
}

function etiquetaTemaPdf(context: PlantillaRenderContext, key: string, defecto: string): string {
  const raw = str(context, key) || defecto;
  return raw.toUpperCase();
}

function temas(context: PlantillaRenderContext): {
  items: { etiqueta: string; marcado: boolean }[];
  tieneMarcados: boolean;
} {
  const marcados = [
    hasFlag(context, "tema_rendimiento"),
    hasFlag(context, "tema_comportamiento"),
    hasFlag(context, "tema_otros"),
  ];
  const otros = etiquetaTemaPdf(context, "etiqueta_tema_otros", "OTROS");
  const detalleOtros = str(context, "texto_otros");
  return {
    items: [
      { etiqueta: etiquetaTemaPdf(context, "etiqueta_tema_rendimiento", "RENDIMIENTO"), marcado: marcados[0] },
      { etiqueta: etiquetaTemaPdf(context, "etiqueta_tema_comportamiento", "COMPORTAMIENTO"), marcado: marcados[1] },
      {
        etiqueta: detalleOtros ? `${otros} (${detalleOtros.toUpperCase()})` : otros,
        marcado: marcados[2],
      },
    ],
    tieneMarcados: marcados.some(Boolean),
  };
}

const CHECKBOX_SIZE = 10;

function casillaTema(marcado: boolean): Content {
  const size = CHECKBOX_SIZE;
  return {
    canvas: [
      {
        type: "rect",
        x: 0.5,
        y: 0.5,
        w: size - 1,
        h: size - 1,
        lineWidth: 1,
        lineColor: "#111827",
      },
      ...(marcado
        ? [
            {
              type: "line" as const,
              x1: 2,
              y1: 2,
              x2: size - 2,
              y2: size - 2,
              lineWidth: 1.4,
              lineColor: "#111827",
            },
            {
              type: "line" as const,
              x1: size - 2,
              y1: 2,
              x2: 2,
              y2: size - 2,
              lineWidth: 1.4,
              lineColor: "#111827",
            },
          ]
        : []),
    ],
    margin: [0, 0, 3, 0],
  };
}

function lineaTema(item: { etiqueta: string; marcado: boolean }): Content {
  return {
    columns: [
      {
        width: CHECKBOX_SIZE,
        stack: [casillaTema(item.marcado)],
        margin: [0, (BODY_FONT_SIZE - CHECKBOX_SIZE) / 2, 0, 0],
      },
      { text: item.etiqueta, fontSize: BODY_FONT_SIZE, bold: true, width: "auto" },
    ],
    columnGap: 4,
  };
}

function textoInvitacion(context: PlantillaRenderContext): Content {
  const institucion = str(context, "institucion_nombre") || "U.E.";
  const fecha = formatearFechaReunionCitacion(str(context, "fecha_reunion"));
  const hora = formatearHoraReunionBolivia(str(context, "hora_reunion"));
  const { tieneMarcados } = temas(context);
  const plantilla =
    str(context, "texto_invitacion") || TEXTO_INVITACION_AULA_ABIERTA;
  const finSin = str(context, "texto_fin_sin_temas") || ".";
  const finCon =
    str(context, "texto_fin_con_temas") || ", para conversar sobre:";
  const fin = tieneMarcados ? finCon : finSin;

  const cuerpo = plantillaPdfATrozoTexto(plantilla, {
    institucion,
    fecha_reunion: fecha,
    hora,
  });

  return {
    text: [...cuerpo, fin],
    style: "body",
  };
}

function lineaTemas(context: PlantillaRenderContext): Content {
  return {
    columns: [
      { width: "*", text: "" },
      {
        width: "auto",
        columns: temas(context).items.map(lineaTema),
        columnGap: 12,
      },
      { width: "*", text: "" },
    ],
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
    fontSize: BODY_FONT_SIZE,
    lineHeight: 1.12,
    margin: [0, 0, 0, 2],
  },
  estudiante: {
    fontSize: STUDENT_FONT_SIZE,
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
  const fechaEmision = formatearFechaEmisionLarga(str(context, "fecha_emision"));
  const lineaPie =
    ciudad && fechaEmision
      ? `${ciudad}, ${fechaEmision}`
      : ciudad || fechaEmision;

  const cierre =
    str(context, "texto_cierre") || "ATTE. DIRECCIÓN Y MAESTRA DE ÁREA";

  const etiquetaNombre = str(context, "etiqueta_nombre") || "Estudiante:";

  const bloque: Content[] = [
    { text: tituloArea(context), style: "title" },
    {
      columns: [
        {
          width: "*",
          text: [
            etiquetaNombre.endsWith(":") ? etiquetaNombre : `${etiquetaNombre}:`,
            " ",
            { text: str(context, "nombre").toUpperCase(), bold: true },
          ],
          style: "estudiante",
        },
        {
          width: "auto",
          text: { text: str(context, "referencia").toUpperCase(), bold: true },
          alignment: "right",
          style: "estudiante",
        },
      ],
    },
    textoInvitacion(context),
  ];

  bloque.push(lineaTemas(context));

  bloque.push(
    { text: lineaPie, style: "pieFecha" },
    { text: cierre.toUpperCase(), style: "cierre" },
  );

  return bloque;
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
    defaultStyle: { font: "Roboto", fontSize: BODY_FONT_SIZE },
    styles: STYLES,
    content: buildFlujoCitaciones(pageContexts, watermarkDataUri),
  };
}