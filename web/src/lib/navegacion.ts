import type { Modulo } from "./permisos";

export type ElementoMenu = {
  href: string;
  etiqueta: string;
  modulo: Modulo | null; // null = visible para todos (tablero)
  icono: string; // nombre del ícono de lucide-react
  grupo: "General" | "Flotilla" | "Operación" | "Rentas" | "Administración";
};

/** Menú lateral. Cada usuario solo ve lo que su rol y su empresa permiten. */
export const MENU: ElementoMenu[] = [
  { href: "/", etiqueta: "Tablero", modulo: null, icono: "LayoutDashboard", grupo: "General" },
  { href: "/vehiculos", etiqueta: "Vehículos", modulo: "vehiculos", icono: "Truck", grupo: "Flotilla" },
  { href: "/choferes", etiqueta: "Choferes", modulo: "choferes", icono: "IdCard", grupo: "Flotilla" },
  { href: "/documentos", etiqueta: "Documentos y seguros", modulo: "documentos", icono: "FileText", grupo: "Flotilla" },
  { href: "/inspecciones", etiqueta: "Inspecciones", modulo: "inspecciones", icono: "Camera", grupo: "Flotilla" },
  { href: "/combustible", etiqueta: "Combustible", modulo: "combustible", icono: "Fuel", grupo: "Operación" },
  { href: "/mantenimiento", etiqueta: "Mantenimiento", modulo: "mantenimiento", icono: "Wrench", grupo: "Operación" },
  { href: "/gastos", etiqueta: "Gastos y costos", modulo: "gastos", icono: "Receipt", grupo: "Operación" },
  { href: "/rentas", etiqueta: "Rentas", modulo: "rentas", icono: "KeyRound", grupo: "Rentas" },
  { href: "/clientes", etiqueta: "Clientes", modulo: "clientes", icono: "Users", grupo: "Rentas" },
  { href: "/reportes", etiqueta: "Reportes y KPIs", modulo: "reportes", icono: "ChartColumn", grupo: "Administración" },
  { href: "/usuarios", etiqueta: "Usuarios y roles", modulo: "usuarios", icono: "ShieldCheck", grupo: "Administración" },
  { href: "/bitacora", etiqueta: "Bitácora", modulo: "bitacora", icono: "History", grupo: "Administración" },
  { href: "/configuracion", etiqueta: "Configuración", modulo: "configuracion", icono: "Settings", grupo: "Administración" },
];
