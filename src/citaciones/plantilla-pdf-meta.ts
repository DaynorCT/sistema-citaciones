import type { PlantillaRenderContext } from "./plantilla-render";

type ProyectoGrapesDoc = { pdf?: Record<string, string> };

function parseProyectoGrapes(proyectoGrapes: string): ProyectoGrapesDoc {
  if (!proyectoGrapes.trim()) return {};
  try {
    const parsed = JSON.parse(proyectoGrapes) as ProyectoGrapesDoc;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

/** Textos del PDF editables vía `proyectoGrapes.pdf` en PlantillaVersion. */
export function contextoPdfDesdePlantilla(
  proyectoGrapes: string,
): PlantillaRenderContext {
  const parsed = parseProyectoGrapes(proyectoGrapes);
  if (!parsed.pdf || typeof parsed.pdf !== "object") return {};
  const out: PlantillaRenderContext = {};
  for (const [key, value] of Object.entries(parsed.pdf)) {
    if (typeof value === "string" && value.trim()) out[key] = value.trim();
  }
  return out;
}

export function pdfCamposDesdePlantilla(
  proyectoGrapes: string,
): Record<string, string> {
  const ctx = contextoPdfDesdePlantilla(proyectoGrapes);
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(ctx)) {
    if (value !== undefined && value !== null) out[key] = String(value);
  }
  return out;
}

export function mergePdfEnProyectoGrapes(
  proyectoGrapes: string,
  pdf: Record<string, string | undefined>,
): string {
  const doc = parseProyectoGrapes(proyectoGrapes);
  const next: Record<string, string> = { ...(doc.pdf ?? {}) };
  for (const [key, value] of Object.entries(pdf)) {
    if (value === undefined) continue;
    const trimmed = value.trim();
    if (trimmed) next[key] = trimmed;
    else delete next[key];
  }
  return JSON.stringify({ ...doc, pdf: next });
}