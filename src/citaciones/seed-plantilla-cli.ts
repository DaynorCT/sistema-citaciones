import {
  ensurePlantillaAulaAbierta,
  PLANTILLA_AULA_ABIERTA_NOMBRE,
} from "./seed-plantilla-aula-abierta";

try {
  const result = await ensurePlantillaAulaAbierta();
  if (result === "created") {
    console.log(`Plantilla dev creada: ${PLANTILLA_AULA_ABIERTA_NOMBRE}`);
  } else if (result === "updated") {
    console.log(`Plantilla dev actualizada: ${PLANTILLA_AULA_ABIERTA_NOMBRE}`);
  } else {
    console.log(`Plantilla dev ya existe: ${PLANTILLA_AULA_ABIERTA_NOMBRE}`);
  }
} catch (error) {
  console.error(
    error instanceof Error
      ? `Seed plantilla falló: ${error.message}`
      : "Seed plantilla falló.",
  );
  process.exitCode = 1;
}
