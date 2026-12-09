/** Constantes, tipos y cálculos de rentas. Se usan en servidor y navegador (sin consultas aquí). */

import { diasEntre } from "./fechas";
import type { Opcion } from "./vehiculos";

export const ESTADOS_RENTA = ["reservada", "en_renta", "devuelta", "cancelada"] as const;
export type EstadoRenta = (typeof ESTADOS_RENTA)[number];

export const NOMBRE_ESTADO_RENTA: Record<EstadoRenta, string> = {
  reservada: "Reservada",
  en_renta: "En renta",
  devuelta: "Devuelta",
  cancelada: "Cancelada",
};

export const COLOR_ESTADO_RENTA: Record<EstadoRenta, string> = {
  reservada: "bg-violet-50 text-violet-700 ring-violet-200",
  en_renta: "bg-sky-50 text-sky-700 ring-sky-200",
  devuelta: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  cancelada: "bg-slate-100 text-slate-600 ring-slate-300",
};

export function esEstadoRenta(valor: string): valor is EstadoRenta {
  return (ESTADOS_RENTA as readonly string[]).includes(valor);
}

/** IVA en México. Más adelante será configurable por empresa. */
export const TASA_IVA = 16;

/** Igual que la base: mínimo 1 día; del 10 al 13 son 3 días. */
export function diasDeRenta(inicio: string, fin: string): number {
  return Math.max(diasEntre(inicio, fin), 1);
}

const redondear = (n: number) => Math.round(n * 100) / 100;

/** Mismas fórmulas que la vista rentas_resumen. */
export function calcularImporte({ dias, tarifa, cargosExtra = 0, aplicaIva, tasaIva = TASA_IVA }: {
  dias: number;
  tarifa: number;
  cargosExtra?: number;
  aplicaIva: boolean;
  tasaIva?: number;
}) {
  const subtotal = redondear(tarifa * dias);
  const importe = redondear(subtotal + cargosExtra);
  const iva = aplicaIva ? redondear(importe * tasaIva / 100) : 0;
  const total = redondear(importe * (1 + (aplicaIva ? tasaIva / 100 : 0)));
  return { subtotal, importe, iva, total };
}

export type Renta = {
  id: string;
  empresa_id: string;
  folio: number;
  vehiculo_id: string;
  cliente_id: string | null;
  destino_id: string | null;
  estado: EstadoRenta;
  fecha_inicio: string;
  fecha_fin: string;
  km_salida: number | null;
  km_regreso: number | null;
  tarifa_diaria: number;
  dias: number;
  subtotal: number;
  aplica_iva: boolean;
  tasa_iva: number;
  deposito: number;
  cargos_extra: number;
  notas: string | null;
  creado_en: string;
  importe: number;
  iva: number;
  total: number;
  pagado: number;
};

export type UnidadRentable = Opcion & {
  estado: string;
  tarifa_diaria: number | null;
  kilometraje_actual: number;
  sucursal: string | null;
};

export type ClienteOpcion = Opcion & {
  telefono: string | null;
  bloqueado: boolean;
  /** 0 = sin límite definido. */
  limite_credito: number;
  por_cobrar: number;
};

export type OpcionesRenta = {
  unidades: UnidadRentable[];
  clientes: ClienteOpcion[];
  destinos: Opcion[];
  formasPago: Opcion[];
};
