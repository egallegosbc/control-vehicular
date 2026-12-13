import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { TablaInspecciones } from "@/components/TablaInspecciones";
import { COLUMNAS_INSPECCION, NOMBRE_MOMENTO, OBLIGATORIAS, type InspeccionResumen } from "@/lib/inspecciones";
import { normalizarInspeccion } from "@/lib/inspecciones-servidor";
import { puede } from "@/lib/permisos";
import { crearClienteServidor } from "@/lib/supabase/server";
import { exigirModulo } from "@/lib/usuario-actual";
import type { Opcion } from "@/lib/vehiculos";

export const metadata: Metadata = { title: "Inspecciones" };

const POR_PAGINA = 25;

const ESTADOS: [string, string][] = [
  ["atencion", "Con pendientes o faltan fotos"],
  ["pendientes", "Con pendientes"],
  ["faltan_fotos", "Faltan fotos"],
  ["sin_novedad", "Sin novedad"],
];
const MOMENTOS = Object.entries(NOMBRE_MOMENTO);

const AVISOS: Record<string, string> = { eliminada: "La inspección se eliminó junto con sus fotos." };

function param(valor: string | string[] | undefined): string {
  return (Array.isArray(valor) ? valor[0] : valor)?.trim() ?? "";
}

export default async function PaginaInspecciones({ searchParams }: PageProps<"/inspecciones">) {
  const usuario = await exigirModulo("inspecciones");
  const sp = await searchParams;
  const supabase = await crearClienteServidor();
  const { data: unidadesData } = await supabase.from("vehiculos").select("id, nombre").order("nombre");
  const unidades = (unidadesData ?? []) as Opcion[];

  const filtros = {
    unidad: unidades.some((u) => u.id === param(sp.unidad)) ? param(sp.unidad) : "",
    estado: ESTADOS.some(([v]) => v === param(sp.estado)) ? param(sp.estado) : "",
    momento: MOMENTOS.some(([v]) => v === param(sp.momento)) ? param(sp.momento) : "",
    ultima: param(sp.ultima) === "si" ? "si" : "",
  };
  const pagina = Math.max(1, Number.parseInt(param(sp.pagina), 10) || 1);

  // "Solo la última de cada unidad": cómo está hoy cada unidad activa.
  let consulta = supabase
    .from(filtros.ultima ? "inspecciones_ultimas" : "inspecciones_resumen")
    .select(COLUMNAS_INSPECCION, { count: "exact" });
  if (filtros.unidad) consulta = consulta.eq("vehiculo_id", filtros.unidad);
  if (filtros.momento) consulta = consulta.eq("momento", filtros.momento);
  if (filtros.estado === "atencion") consulta = consulta.or(`con_pendientes.eq.true,obligatorias.lt.${OBLIGATORIAS}`);
  if (filtros.estado === "pendientes") consulta = consulta.eq("con_pendientes", true);
  if (filtros.estado === "faltan_fotos") consulta = consulta.lt("obligatorias", OBLIGATORIAS);
  if (filtros.estado === "sin_novedad") consulta = consulta.eq("con_pendientes", false).gte("obligatorias", OBLIGATORIAS);

  const desde = (pagina - 1) * POR_PAGINA;
  const { data, count, error } = await consulta.order("fecha", { ascending: false }).range(desde, desde + POR_PAGINA - 1);

  const inspecciones = ((data ?? []) as unknown as InspeccionResumen[]).map(normalizarInspeccion);
  const total = count ?? 0;
  const paginas = Math.max(1, Math.ceil(total / POR_PAGINA));
  const puedeCrear = puede(usuario.rol, "inspecciones", "crear");
  const hayFiltros = Object.values(filtros).some(Boolean);
  const aviso = AVISOS[param(sp.aviso)];

  const enlacePagina = (n: number) => {
    const p = new URLSearchParams(Object.entries(filtros).filter(([, v]) => v));
    if (n > 1) p.set("pagina", String(n));
    const s = p.toString();
    return s ? `/inspecciones?${s}` : "/inspecciones";
  };

  const claseSelect =
    "mt-1 block rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100";

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Inspecciones</h1>
          <p className="text-sm text-slate-500">Estado de cada unidad con fotos, kilometraje y revisión rápida</p>
        </div>
        {puedeCrear && (
          <Link href="/inspecciones/nuevo"
            className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-700">
            <Plus className="h-4 w-4" aria-hidden />
            Nueva inspección
          </Link>
        )}
      </header>

      {aviso && <p role="status" className="rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{aviso}</p>}

      <form method="get" className="flex flex-wrap items-end gap-3 rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
        <label>
          <span className="text-xs font-medium text-slate-600">Unidad</span>
          <select name="unidad" defaultValue={filtros.unidad} className={claseSelect}>
            <option value="">Todas</option>
            {unidades.map((u) => <option key={u.id} value={u.id}>{u.nombre}</option>)}
          </select>
        </label>
        <label>
          <span className="text-xs font-medium text-slate-600">Estado</span>
          <select name="estado" defaultValue={filtros.estado} className={claseSelect}>
            <option value="">Todos</option>
            {ESTADOS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
          </select>
        </label>
        <label>
          <span className="text-xs font-medium text-slate-600">Tipo</span>
          <select name="momento" defaultValue={filtros.momento} className={claseSelect}>
            <option value="">Todos</option>
            {MOMENTOS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-2 pb-2 text-sm text-slate-700">
          <input type="checkbox" name="ultima" value="si" defaultChecked={!!filtros.ultima}
            className="h-4 w-4 rounded border-slate-300 accent-red-600" />
          Solo la última de cada unidad
        </label>
        <button type="submit"
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-700">
          Filtrar
        </button>
        {hayFiltros && <Link href="/inspecciones" className="px-2 py-2 text-sm text-slate-500 hover:text-slate-900">Limpiar</Link>}
      </form>

      {error ? (
        <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          No se pudieron cargar las inspecciones. Intenta de nuevo.
        </p>
      ) : inspecciones.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <p className="text-sm font-medium text-slate-700">
            {hayFiltros ? "Ninguna inspección coincide con los filtros." : "Aún no hay inspecciones registradas."}
          </p>
          {!hayFiltros && puedeCrear && (
            <Link href="/inspecciones/nuevo" className="mt-3 inline-block text-sm font-semibold text-red-600 hover:text-red-700">
              Hacer la primera inspección
            </Link>
          )}
        </div>
      ) : (
        <div>
          <TablaInspecciones inspecciones={inspecciones} mostrarUnidad />
          <div className="flex items-center justify-between px-1 py-3 text-sm text-slate-500">
            <span>{total === 1 ? "1 inspección" : `${total.toLocaleString("es-MX")} inspecciones`}</span>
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
    </div>
  );
}
