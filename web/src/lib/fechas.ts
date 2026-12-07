/** Fechas de calendario (AAAA-MM-DD) en horario de México. Servidor y navegador. */

const ZONA = "America/Mexico_City";

/**
 * Hoy en México, como AAAA-MM-DD. Solo se llama en el servidor durante una
 * visita (después de leer la sesión); los componentes de cliente lo reciben como prop.
 */
export function hoyMexico(ahora: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: ZONA }).format(ahora);
}

export const FECHA = /^\d{4}-\d{2}-\d{2}$/;

/** ¿Es una fecha real con formato AAAA-MM-DD? (descarta 2026-02-31) */
export function esFecha(valor: string): boolean {
  if (!FECHA.test(valor)) return false;
  const d = new Date(`${valor}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === valor;
}

/** Días entre dos fechas AAAA-MM-DD (fin − inicio). */
export function diasEntre(inicio: string, fin: string): number {
  return Math.round((Date.parse(`${fin}T00:00:00Z`) - Date.parse(`${inicio}T00:00:00Z`)) / 864e5);
}

export function sumarDias(fecha: string, dias: number): string {
  return new Date(Date.parse(`${fecha}T00:00:00Z`) + dias * 864e5).toISOString().slice(0, 10);
}

const formatoCorto = new Intl.DateTimeFormat("es-MX", { dateStyle: "medium", timeZone: "UTC" });

/** "10 dic 2026" a partir de AAAA-MM-DD (sin desfase por zona horaria). */
export function formatoFecha(fecha: string | null | undefined): string {
  return fecha && FECHA.test(fecha) ? formatoCorto.format(new Date(`${fecha}T00:00:00Z`)) : "—";
}
