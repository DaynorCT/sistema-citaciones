import type { TDocumentDefinitions } from "pdfmake/interfaces";

import { buildGeneracionPdfDefinition } from "./citacion-pdfmake-aula-abierta";
import {
  PDF_MOTOR_AULA_ABIERTA,
  PLANTILLA_AULA_ABIERTA_PDF,
} from "./plantilla-aula-abierta-kit";
import { contextoPdfDesdePlantilla } from "./plantilla-pdf-meta";
import type { PlantillaRenderContext } from "./plantilla-render";

export function motorPdfDesdeProyecto(proyectoGrapes: string): string {
  const ctx = contextoPdfDesdePlantilla(proyectoGrapes);
  const motor = ctx.motor;
  if (typeof motor === "string" && motor.trim()) return motor.trim();
  return PLANTILLA_AULA_ABIERTA_PDF.motor;
}

export function buildGeneracionPdfDefinitionForMotor(
  motor: string,
  pages: PlantillaRenderContext[],
  watermarkDataUri?: string,
): TDocumentDefinitions {
  switch (motor) {
    case PDF_MOTOR_AULA_ABIERTA:
      return buildGeneracionPdfDefinition(pages, watermarkDataUri);
    default:
      return buildGeneracionPdfDefinition(pages, watermarkDataUri);
  }
}