import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";

import { buildCitacionAulaAbiertaBlock } from "@/citaciones/citacion-pdfmake-aula-abierta";
import { parseEstudiantesExcel } from "@/citaciones/excel-import";
import { buildRenderContextDestinatario } from "@/citaciones/generacion-context";
import { destinatarioGeneracionSchema } from "@/citaciones/generacion-schemas";

const headers = ["RUDE", "Estudiante", "Curso", "Materia"];
const ana = ["0001A", "Ana Pérez", "3.º A"];

async function importar(rows: (string | number)[][], columns = headers) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Citaciones");
  sheet.addRows([columns, ...rows]);
  const bytes = await workbook.xlsx.writeBuffer();
  return parseEstudiantesExcel(new Uint8Array(bytes));
}

describe("importación de citaciones por RUDE", () => {
  it("agrupa desde dos materias distintas y no mezcla homónimos", async () => {
    const result = await importar([
      [...ana, "Física"],
      [...ana, " física "],
      ["1A", "Ana Pérez", "3.º A", "Filosofía"],
      [...ana, "Química"],
      ["", "Luis López", "3.º A", " "],
    ]);

    expect(result).toEqual({
      filas: [
        { nombre: "Ana Pérez", referencia: "3.º A", materias: ["Física", "Química"] },
        { nombre: "Ana Pérez", referencia: "3.º A", materia: "Filosofía" },
      ],
      advertencias: [],
    });
    const [multiple, single] = result.filas.map((fila) =>
      buildRenderContextDestinatario(destinatarioGeneracionSchema.parse(fila)),
    );
    expect(multiple).toMatchObject({
      materia: "Física y Química",
      parrafo_invitacion: "En el marco de las asignaturas Física y Química, se cita a reunión de aula abierta.",
    });
    expect(single.parrafo_invitacion).toBe(
      "En el marco de la asignatura Filosofía, se cita a reunión de aula abierta.",
    );
    const multipleBlock = buildCitacionAulaAbiertaBlock(multiple);
    expect(multipleBlock[0]).toEqual({
      text: "CITACIÓN AULA ABIERTA – ÁREAS FÍSICA Y QUÍMICA",
      style: "title",
    });
    expect(JSON.stringify(multipleBlock)).not.toContain(ana[0]);
    expect(buildCitacionAulaAbiertaBlock(single)[0]).toEqual({
      text: "CITACIÓN AULA ABIERTA – ÁREA FILOSOFÍA",
      style: "title",
    });
  });

  it.each(["", 123])("bloquea todo el archivo si una fila con materia no trae RUDE como texto (%s)", async (rude) => {
    const result = await importar([[...ana, "Física"], [rude, "Luis López", "3.º A", "Química"]]);
    expect(result).toEqual({
      filas: [],
      advertencias: ["Fila 3: ingresá el RUDE como texto, sin espacios internos ni símbolos."],
    });
  });

  it.each([
    ["Otra Persona", "3.º A"],
    ["Ana Pérez", "3.º B"],
  ])("bloquea un RUDE con datos contradictorios (%s, %s)", async (nombre, curso) => {
    const result = await importar([[...ana, "Física"], [ana[0], nombre, curso, "Química"]]);
    expect(result).toEqual({
      filas: [],
      advertencias: ["Filas 2 y 3: el mismo RUDE tiene distinto estudiante o curso."],
    });
  });

  it("bloquea la importación si una fila citada no identifica al estudiante por completo", async () => {
    expect(await importar([[...ana, "Física"], ["0002A", "", "3.º A", "Química"]])).toEqual({
      filas: [],
      advertencias: ["Fila 3: Estudiante y Curso son obligatorios cuando hay Materia."],
    });
  });

  it("indica las columnas requeridas si falta RUDE", async () => {
    expect(await importar([["Ana Pérez", "3.º A", "Física"]], headers.slice(1))).toEqual({
      filas: [],
      advertencias: ["Faltan columnas obligatorias. Usá los encabezados RUDE, Estudiante, Curso y Materia."],
    });
  });
});
