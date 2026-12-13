/**
 * Roles y matriz de permisos de la Fase 1.
 *
 * La base de datos es la que hace cumplir los permisos (tabla `permisos_rol`
 * + Row Level Security). Este archivo es la misma matriz para la interfaz:
 * decide qué menús y botones se muestran. Si cambias uno, cambia el otro
 * (supabase/seed.sql).
 */

export const ROLES = [
  "super_admin",
  "admin_empresa",
  "gerente_flotilla",
  "capturista",
  "taller",
  "contador",
  "chofer",
  "auditor",
] as const;

export type Rol = (typeof ROLES)[number];

export const NOMBRE_ROL: Record<Rol, string> = {
  super_admin: "Súper administrador",
  admin_empresa: "Administrador de empresa",
  gerente_flotilla: "Gerente de flotilla",
  capturista: "Secretaria / capturista",
  taller: "Jefe de taller",
  contador: "Contador / finanzas",
  chofer: "Chofer",
  auditor: "Consulta / auditor",
};

export const MODULOS = [
  "usuarios",
  "vehiculos",
  "choferes",
  "documentos",
  "inspecciones",
  "combustible",
  "mantenimiento",
  "gastos",
  "rentas",
  "clientes",
  "reportes",
  "configuracion",
  "bitacora",
] as const;

export type Modulo = (typeof MODULOS)[number];

export type Accion = "ver" | "crear" | "editar" | "borrar" | "aprobar";

/**
 * Nivel de acceso, igual que en el plan:
 *  T = total · E = crear y editar · C = capturar · V = ver · P = solo lo propio
 *  PV = solo ver lo propio (chofer en vehículos: consulta sus unidades, no las edita)
 *  PE = ver y editar lo propio, sin dar de alta (chofer en choferes: su expediente)
 *  A = ver, editar y aprobar/validar (gerente y contador en gastos)
 */
type Nivel = "T" | "E" | "C" | "V" | "P" | "PV" | "PE" | "A" | "-";

const NIVEL_ACCIONES: Record<Nivel, Accion[]> = {
  T: ["ver", "crear", "editar", "borrar", "aprobar"],
  A: ["ver", "crear", "editar", "aprobar"],
  E: ["ver", "crear", "editar"],
  C: ["ver", "crear"],
  P: ["ver", "crear", "editar"],
  PV: ["ver"],
  PE: ["ver", "editar"],
  V: ["ver"],
  "-": [],
};

type RolEmpresa = Exclude<Rol, "super_admin">;

//                         admin  gerente capturista taller contador chofer auditor
const MATRIZ: Record<Modulo, Record<RolEmpresa, Nivel>> = {
  usuarios:      fila("T", "V", "-", "-", "-", "-", "V"),
  vehiculos:     fila("T", "T", "E", "V", "V", "PV", "V"),
  choferes:      fila("T", "T", "E", "-", "V", "PE", "V"),
  documentos:    fila("T", "T", "E", "-", "V", "P", "V"),
  inspecciones:  fila("T", "T", "E", "V", "V", "P", "V"),
  combustible:   fila("T", "T", "E", "-", "V", "C", "V"),
  mantenimiento: fila("T", "T", "C", "E", "V", "C", "V"),
  gastos:        fila("T", "A", "E", "C", "A", "C", "V"),
  rentas:        fila("T", "T", "E", "-", "V", "-", "V"),
  clientes:      fila("T", "T", "E", "-", "V", "-", "V"),
  reportes:      fila("T", "V", "V", "V", "V", "-", "V"),
  configuracion: fila("T", "-", "-", "-", "-", "-", "-"),
  bitacora:      fila("T", "V", "-", "-", "-", "-", "V"),
};

function fila(
  admin_empresa: Nivel,
  gerente_flotilla: Nivel,
  capturista: Nivel,
  taller: Nivel,
  contador: Nivel,
  chofer: Nivel,
  auditor: Nivel,
): Record<RolEmpresa, Nivel> {
  return { admin_empresa, gerente_flotilla, capturista, taller, contador, chofer, auditor };
}

/** Módulos que una empresa enciende o apaga. */
export const MODULOS_OPCIONALES: Partial<Record<Modulo, string>> = {
  rentas: "rentas",
  clientes: "rentas",
};

export function puede(rol: Rol, modulo: Modulo, accion: Accion = "ver"): boolean {
  if (rol === "super_admin") return true;
  return NIVEL_ACCIONES[MATRIZ[modulo][rol]].includes(accion);
}

function esPropio(nivel: Nivel): boolean {
  return nivel === "P" || nivel === "PV" || nivel === "PE";
}

export function soloPropios(rol: Rol, modulo: Modulo): boolean {
  return rol !== "super_admin" && esPropio(MATRIZ[modulo][rol]);
}

export function moduloDisponible(modulo: Modulo, modulosActivos: string[]): boolean {
  const requisito = MODULOS_OPCIONALES[modulo];
  return !requisito || modulosActivos.includes(requisito);
}

/** Filas (rol, módulo, acción, solo_propios) para sembrar `permisos_rol`. */
export function filasPermisos() {
  const filas: { rol: RolEmpresa; modulo: Modulo; accion: Accion; soloPropios: boolean }[] = [];
  for (const modulo of MODULOS) {
    for (const [rol, nivel] of Object.entries(MATRIZ[modulo]) as [RolEmpresa, Nivel][]) {
      for (const accion of NIVEL_ACCIONES[nivel]) {
        filas.push({ rol, modulo, accion, soloPropios: esPropio(nivel) });
      }
    }
  }
  return filas;
}
