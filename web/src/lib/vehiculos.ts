/** Constantes y tipos de vehículos. Se usan en servidor y navegador (sin consultas aquí). */

export const ESTADOS_VEHICULO = ["activo", "en_renta", "en_taller", "fuera_servicio", "baja"] as const;
export type EstadoVehiculo = (typeof ESTADOS_VEHICULO)[number];

export const NOMBRE_ESTADO: Record<EstadoVehiculo, string> = {
  activo: "Activo",
  en_renta: "En renta",
  en_taller: "En taller",
  fuera_servicio: "Fuera de servicio",
  baja: "Baja",
};

export const COLOR_ESTADO: Record<EstadoVehiculo, string> = {
  activo: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  en_renta: "bg-sky-50 text-sky-700 ring-sky-200",
  en_taller: "bg-amber-50 text-amber-700 ring-amber-200",
  fuera_servicio: "bg-slate-100 text-slate-700 ring-slate-300",
  baja: "bg-red-50 text-red-700 ring-red-200",
};

/**
 * Estados que se pueden elegir a mano en el formulario.
 * "En renta" lo pone el módulo de Rentas y "Baja" el botón de baja.
 */
export const ESTADOS_EDITABLES = ["activo", "en_taller", "fuera_servicio"] as const satisfies readonly EstadoVehiculo[];

export function esEstadoVehiculo(valor: string): valor is EstadoVehiculo {
  return (ESTADOS_VEHICULO as readonly string[]).includes(valor);
}

export type Vehiculo = {
  id: string;
  empresa_id: string;
  sucursal_id: string | null;
  nombre: string;
  tipo_id: string | null;
  marca: string | null;
  modelo: string | null;
  anio: number | null;
  placa: string | null;
  vin: string | null;
  color: string | null;
  kilometraje_actual: number;
  tarifa_diaria: number | null;
  estado: EstadoVehiculo;
  chofer_id: string | null;
  notas: string | null;
  creado_en: string;
};

export type Opcion = { id: string; nombre: string };

export type OpcionesVehiculo = {
  tipos: Opcion[];
  sucursales: Opcion[];
  choferes: Opcion[];
};

/** Catálogos para filtros y formulario: tipos de unidad, sucursales visibles y choferes activos. */
export const formatoKm = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 1 });
export const formatoPesos = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" });
