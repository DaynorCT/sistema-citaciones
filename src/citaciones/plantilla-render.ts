export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export type PlantillaRenderContext = Record<
  string,
  string | boolean | number | null | undefined
>;

function isTruthy(value: PlantillaRenderContext[string]): boolean {
  if (value === true) return true;
  if (value === false || value === null || value === undefined) return false;
  const text = String(value).trim().toLowerCase();
  if (!text || text === "false" || text === "0" || text === "no") return false;
  return true;
}

const IF_BLOCK_RE = /\{\{#if\s+([a-zA-Z0-9_]+)\}\}([\s\S]*?)\{\{\/if\}\}/g;

/**
 * Sustituye variables en plantillas HTML (p. ej. GrapesJS futuro).
 * La generación publicada usa pdfmake, no este render completo.
 */
export function renderPlantillaHtml(
  html: string,
  context: PlantillaRenderContext,
): string {
  let out = html;
  for (let pass = 0; pass < 12; pass += 1) {
    const next = out.replace(IF_BLOCK_RE, (_, key: string, inner: string) =>
      isTruthy(context[key]) ? inner : "",
    );
    if (next === out) break;
    out = next;
  }

  return out.replace(/\{\{([a-zA-Z0-9_]+)\}\}/g, (_, key: string) => {
    const val = context[key];
    if (val === undefined || val === null) return "";
    return escapeHtml(String(val));
  });
}
