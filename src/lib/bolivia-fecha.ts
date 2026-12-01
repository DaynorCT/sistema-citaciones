/** Horario oficial de Bolivia (sin horario de verano). */
export const ZONA_HORARIA_BOLIVIA = "America/La_Paz";

/** Fecha calendario `YYYY-MM-DD` en Bolivia (no UTC). */
export function fechaCalendarioBolivia(fecha: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: ZONA_HORARIA_BOLIVIA,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(fecha);
}

/** Hora local boliviana en 24 h (`23:47`). */
export function horaActualBolivia(fecha: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: ZONA_HORARIA_BOLIVIA,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(fecha);
  const hour = parts.find((p) => p.type === "hour")?.value ?? "00";
  const minute = parts.find((p) => p.type === "minute")?.value ?? "00";
  return `${hour.padStart(2, "0")}:${minute.padStart(2, "0")}`;
}