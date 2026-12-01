import type {
  Content,
  ContextPageSize,
  StyleDictionary,
  TDocumentDefinitions,
} from "pdfmake/interfaces";

import type { PlantillaRenderContext } from "./plantilla-render";

const WATERMARK_OPACITY = 0.11;
const MARGIN: [number, number, number, number] = [52, 56, 52, 56];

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

const STYLES: StyleDictionary = {
  title: {
    fontSize: 14,
    bold: true,
    alignment: "center",
    margin: [0, 0, 0, 8],
    characterSpacing: 1,
  },
  meta: {
    fontSize: 10,
    alignment: "center",
    margin: [0, 0, 0, 6],
  },
  body: {
    fontSize: 11,
    lineHeight: 1.35,
    margin: [0, 0, 0, 8],
  },
  signature: {
    fontSize: 10,
    alignment: "center",
    margin: [48, 32, 48, 0],
  },
};

export function buildCitacionAulaAbiertaPageContent(
  context: PlantillaRenderContext,
): Content[] {
  const temas: string[] = [];
  if (hasFlag(context, "tema_rendimiento")) {
    temas.push("Rendimiento académico");
  }
  if (hasFlag(context, "tema_comportamiento")) {
    temas.push("Comportamiento y convivencia");
  }
  if (hasFlag(context, "tema_otros")) {
    const extra = str(context, "texto_otros");
    temas.push(extra ? `Otros: ${extra}` : "Otros");
  }

  const items: Content[] = [
    { text: "CITACIÓN AULA ABIERTA", style: "title" },
    {
      text: [
        { text: str(context, "institucion_nombre") || "Institución educativa", bold: true },
        str(context, "institucion_ciudad")
          ? `\n${str(context, "institucion_ciudad")}`
          : "",
      ],
      style: "meta",
    },
    {
      text: `Fecha de emisión: ${str(context, "fecha_emision")}`,
      style: "meta",
    },
    {
      text: `Estimado/a ${str(context, "nombre")} (${str(context, "referencia")}):`,
      style: "body",
    },
    {
      text:
        str(context, "parrafo_invitacion") ||
        "Se cita a reunión de aula abierta.",
      style: "body",
    },
    {
      text: "Se solicita la asistencia de padres, madres o responsables, y del/la estudiante.",
      style: "body",
    },
  ];

  if (temas.length > 0) {
    items.push(
      { text: "Temas a tratar:", style: "body", bold: true },
      { ul: temas, style: "body", margin: [8, 0, 0, 8] },
    );
  }

  items.push(
    { text: `Fecha de la reunión: ${str(context, "fecha_reunion")}`, style: "body" },
    { text: `Hora: ${str(context, "hora_reunion")}`, style: "body" },
  );

  const lugar = str(context, "lugar_reunion");
  if (lugar) {
    items.push({ text: `Lugar: ${lugar}`, style: "body" });
  }

  const institucionDatos = str(context, "institucion_datos");
  if (institucionDatos) {
    items.push({ text: institucionDatos, style: "body" });
  }

  items.push({
    text: "_______________________________\nFirma autoridad / docente",
    style: "signature",
  });

  return items;
}

function watermarkBackground(
  watermarkDataUri: string | undefined,
  pageSize: ContextPageSize,
): Content | null {
  if (!watermarkDataUri?.startsWith("data:")) return null;
  const width = pageSize.width * 0.55;
  const height = pageSize.height * 0.42;
  return {
    image: watermarkDataUri,
    width,
    height,
    opacity: WATERMARK_OPACITY,
    absolutePosition: {
      x: (pageSize.width - width) / 2,
      y: pageSize.height * 0.3,
    },
  };
}

export function buildGeneracionPdfDefinition(
  pageContexts: PlantillaRenderContext[],
  watermarkDataUri?: string,
): TDocumentDefinitions {
  const content: Content[] = [];

  pageContexts.forEach((context, index) => {
    content.push(...buildCitacionAulaAbiertaPageContent(context));
    if (index < pageContexts.length - 1) {
      content.push({ text: "", pageBreak: "after" });
    }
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
