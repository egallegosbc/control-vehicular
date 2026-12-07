"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ElementoMenu } from "@/lib/navegacion";
import { Icono } from "./Icono";

export function MenuLateral({ elementos, empresa }: { elementos: ElementoMenu[]; empresa: string }) {
  const ruta = usePathname();
  const grupos = [...new Set(elementos.map((e) => e.grupo))];

  return (
    <aside className="flex w-64 shrink-0 flex-col bg-slate-900 text-slate-200">
      <div className="flex items-center gap-3 border-b border-slate-800 px-5 py-4">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-red-600 text-white">
          <Icono nombre="Truck" className="h-5 w-5" />
        </div>
        <div className="leading-tight">
          <p className="text-sm font-semibold text-white">Control Vehicular</p>
          <p className="truncate text-xs text-slate-400">{empresa}</p>
        </div>
      </div>

      {/* pb-14 deja libre la esquina inferior izquierda para el crédito de EE Solutions */}
      <nav className="flex-1 space-y-5 overflow-y-auto px-3 pt-4 pb-14">
        {grupos.map((grupo) => (
          <div key={grupo}>
            <p className="px-3 pb-1 text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
              {grupo}
            </p>
            {elementos
              .filter((e) => e.grupo === grupo)
              .map((e) => {
                const activo = e.href === "/" ? ruta === "/" : ruta.startsWith(e.href);
                return (
                  <Link
                    key={e.href}
                    href={e.href}
                    className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition ${
                      activo ? "bg-red-600 text-white" : "text-slate-300 hover:bg-slate-800 hover:text-white"
                    }`}
                  >
                    <Icono nombre={e.icono} className="h-4 w-4" />
                    {e.etiqueta}
                  </Link>
                );
              })}
          </div>
        ))}
      </nav>
    </aside>
  );
}
