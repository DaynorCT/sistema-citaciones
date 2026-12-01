import pdfmake from "pdfmake";
import Roboto from "pdfmake/fonts/Roboto.js";

import { buildGeneracionPdfDefinitionForMotor } from "./plantilla-pdf-motores";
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
  motorPdf = "aula_abierta",
): Promise<Buffer> {
  ensurePdfFonts();
  const watermark = resolveFondoCitacionDataUri();
  const docDefinition = buildGeneracionPdfDefinitionForMotor(
    motorPdf,
    pages,
    watermark,
  );
  const buffer = await pdfmake.createPdf(docDefinition).getBuffer();
  return Buffer.from(buffer);
}
