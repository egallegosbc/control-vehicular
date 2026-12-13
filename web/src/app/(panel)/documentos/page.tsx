import type { Metadata } from "next";
import Link from "next/link";
import { Plus, Search } from "lucide-react";
import { TablaDocumentos } from "@/components/TablaDocumentos";
import { COLUMNAS_RESUMEN, type DocumentoResumen } from "@/lib/documentos";
import { normalizarDocumento } from "@/lib/documentos-servidor";
import { hoyMexico } from "@/lib/fechas";
import { puede } from "@/lib/permisos";
import { crearClienteServidor } from "@/lib/supabase/server";
import { exigirModulo } from "@/lib/usuario-actual";
import type { Opcion } from "@/lib/vehiculos";

export const metadata: Metadata = { title: "Documentos y seguros" };

const POR_PAGINA = 25;

const ESTADOS: [string, string][] = [
  ["atencion", "Por vencer o vencidos"],
  ["por_vencer", "Por vencer"],
  ["vencido", "Vencidos"],
  ["vigente", "Vigentes"],
  ["sin_fecha", "Sin fecha"],
];
const DE: [string, string][] = [["vehiculos", "Unidades"], ["choferes", "Choferes"]];

const AVISOS: Record<string, string> = { eliminado: "El documento se eliminó junto con sus archivos." };

function param(valor: string | string[] | undefined): string {
  return (Array.isArray(valor) ? valor[0] : valor)?.trim() ?? "";
}

export default async function PaginaDocumentos({ searchParams }: PageProps<"/documentos">) {
  const usuario = await exigirModulo("documentos");
  const sp = await searchParams;
  const supabase = await crearClienteServidor();
  const { data: tiposData } = await supabase
    .from("catalogos").select("id, nombre").eq("tipo", "tipo_documento").order("orden").order("nombre");
  const tipos = (tiposData ?? []) as Opcion[];

  const filtros = {
    q: param(sp.q).slice(0, 60),
    tipo: tipos.some((t) => t.id === param(sp.tipo)) ? param(sp.tipo) : "",
    de: DE.some(([v]) => v === param(sp.de)) ? param(sp.de) : "",
    estado: ESTADOS.some(([v]) => v === param(sp.estado)) ? param(sp.estado) : "",
    historico: param(sp.historico) === "si" ? "si" : "",
  };
  const pagina = Math.max(1, Number.parseInt(param(sp.pagina), 10) || 1);
  const hoy = hoyMexico();

  let consulta = supabase.from("documentos_resumen").select(COLUMNAS_RESUMEN, { count: "exact" });
  // Por omisión no se muestran los documentos ya renovados (histórico).
  if (!filtros.historico) consulta = consulta.eq("reemplazado", false);
  if (filtros.tipo) consulta = consulta.eq("tipo_id", filtros.tipo);
  if (filtros.de === "vehiculos") consulta = consulta.not("vehiculo_id", "is", null);
  if (filtros.de === "choferes") consulta = consulta.not("chofer_id", "is", null);
  if (filtros.estado === "atencion") consulta = consulta.in("estado_vencimiento", ["por_vencer", "vencido"]);
  else if (filtros.estado) consulta = consulta.eq("estado_vencimiento", filtros.estado);
  if (filtros.q) {
    // Quita los caracteres que tienen significado en el filtro de Supabase.
    const q = filtros.q.replace(/[,()*%\\:"']/g, " ").trim();
    if (q) {
      const like = `%${q}%`;
      consulta = consulta.or(["descripcion", "numero", "proveedor"].map((c) => `${c}.ilike.${like}`).join(","));
    }
  }

  const desde = (pagina - 1) * POR_PAGINA;
  const { data, count, error } = await consulta
    .order("vence_el", { ascending: true, nullsFirst: false })
    .order("creado_en", { ascending: false })
    .range(desde, desde + POR_PAGINA - 1);

  const documentos = ((data ?? []) as unknown as DocumentoResumen[]).map(normalizarDocumento);
  const total = count ?? 0;
  const paginas = Math.max(1, Math.ceil(total / POR_PAGINA));
  const puedeCrear = puede(usuario.rol, "documentos", "crear");
  const hayFiltros = Object.values(filtros).some(Boolean);
  const aviso = AVISOS[param(sp.aviso)];

  const enlacePagina = (n: number) => {
    const p = new URLSearchParams(Object.entries(filtros).filter(([, v]) => v));
    if (n > 1) p.set("pagina", String(n));
    const s = p.toString();
    return s ? `/documentos?${s}` : "/documentos";
  };

  const claseSelect =
    "mt-1 block rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100";

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Documentos y seguros</h1>
          <p className="text-sm text-slate-500">Pólizas, tarjetas de circulación, verificaciones, permisos y licencias</p>
        </div>
        {puedeCrear && (
          <Link href="/documentos/nuevo"
            className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-700">
            <Plus className="h-4 w-4" aria-hidden />
            Nuevo documento
          </Link>
        )}
      </header>

      {aviso && <p role="status" className="rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{aviso}</p>}

      <form method="get" className="flex flex-wrap items-end gap-3 rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
        <label className="min-w-56 flex-1">
          <span className="text-xs font-medium text-slate-600">Buscar</span>
          <span className="relative mt-1 block">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
            <input name="q" defaultValue={filtros.q} placeholder="Descripción, número o proveedor"
              className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-sm outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100" />
          </span>
        </label>
        <label>
          <span className="text-xs font-medium text-slate-600">Tipo</span>
          <select name="tipo" defaultValue={filtros.tipo} className={claseSelect}>
            <option value="">Todos</option>
            {tipos.map((t) => <option key={t.id} value={t.id}>{t.nombre}</option>)}
          </select>
        </label>
        <label>
          <span className="text-xs font-medium text-slate-600">De</span>
          <select name="de" defaultValue={filtros.de} className={claseSelect}>
            <option value="">Unidades y choferes</option>
            {DE.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
          </select>
        </label>
        <label>
          <span className="text-xs font-medium text-slate-600">Vigencia</span>
          <select name="estado" defaultValue={filtros.estado} className={claseSelect}>
            <option value="">Todas</option>
            {ESTADOS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-2 pb-2 text-sm text-slate-700">
          <input type="checkbox" name="historico" value="si" defaultChecked={!!filtros.historico}
            className="h-4 w-4 rounded border-slate-300 accent-red-600" />
          Incluir renovados
        </label>
        <button type="submit"
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-700">
          Filtrar
        </button>
        {hayFiltros && <Link href="/documentos" className="px-2 py-2 text-sm text-slate-500 hover:text-slate-900">Limpiar</Link>}
      </form>

      {error ? (
        <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          No se pudieron cargar los documentos. Intenta de nuevo.
        </p>
      ) : documentos.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <p className="text-sm font-medium text-slate-700">
            {hayFiltros ? "Ningún documento coincide con los filtros." : "Aún no hay documentos registrados."}
          </p>
          {!hayFiltros && puedeCrear && (
            <Link href="/documentos/nuevo" className="mt-3 inline-block text-sm font-semibold text-red-600 hover:text-red-700">
              Registrar el primer documento
            </Link>
          )}
        </div>
      ) : (
        <div className="space-y-0">
          <TablaDocumentos documentos={documentos} hoy={hoy} mostrarDe />
          <div className="flex items-center justify-between px-1 py-3 text-sm text-slate-500">
            <span>{total === 1 ? "1 documento" : `${total.toLocaleString("es-MX")} documentos`}</span>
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
