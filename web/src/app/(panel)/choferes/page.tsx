import type { Metadata } from "next";
import Link from "next/link";
import { Plus, Search } from "lucide-react";
import { EtiquetaLicencia } from "@/components/EtiquetaLicencia";
import { DIAS_AVISO_LICENCIA, estadoLicencia, nombreLicencia, textoDiasLicencia } from "@/lib/choferes";
import { sucursalesDelUsuario } from "@/lib/choferes-servidor";
import { hoyMexico, sumarDias } from "@/lib/fechas";
import { puede } from "@/lib/permisos";
import { crearClienteServidor } from "@/lib/supabase/server";
import { exigirModulo } from "@/lib/usuario-actual";

export const metadata: Metadata = { title: "Choferes" };

const POR_PAGINA = 25;

type FilaChofer = {
  id: string;
  nombre: string;
  telefono: string | null;
  correo: string | null;
  licencia_numero: string | null;
  licencia_tipo: string | null;
  licencia_vence: string | null;
  activo: boolean;
  sucursal: { nombre: string } | null;
  unidades: { count: number }[];
};

const LICENCIAS: [string, string][] = [
  ["atencion", "Por vencer o vencidas"],
  ["por_vencer", `Por vencer (${DIAS_AVISO_LICENCIA} días)`],
  ["vencidas", "Vencidas"],
  ["sin_fecha", "Sin fecha de vencimiento"],
];
const ESTADOS: [string, string][] = [["bajas", "Dados de baja"], ["todos", "Todos"]];

function param(valor: string | string[] | undefined): string {
  return (Array.isArray(valor) ? valor[0] : valor)?.trim() ?? "";
}

export default async function PaginaChoferes({ searchParams }: PageProps<"/choferes">) {
  const usuario = await exigirModulo("choferes");
  const sp = await searchParams;
  const sucursales = await sucursalesDelUsuario(usuario);
  const filtros = {
    q: param(sp.q).slice(0, 60),
    sucursal: sucursales.some((s) => s.id === param(sp.sucursal)) ? param(sp.sucursal) : "",
    licencia: LICENCIAS.some(([v]) => v === param(sp.licencia)) ? param(sp.licencia) : "",
    estado: ESTADOS.some(([v]) => v === param(sp.estado)) ? param(sp.estado) : "",
  };
  const pagina = Math.max(1, Number.parseInt(param(sp.pagina), 10) || 1);
  const hoy = hoyMexico();
  const limiteAviso = sumarDias(hoy, DIAS_AVISO_LICENCIA);

  const supabase = await crearClienteServidor();
  let consulta = supabase
    .from("choferes")
    .select(
      "id, nombre, telefono, correo, licencia_numero, licencia_tipo, licencia_vence, activo, " +
        "sucursal:sucursales(nombre), unidades:vehiculos(count)",
      { count: "exact" },
    );

  // Por omisión solo los activos.
  if (filtros.estado === "") consulta = consulta.eq("activo", true);
  if (filtros.estado === "bajas") consulta = consulta.eq("activo", false);
  if (filtros.sucursal) consulta = consulta.eq("sucursal_id", filtros.sucursal);
  if (filtros.licencia === "atencion") consulta = consulta.lte("licencia_vence", limiteAviso);
  if (filtros.licencia === "por_vencer") consulta = consulta.gte("licencia_vence", hoy).lte("licencia_vence", limiteAviso);
  if (filtros.licencia === "vencidas") consulta = consulta.lt("licencia_vence", hoy);
  if (filtros.licencia === "sin_fecha") consulta = consulta.is("licencia_vence", null);
  if (filtros.q) {
    // Quita los caracteres que tienen significado en el filtro de Supabase.
    const q = filtros.q.replace(/[,()*%\\:"']/g, " ").trim();
    if (q) {
      const like = `%${q}%`;
      consulta = consulta.or(
        ["nombre", "telefono", "correo", "licencia_numero"].map((c) => `${c}.ilike.${like}`).join(","),
      );
    }
  }

  const desde = (pagina - 1) * POR_PAGINA;
  // Las licencias que vencen primero arriba cuando se filtra por licencia; si no, por nombre.
  consulta = filtros.licencia && filtros.licencia !== "sin_fecha"
    ? consulta.order("licencia_vence").order("nombre")
    : consulta.order("nombre");
  // En la vista normal (solo activos), cuántos dados de baja hay, para avisar que existen.
  const [{ data, count, error }, bajas] = await Promise.all([
    consulta.range(desde, desde + POR_PAGINA - 1),
    filtros.estado === ""
      ? supabase.from("choferes").select("id", { count: "exact", head: true }).eq("activo", false)
      : null,
  ]);
  const totalBajas = bajas?.count ?? 0;

  const filas = (data ?? []) as unknown as FilaChofer[];
  const total = count ?? 0;
  const paginas = Math.max(1, Math.ceil(total / POR_PAGINA));
  const puedeCrear = puede(usuario.rol, "choferes", "crear");
  const hayFiltros = Object.values(filtros).some(Boolean);

  const enlacePagina = (n: number) => {
    const p = new URLSearchParams(Object.entries(filtros).filter(([, v]) => v));
    if (n > 1) p.set("pagina", String(n));
    const s = p.toString();
    return s ? `/choferes?${s}` : "/choferes";
  };

  const claseSelect =
    "mt-1 block rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100";

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Choferes</h1>
          <p className="text-sm text-slate-500">Expediente de operadores y vigencia de licencias</p>
        </div>
        {puedeCrear && (
          <Link href="/choferes/nuevo"
            className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-700">
            <Plus className="h-4 w-4" aria-hidden />
            Nuevo chofer
          </Link>
        )}
      </header>

      <form method="get" className="flex flex-wrap items-end gap-3 rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
        <label className="min-w-56 flex-1">
          <span className="text-xs font-medium text-slate-600">Buscar</span>
          <span className="relative mt-1 block">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
            <input name="q" defaultValue={filtros.q} placeholder="Nombre, teléfono, correo o número de licencia"
              className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-sm outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100" />
          </span>
        </label>
        {sucursales.length > 0 && (
          <label>
            <span className="text-xs font-medium text-slate-600">Sucursal</span>
            <select name="sucursal" defaultValue={filtros.sucursal} className={claseSelect}>
              <option value="">Todas</option>
              {sucursales.map((s) => <option key={s.id} value={s.id}>{s.nombre}</option>)}
            </select>
          </label>
        )}
        <label>
          <span className="text-xs font-medium text-slate-600">Licencia</span>
          <select name="licencia" defaultValue={filtros.licencia} className={claseSelect}>
            <option value="">Todas</option>
            {LICENCIAS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
          </select>
        </label>
        <label>
          <span className="text-xs font-medium text-slate-600">Estado</span>
          <select name="estado" defaultValue={filtros.estado} className={claseSelect}>
            <option value="">Activos</option>
            {ESTADOS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
          </select>
        </label>
        <button type="submit"
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-700">
          Filtrar
        </button>
        {hayFiltros && <Link href="/choferes" className="px-2 py-2 text-sm text-slate-500 hover:text-slate-900">Limpiar</Link>}
      </form>

      {error ? (
        <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          No se pudieron cargar los choferes. Intenta de nuevo.
        </p>
      ) : filas.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <p className="text-sm font-medium text-slate-700">
            {hayFiltros ? "Ningún chofer coincide con los filtros." : "Aún no hay choferes registrados."}
          </p>
          {!hayFiltros && puedeCrear && (
            <Link href="/choferes/nuevo" className="mt-3 inline-block text-sm font-semibold text-red-600 hover:text-red-700">
              Dar de alta el primer chofer
            </Link>
          )}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl bg-white shadow-sm ring-1 ring-slate-200">
          <table className="min-w-full text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs font-semibold tracking-wide text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-3">Chofer</th>
                <th className="px-4 py-3">Contacto</th>
                <th className="px-4 py-3">Licencia</th>
                <th className="px-4 py-3">Vigencia</th>
                <th className="px-4 py-3 text-right">Unidades</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filas.map((f) => {
                const lic = estadoLicencia(f.licencia_vence, hoy);
                return (
                  <tr key={f.id} className="transition hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <Link href={`/choferes/${f.id}`} className="font-medium text-slate-900 hover:text-red-600">{f.nombre}</Link>
                      {!f.activo && (
                        <span className="ml-2 inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600 ring-1 ring-slate-200 ring-inset">
                          Baja
                        </span>
                      )}
                      <p className="text-xs text-slate-500">{f.sucursal?.nombre ?? "Sin sucursal"}</p>
                    </td>
                    <td className="px-4 py-3">
                      {f.telefono ?? "—"}
                      {f.correo && <p className="text-xs text-slate-500">{f.correo}</p>}
                    </td>
                    <td className="px-4 py-3">
                      {nombreLicencia(f.licencia_tipo) ?? "—"}
                      {f.licencia_numero && <p className="font-mono text-xs text-slate-500">{f.licencia_numero}</p>}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <EtiquetaLicencia estado={lic.estado} />
                      {lic.dias !== null && <p className="mt-0.5 text-xs text-slate-500">{textoDiasLicencia(lic.dias)}</p>}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">{f.unidades[0]?.count ?? 0}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-sm text-slate-500">
            <span>{total === 1 ? "1 chofer" : `${total.toLocaleString("es-MX")} choferes`}</span>
            {paginas > 1 && (
              <span className="flex items-center gap-3">
                {pagina > 1 && <Link href={enlacePagina(pagina - 1)} className="hover:text-slate-900">← Anterior</Link>}
                <span>Página {pagina} de {paginas}</span>
                {pagina < paginas && <Link href={enlacePagina(pagina + 1)} className="hover:text-slate-900">Siguiente →</Link>}
              </span>
            )}
          </div>
        </div>
      )}

      {totalBajas > 0 && (
        <p className="text-sm text-slate-500">
          {totalBajas === 1 ? "1 chofer dado de baja no aparece en esta lista" : `${totalBajas} choferes dados de baja no aparecen en esta lista`}
          {" · "}
          <Link href="/choferes?estado=bajas" className="font-medium text-red-600 hover:text-red-700">Ver</Link>
        </p>
      )}
    </div>
  );
}
