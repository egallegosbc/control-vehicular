/** Tipos y reglas de documentos y seguros. Servidor y navegador (sin consultas aquí). */
import type { EstadoVencimiento } from "./vencimientos";

export const COBERTURAS = [
  { clave: "amplia", nombre: "Amplia" },
  { clave: "limitada", nombre: "Limitada" },
  { clave: "rc", nombre: "Responsabilidad civil" },
] as const;

export type Cobertura = (typeof COBERTURAS)[number]["clave"];

export function nombreCobertura(clave: string | null): string | null {
  return COBERTURAS.find((c) => c.clave === clave)?.nombre ?? null;
}

/** ¿El tipo de documento es un seguro? (los catálogos los edita cada empresa, se reconoce por el nombre) */
export function esSeguro(nombreTipo: string | null | undefined): boolean {
  return !!nombreTipo && /p[oó]liza|seguro/i.test(nombreTipo);
}

export const DIAS_AVISO_DOCUMENTO = 30;

export type Documento = {
  id: string;
  empresa_id: string;
  vehiculo_id: string | null;
  chofer_id: string | null;
  tipo_id: string | null;
  descripcion: string | null;
  numero: string | null;
  proveedor: string | null;
  costo: number | null;
  vigente_desde: string | null;
  vence_el: string | null;
  dias_aviso: number;
  cobertura: Cobertura | null;
  deducible: string | null;
  telefono_siniestros: string | null;
  notas: string | null;
  renueva_a: string | null;
  reemplazado: boolean;
  creado_en: string;
};

/** Documento con el estado y los nombres relacionados (vista documentos_resumen). */
export type DocumentoResumen = Documento & {
  estado_vencimiento: EstadoVencimiento;
  archivos: number;
  tipo: { nombre: string } | null;
  vehiculo: { nombre: string } | null;
  chofer: { nombre: string } | null;
};

export const COLUMNAS_DOCUMENTO =
  "id, empresa_id, vehiculo_id, chofer_id, tipo_id, descripcion, numero, proveedor, costo, vigente_desde, vence_el, " +
  "dias_aviso, cobertura, deducible, telefono_siniestros, notas, renueva_a, reemplazado, creado_en";

/** Columnas de la vista con nombres relacionados (vehículo, chofer y tipo). */
export const COLUMNAS_RESUMEN =
  `${COLUMNAS_DOCUMENTO}, estado_vencimiento, archivos, ` +
  "tipo:catalogos(nombre), vehiculo:vehiculos(nombre), chofer:choferes(nombre)";

/** "Póliza de seguro · Seguro anual" */
export function tituloDocumento(d: Pick<DocumentoResumen, "tipo" | "descripcion">): string {
  return [d.tipo?.nombre, d.descripcion].filter(Boolean).join(" · ") || "Documento";
}
