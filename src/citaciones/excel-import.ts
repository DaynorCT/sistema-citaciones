import ExcelJS from "exceljs";

import { fechaCalendarioBolivia } from "@/lib/bolivia-fecha";

export interface FilaEstudianteExcel {
  nombre: string;
  referencia: string;
  materia?: string;
}

export interface ResultadoParseExcel {
  filas: FilaEstudianteExcel[];
  advertencias: string[];
}

const HEADER_ALIASES: Record<keyof FilaEstudianteExcel, string[]> = {
  nombre: ["nombre", "estudiante", "alumno", "name"],
  referencia: ["referencia", "curso", "grado", "seccion", "sección", "aula"],
  materia: ["materia", "asignatura", "materia_opcional"],
};

function normalizeHeader(value: unknown): string {
  return String(value ?? "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function cellText(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "object" && "text" in value && value.text) {
    return String(value.text).trim();
  }
  if (value instanceof Date) {
    return fechaCalendarioBolivia(value);
  }
  return String(value).trim();
}

function mapHeaders(
  row: ExcelJS.Row,
): Partial<Record<keyof FilaEstudianteExcel, number>> {
  const map: Partial<Record<keyof FilaEstudianteExcel, number>> = {};
  row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
    const header = normalizeHeader(cell.value);
    if (!header) return;
    for (const [field, aliases] of Object.entries(HEADER_ALIASES)) {
      if (aliases.includes(header)) {
        map[field as keyof FilaEstudianteExcel] = colNumber;
      }
    }
  });
  return map;
}

export async function parseEstudiantesExcel(
  bytes: ArrayBuffer | Uint8Array,
): Promise<ResultadoParseExcel> {
  const workbook = new ExcelJS.Workbook();
  const data = bytes instanceof ArrayBuffer ? new Uint8Array(bytes) : bytes;
  // ExcelJS typings expect Node Buffer; Uint8Array is valid at runtime.
  await workbook.xlsx.load(data as unknown as ExcelJS.Buffer);

  const sheet = workbook.worksheets[0];
  if (!sheet) {
    return { filas: [], advertencias: ["El archivo no contiene hojas."] };
  }

  const headerRow = sheet.getRow(1);
  const columnas = mapHeaders(headerRow);
  const advertencias: string[] = [];

  if (!columnas.nombre || !columnas.referencia) {
    return {
      filas: [],
      advertencias: [
        "Faltan columnas obligatorias. Use encabezados: nombre, referencia (o curso). Materia es opcional.",
      ],
    };
  }

  const filas: FilaEstudianteExcel[] = [];

  sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    if (rowNumber === 1) return;
    const nombre = cellText(row.getCell(columnas.nombre!).value);
    const referencia = cellText(row.getCell(columnas.referencia!).value);
    if (!nombre && !referencia) return;

    if (!nombre || !referencia) {
      advertencias.push(
        `Fila ${rowNumber} ignorada: nombre y referencia son obligatorios.`,
      );
      return;
    }

    const materia = columnas.materia
      ? cellText(row.getCell(columnas.materia).value)
      : "";

    filas.push({
      nombre,
      referencia,
      ...(materia ? { materia } : {}),
    });
  });

  if (filas.length === 0 && advertencias.length === 0) {
    advertencias.push("No se encontraron filas de estudiantes con datos válidos.");
  }

  return { filas, advertencias };
}
