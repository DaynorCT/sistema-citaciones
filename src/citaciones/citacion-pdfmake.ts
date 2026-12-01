import pdfmake from "pdfmake";
import Roboto from "pdfmake/fonts/Roboto.js";

import { buildGeneracionPdfDefinition } from "./citacion-pdfmake-aula-abierta";
import { resolveFondoCitacionDataUri } from "./citacion-fondo";
import type { PlantillaRenderContext } from "./plantilla-render";

let fontsRegistered = false;

function ensurePdfFonts(): void {
  if (fontsRegistered) return;
  pdfmake.addFonts(Roboto);
  fontsRegistered = true;
}

export async function renderGeneracionPdfBuffer(
  pages: PlantillaRenderContext[],
  options?: { citacionesPorPagina?: number },
): Promise<Buffer> {
  ensurePdfFonts();
  const watermark = resolveFondoCitacionDataUri();
  const docDefinition = buildGeneracionPdfDefinition(
    pages,
    watermark,
    options?.citacionesPorPagina,
  );
  const buffer = await pdfmake.createPdf(docDefinition).getBuffer();
  return Buffer.from(buffer);
}
