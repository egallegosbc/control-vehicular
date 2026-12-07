import type { Metadata } from "next";
import Link from "next/link";
import { crearClienteServidor } from "@/lib/supabase/server";
import { obtenerUsuarioActual, puedeVerModulo } from "@/lib/usuario-actual";

export const metadata: Metadata = { title: "Tablero" };

const pesos = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" });

export default async function Tablero() {
  const usuario = await obtenerUsuarioActual();
  const supabase = await crearClienteServidor();
  const hoy = new Date();
  const en30dias = new Date(hoy.getTime() + 30 * 864e5).toISOString().slice(0, 10);
  const inicioMes = new Date(hoy.getFullYear(), hoy.getMonth(), 1).toISOString().slice(0, 10);

  const verRentas = puedeVerModulo(usuario, "rentas");
  const verGastos = puedeVerModulo(usuario, "gastos");

  const [vehiculos, enTaller, porVencer, rentasActivas, gastosMes] = await Promise.all([
    supabase.from("vehiculos").select("id", { count: "exact", head: true }).neq("estado", "baja"),
    supabase.from("vehiculos").select("id", { count: "exact", head: true }).eq("estado", "en_taller"),
    supabase.from("documentos").select("id", { count: "exact", head: true }).lte("vence_el", en30dias),
    verRentas
      ? supabase.from("rentas").select("id", { count: "exact", head: true }).eq("estado", "en_renta")
      : null,
    verGastos ? supabase.from("gastos").select("monto").gte("fecha", inicioMes) : null,
  ]);

  const totalGastos = (gastosMes?.data ?? []).reduce((s, g) => s + Number(g.monto), 0);

  const tarjetas = [
    { titulo: "Unidades activas", valor: String(vehiculos.count ?? 0), href: "/vehiculos" },
    { titulo: "En taller", valor: String(enTaller.count ?? 0), href: "/mantenimiento" },
    { titulo: "Documentos por vencer (30 días)", valor: String(porVencer.count ?? 0), href: "/documentos" },
    ...(verRentas
      ? [{ titulo: "Rentas activas", valor: String(rentasActivas?.count ?? 0), href: "/rentas" }]
      : []),
    ...(verGastos
      ? [{ titulo: "Gastos del mes", valor: pesos.format(totalGastos), href: "/gastos" }]
      : []),
  ];

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold">Hola, {usuario.nombre.split(" ")[0]}</h1>
        <p className="text-sm text-slate-500">Resumen general de tu flotilla</p>
      </header>
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {tarjetas.map((t) => (
          <Link
            key={t.titulo}
            href={t.href}
            className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200 transition hover:ring-red-300"
          >
            <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">{t.titulo}</p>
            <p className="mt-2 text-2xl font-bold">{t.valor}</p>
          </Link>
        ))}
      </section>
    </div>
  );
}
