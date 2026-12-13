/** Inspección de la unidad con fotos. Servidor y navegador (sin consultas aquí). Ver migración 0800. */

export const ANGULOS = [
  { clave: "frente", nombre: "Frente", obligatoria: true, guia: "De frente, que se vean defensa, faros y placa." },
  { clave: "atras", nombre: "Atrás", obligatoria: true, guia: "Por detrás, con defensa, calaveras y placa." },
  { clave: "izquierdo", nombre: "Lado izquierdo", obligatoria: true, guia: "Lado del conductor completo, de defensa a defensa." },
  { clave: "derecho", nombre: "Lado derecho", obligatoria: true, guia: "Lado del copiloto completo, de defensa a defensa." },
  { clave: "tablero", nombre: "Tablero (km)", obligatoria: true, guia: "Con el motor encendido: que se lean el kilometraje y la gasolina." },
  { clave: "llantas", nombre: "Llantas", obligatoria: false, guia: "Opcional. Una o varias fotos de las llantas." },
  { clave: "otro", nombre: "Otra foto", obligatoria: false, guia: "Opcional. Golpes, rayones o lo que quieras dejar registrado." },
] as const;

export type Angulo = (typeof ANGULOS)[number]["clave"];

export const OBLIGATORIAS = ANGULOS.filter((a) => a.obligatoria).length;

export function esAngulo(v: string): v is Angulo {
  return ANGULOS.some((a) => a.clave === v);
}

export const PUNTOS_REVISION = [
  { clave: "luces", nombre: "Luces" },
  { clave: "llantas", nombre: "Llantas y presión" },
  { clave: "niveles", nombre: "Niveles (aceite, agua, frenos)" },
  { clave: "limpieza", nombre: "Limpieza" },
  { clave: "refaccion", nombre: "Llanta de refacción" },
  { clave: "herramienta", nombre: "Herramienta (gato, llave)" },
] as const;

export type PuntoRevision = (typeof PUNTOS_REVISION)[number]["clave"];
export type Revision = Partial<Record<PuntoRevision, "bien" | "mal">>;

export const NIVELES_GASOLINA = [
  { clave: "reserva", nombre: "Reserva" },
  { clave: "cuarto", nombre: "¼" },
  { clave: "medio", nombre: "½" },
  { clave: "tres_cuartos", nombre: "¾" },
  { clave: "lleno", nombre: "Lleno" },
] as const;

export function nombreGasolina(clave: string | null): string | null {
  return NIVELES_GASOLINA.find((n) => n.clave === clave)?.nombre ?? null;
}

export type Momento = "general" | "salida" | "regreso";

export const NOMBRE_MOMENTO: Record<Momento, string> = {
  general: "General",
  salida: "Salida de renta",
  regreso: "Regreso de renta",
};

export type Inspeccion = {
  id: string;
  empresa_id: string;
  vehiculo_id: string;
  renta_id: string | null;
  momento: Momento;
  fecha: string;
  kilometraje: number;
  gasolina: string | null;
  revision: Revision;
  danos: string | null;
  con_pendientes: boolean;
  registrado_por: string | null;
  creado_en: string;
};

/** Inspección con lo que calcula la vista y los nombres relacionados. */
export type InspeccionResumen = Inspeccion & {
  fotos: number;
  obligatorias: number;
  vehiculo: { nombre: string; kilometraje_actual: number } | null;
  renta: { folio: number } | null;
  autor: { nombre: string } | null;
};

export const COLUMNAS_INSPECCION =
  "id, empresa_id, vehiculo_id, renta_id, momento, fecha, kilometraje, gasolina, revision, danos, con_pendientes, " +
  "registrado_por, creado_en, fotos, obligatorias, vehiculo:vehiculos(nombre, kilometraje_actual), renta:rentas(folio), autor:perfiles(nombre)";

/** Estado para mostrar: faltan fotos obligatorias, con pendientes o sin novedad. */
export function estadoInspeccion(i: Pick<InspeccionResumen, "obligatorias" | "con_pendientes">): {
  texto: string; color: string;
} {
  if (i.obligatorias < OBLIGATORIAS) {
    return { texto: `Faltan fotos (${i.obligatorias}/${OBLIGATORIAS})`, color: "bg-slate-100 text-slate-700 ring-slate-300" };
  }
  if (i.con_pendientes) return { texto: "Con pendientes", color: "bg-amber-50 text-amber-800 ring-amber-200" };
  return { texto: "Sin novedad", color: "bg-emerald-50 text-emerald-700 ring-emerald-200" };
}

const formatoFechaHora = new Intl.DateTimeFormat("es-MX", {
  dateStyle: "medium", timeStyle: "short", timeZone: "America/Mexico_City",
});

export function fechaHora(iso: string): string {
  return formatoFechaHora.format(new Date(iso));
}
