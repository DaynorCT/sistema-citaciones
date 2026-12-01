import type { Content } from "pdfmake/interfaces";

/** Convierte plantilla con `{{variables}}` y `**negrita**` a trozos pdfmake. */
export function plantillaPdfATrozoTexto(
  plantilla: string,
  valores: Record<string, string>,
): Content[] {
  const sustituido = plantilla.replace(
    /\{\{([a-zA-Z0-9_]+)\}\}/g,
    (_, key: string) => valores[key] ?? "",
  );

  const trozos: Content[] = [];
  const re = /\*\*([^*]+)\*\*/g;
  let lastIndex = 0;
  for (const match of sustituido.matchAll(re)) {
    const index = match.index ?? 0;
    if (index > lastIndex) {
      trozos.push(sustituido.slice(lastIndex, index));
    }
    trozos.push({ text: match[1], bold: true });
    lastIndex = index + match[0].length;
  }
  if (lastIndex < sustituido.length) {
    trozos.push(sustituido.slice(lastIndex));
  }
  return trozos;
}