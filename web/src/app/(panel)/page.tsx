import type { Metadata } from "next";
import Link from "next/link";
import { DIAS_AVISO_LICENCIA } from "@/lib/choferes";
import { hoyMexico, sumarDias } from "@/lib/fechas";
import { OBLIGATORIAS } from "@/lib/inspecciones";
import { crearClienteServidor } from "@/lib/supabase/server";
import { obtenerUsuarioActual, puedeVerModulo } from "@/lib/usuario-actual";

export const metadata: Metadata = { title: "Tablero" };

const pesos = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" });

export default async function Tablero() {
  const usuario = await obtenerUsuarioActual();
  const supabase = await crearClienteServidor();
  const hoy = new Date();
  const inicioMes = new Date(hoy.getFullYear(), hoy.getMonth(), 1).toISOString().slice(0, 10);

  const verRentas = puedeVerModulo(usuario, "rentas");
  const verGastos = puedeVerModulo(usuario, "gastos");
  const verChoferes = puedeVerModulo(usuario, "choferes");
  const verInspecciones = puedeVerModulo(usuario, "inspecciones");
  const avisoLicencias = sumarDias(hoyMexico(hoy), DIAS_AVISO_LICENCIA);

  const [vehiculos, enTaller, porVencer, rentasActivas, gastosMes, licencias, conPendientes] = await Promise.all([
    supabase.from("vehiculos").select("id", { count: "exact", head: true }).neq("estado", "baja"),
    supabase.from("vehiculos").select("id", { count: "exact", head: true }).eq("estado", "en_taller"),
    // Documentos vigentes (sin renovar) que ya vencieron o están dentro de sus días de aviso.
    puedeVerModulo(usuario, "documentos")
      ? supabase.from("documentos_resumen").select("id", { count: "exact", head: true })
          .eq("reemplazado", false).in("estado_vencimiento", ["por_vencer", "vencido"])
      : null,
    verRentas
      ? supabase.from("rentas").select("id", { count: "exact", head: true }).eq("estado", "en_renta")
      : null,
    verGastos ? supabase.from("gastos").select("monto").gte("fecha", inicioMes) : null,
    // Choferes activos con la licencia vencida o por vencer.
    verChoferes
      ? supabase.from("choferes").select("id", { count: "exact", head: true })
          .eq("activo", true).lte("licencia_vence", avisoLicencias)
      : null,
    // Unidades cuya última inspección tiene algo en Mal, daños anotados o le faltan fotos.
    verInspecciones
      ? supabase.from("inspecciones_ultimas").select("id", { count: "exact", head: true })
          .or(`con_pendientes.eq.true,obligatorias.lt.${OBLIGATORIAS}`)
      : null,
  ]);

  const totalGastos = (gastosMes?.data ?? []).reduce((s, g) => s + Number(g.monto), 0);

  const tarjetas = [
    { titulo: "Unidades activas", valor: String(vehiculos.count ?? 0), href: "/vehiculos" },
    { titulo: "En taller", valor: String(enTaller.count ?? 0), href: "/mantenimiento" },
    ...(porVencer
      ? [{ titulo: "Documentos por vencer o vencidos", valor: String(porVencer.count ?? 0), href: "/documentos?estado=atencion" }]
      : []),
    ...(verChoferes
      ? [{ titulo: "Licencias por vencer o vencidas", valor: String(licencias?.count ?? 0), href: "/choferes?licencia=atencion" }]
      : []),
    ...(verInspecciones
      ? [{ titulo: "Unidades con pendientes de inspección", valor: String(conPendientes?.count ?? 0), href: "/inspecciones?ultima=si&estado=atencion" }]
      : []),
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
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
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
