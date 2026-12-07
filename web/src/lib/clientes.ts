/** Tipos de clientes. Se usan en servidor y navegador (sin consultas aquí). */

export type Cliente = {
  id: string;
  empresa_id: string;
  nombre: string;
  telefono: string | null;
  correo: string | null;
  identificacion: string | null;
  licencia: string | null;
  rfc: string | null;
  razon_social: string | null;
  regimen_fiscal: string | null;
  codigo_postal_fiscal: string | null;
  limite_credito: number;
  bloqueado: boolean;
  motivo_bloqueo: string | null;
  bloqueado_en: string | null;
  notas: string | null;
  creado_en: string;
};

/** Cliente con lo que calcula la vista clientes_resumen. */
export type ClienteResumen = Cliente & {
  rentas: number;
  por_cobrar: number;
  ultima_renta: string | null;
};

export const COLUMNAS_CLIENTE =
  "id, empresa_id, nombre, telefono, correo, identificacion, licencia, rfc, razon_social, regimen_fiscal, " +
  "codigo_postal_fiscal, limite_credito, bloqueado, motivo_bloqueo, bloqueado_en, notas, creado_en";

/** ¿Con este saldo nuevo el cliente rebasa su límite? (0 = sin límite definido) */
export function rebasaLimite(limite: number, porCobrar: number, saldoNuevo: number): boolean {
  return limite > 0 && porCobrar + saldoNuevo > limite;
}
