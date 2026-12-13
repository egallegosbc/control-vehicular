import {
  Camera, ChartColumn, FileText, Fuel, History, IdCard, KeyRound, LayoutDashboard,
  Receipt, Settings, ShieldCheck, Truck, Users, Wrench, type LucideIcon,
} from "lucide-react";

const ICONOS: Record<string, LucideIcon> = {
  Camera, ChartColumn, FileText, Fuel, History, IdCard, KeyRound, LayoutDashboard,
  Receipt, Settings, ShieldCheck, Truck, Users, Wrench,
};

export function Icono({ nombre, className }: { nombre: string; className?: string }) {
  const Componente = ICONOS[nombre] ?? LayoutDashboard;
  return <Componente className={className} aria-hidden />;
}
