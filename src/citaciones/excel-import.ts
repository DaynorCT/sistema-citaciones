import ExcelJS from "exceljs";

import { fechaCalendarioBolivia } from "@/lib/bolivia-fecha";

import type { DestinatarioGeneracion } from "./generacion-schemas";

export type FilaEstudianteExcel = DestinatarioGeneracion;

export interface ResultadoParseExcel {
  filas: FilaEstudianteExcel[];
  advertencias: string[];
}

const HEADER_ALIASES = {
  rude: ["rude"],
  nombre: ["nombre", "estudiante", "alumno", "name"],
  referencia: ["referencia", "curso", "grado", "seccion", "aula"],
  materia: ["materia", "asignatura", "materia_opcional"],
};

type Columna = keyof typeof HEADER_ALIASES;

type GrupoEstudiante = Pick<FilaEstudianteExcel, "nombre" | "referencia"> & {
  primeraFila: number;
  materias: Map<string, string>;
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

function mapHeaders(row: ExcelJS.Row): Partial<Record<Columna, number>> {
  const map: Partial<Record<Columna, number>> = {};
  row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
    const header = normalizeHeader(cell.value);
    if (!header) return;
    for (const [field, aliases] of Object.entries(HEADER_ALIASES)) {
      if (aliases.includes(header)) {
        map[field as Columna] = colNumber;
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

  const { rude: colRude, nombre: colNombre, referencia: colCurso, materia: colMateria } =
    mapHeaders(sheet.getRow(1));
  if (!colRude || !colNombre || !colCurso || !colMateria) {
    return {
      filas: [],
      advertencias: [
        "Faltan columnas obligatorias. Usá los encabezados RUDE, Estudiante, Curso y Materia.",
      ],
    };
  }

  const grupos = new Map<string, GrupoEstudiante>();
  const advertencias: string[] = [];

  sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    if (rowNumber === 1) return;
    const materia = cellText(row.getCell(colMateria).value);
    if (!materia) return;

    const valorRude = row.getCell(colRude).value;
    const rude = typeof valorRude === "string" ? valorRude.trim() : "";
    if (!/^[a-z0-9]+$/i.test(rude)) {
      advertencias.push(
        `Fila ${rowNumber}: ingresá el RUDE como texto, sin espacios internos ni símbolos.`,
      );
      return;
    }

    const nombre = cellText(row.getCell(colNombre).value);
    const referencia = cellText(row.getCell(colCurso).value);
    if (!nombre || !referencia) {
      advertencias.push(`Fila ${rowNumber}: Estudiante y Curso son obligatorios cuando hay Materia.`);
      return;
    }
    const grupo = grupos.get(rude);
    if (grupo && (grupo.nombre !== nombre || grupo.referencia !== referencia)) {
      advertencias.push(
        `Filas ${grupo.primeraFila} y ${rowNumber}: el mismo RUDE tiene distinto estudiante o curso.`,
      );
      return;
    }

    const materias = grupo?.materias ?? new Map<string, string>();
    if (!grupo) grupos.set(rude, { nombre, referencia, primeraFila: rowNumber, materias });
    const claveMateria = materia.normalize("NFC").toLocaleLowerCase("es");
    if (!materias.has(claveMateria)) materias.set(claveMateria, materia);
  });

  if (advertencias.length > 0) return { filas: [], advertencias };

  const filas: FilaEstudianteExcel[] = [];
  for (const { nombre, referencia, materias } of grupos.values()) {
    const lista = [...materias.values()];
    filas.push(
      lista.length > 1
        ? { nombre, referencia, materias: lista }
        : { nombre, referencia, materia: lista[0] },
    );
  }

  if (filas.length === 0) {
    advertencias.push("No se encontraron filas de estudiantes con datos válidos.");
  }

  return { filas, advertencias };
}
