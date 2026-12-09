/** Tipos y reglas de choferes. Se usan en servidor y navegador (sin consultas aquí). */
import { diasEntre } from "./fechas";

/** Tipos de licencia en México. La base solo acepta estas claves (migración 0600). */
export const TIPOS_LICENCIA = [
  { clave: "federal_a", nombre: "Federal A", detalle: "Pasajeros y turismo" },
  { clave: "federal_b", nombre: "Federal B", detalle: "Carga general" },
  { clave: "federal_c", nombre: "Federal C", detalle: "Carga, camión de 2 o 3 ejes" },
  { clave: "federal_d", nombre: "Federal D", detalle: "Chofer guía de turistas" },
  { clave: "federal_e", nombre: "Federal E", detalle: "Materiales y residuos peligrosos" },
  { clave: "federal_f", nombre: "Federal F", detalle: "Puertos y aeropuertos" },
  { clave: "estatal_automovilista", nombre: "Estatal · Automovilista", detalle: "Uso particular" },
  { clave: "estatal_chofer", nombre: "Estatal · Chofer", detalle: "Manejo como empleo" },
  { clave: "estatal_motociclista", nombre: "Estatal · Motociclista", detalle: "Motocicletas" },
] as const;

export type TipoLicencia = (typeof TIPOS_LICENCIA)[number]["clave"];

export function nombreLicencia(clave: string | null): string | null {
  return TIPOS_LICENCIA.find((t) => t.clave === clave)?.nombre ?? null;
}

/** Días antes del vencimiento en que la licencia pasa a "por vencer". */
export const DIAS_AVISO_LICENCIA = 30;

export type EstadoLicencia = "vigente" | "por_vencer" | "vencida" | "sin_dato";

export function estadoLicencia(vence: string | null, hoy: string): { estado: EstadoLicencia; dias: number | null } {
  if (!vence) return { estado: "sin_dato", dias: null };
  const dias = diasEntre(hoy, vence);
  if (dias < 0) return { estado: "vencida", dias };
  if (dias <= DIAS_AVISO_LICENCIA) return { estado: "por_vencer", dias };
  return { estado: "vigente", dias };
}

export const NOMBRE_ESTADO_LICENCIA: Record<EstadoLicencia, string> = {
  vigente: "Vigente",
  por_vencer: "Por vencer",
  vencida: "Vencida",
  sin_dato: "Sin fecha",
};

export const COLOR_ESTADO_LICENCIA: Record<EstadoLicencia, string> = {
  vigente: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  por_vencer: "bg-amber-50 text-amber-800 ring-amber-200",
  vencida: "bg-red-50 text-red-700 ring-red-200",
  sin_dato: "bg-slate-100 text-slate-600 ring-slate-200",
};

/** "Vence en 12 días", "Venció hace 3 días", "Vence hoy". */
export function textoDiasLicencia(dias: number | null): string {
  if (dias === null) return "Sin fecha de vencimiento";
  if (dias === 0) return "Vence hoy";
  if (dias === 1) return "Vence mañana";
  if (dias > 0) return `Vence en ${dias.toLocaleString("es-MX")} días`;
  return dias === -1 ? "Venció ayer" : `Venció hace ${(-dias).toLocaleString("es-MX")} días`;
}

export type Chofer = {
  id: string;
  empresa_id: string;
  sucursal_id: string | null;
  usuario_id: string | null;
  nombre: string;
  telefono: string | null;
  correo: string | null;
  licencia_numero: string | null;
  licencia_tipo: TipoLicencia | null;
  licencia_vence: string | null;
  contacto_emergencia: string | null;
  activo: boolean;
  baja_en: string | null;
  notas: string | null;
  creado_en: string;
};

export const COLUMNAS_CHOFER =
  "id, empresa_id, sucursal_id, usuario_id, nombre, telefono, correo, licencia_numero, licencia_tipo, " +
  "licencia_vence, contacto_emergencia, activo, baja_en, notas, creado_en";
