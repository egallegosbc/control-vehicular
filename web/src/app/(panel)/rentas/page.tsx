import type { Metadata } from "next";
import Link from "next/link";
import { Plus, Search } from "lucide-react";
import { EtiquetaRenta } from "@/components/EtiquetaRenta";
import { esFecha, formatoFecha, hoyMexico } from "@/lib/fechas";
import { puede } from "@/lib/permisos";
import { ESTADOS_RENTA, NOMBRE_ESTADO_RENTA, esEstadoRenta, type EstadoRenta } from "@/lib/rentas";
import { crearClienteServidor } from "@/lib/supabase/server";
import { exigirModulo } from "@/lib/usuario-actual";
import { formatoPesos } from "@/lib/vehiculos";

export const metadata: Metadata = { title: "Rentas" };

const POR_PAGINA = 25;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type FilaRenta = {
  id: string;
  folio: number;
  estado: EstadoRenta;
  fecha_inicio: string;
  fecha_fin: string;
  dias: number;
  total: number;
  saldo: number;
  vehiculo: { nombre: string; placa: string | null } | null;
  cliente: { nombre: string } | null;
};

function param(valor: string | string[] | undefined): string {
  return (Array.isArray(valor) ? valor[0] : valor)?.trim() ?? "";
}

export default async function PaginaRentas({ searchParams }: PageProps<"/rentas">) {
  const usuario = await exigirModulo("rentas");
  const sp = await searchParams;
  const filtros = {
    q: param(sp.q).slice(0, 60),
    estado: param(sp.estado),
    sucursal: param(sp.sucursal),
    desde: param(sp.desde),
    hasta: param(sp.hasta),
    saldo: param(sp.saldo) === "si" ? "si" : "",
  };
  const pagina = Math.max(1, Number.parseInt(param(sp.pagina), 10) || 1);

  const supabase = await crearClienteServidor();
  const hoy = hoyMexico();

  let sucursales = supabase.from("sucursales").select("id, nombre").order("nombre");
  if (usuario.sucursalesPermitidas.length) sucursales = sucursales.in("id", usuario.sucursalesPermitidas);
  const { data: listaSucursales } = await sucursales;

  // La búsqueda de texto se resuelve primero en unidades y clientes.
  let filtroBusqueda: string | null = null;
  if (filtros.q) {
    const q = filtros.q.replace(/[,()*%\\:"']/g, " ").trim();
    if (q) {
      const like = `%${q}%`;
      const [u, c] = await Promise.all([
        supabase.from("vehiculos").select("id").or(`nombre.ilike.${like},placa.ilike.${like}`).limit(50),
        supabase.from("clientes").select("id").or(`nombre.ilike.${like},telefono.ilike.${like}`).limit(50),
      ]);
      const partes: string[] = [];
      const idsU = (u.data ?? []).map((x) => x.id as string);
      const idsC = (c.data ?? []).map((x) => x.id as string);
      if (idsU.length) partes.push(`vehiculo_id.in.(${idsU.join(",")})`);
      if (idsC.length) partes.push(`cliente_id.in.(${idsC.join(",")})`);
      const folio = q.replace(/^#/, "");
      if (/^\d{1,12}$/.test(folio)) partes.push(`folio.eq.${folio}`);
      filtroBusqueda = partes.length ? partes.join(",") : "folio.eq.-1"; // sin coincidencias
    }
  }

  let consulta = supabase
    .from("rentas_resumen")
    .select(
      "id, folio, estado, fecha_inicio, fecha_fin, dias, total, saldo, " +
        "vehiculo:vehiculos!inner(nombre, placa, sucursal_id), cliente:clientes(nombre)",
      { count: "exact" },
    );

  if (esEstadoRenta(filtros.estado)) consulta = consulta.eq("estado", filtros.estado);
  if (UUID.test(filtros.sucursal)) consulta = consulta.eq("vehiculo.sucursal_id", filtros.sucursal);
  // Rentas que se cruzan con el periodo elegido.
  if (esFecha(filtros.desde)) consulta = consulta.gte("fecha_fin", filtros.desde);
  if (esFecha(filtros.hasta)) consulta = consulta.lte("fecha_inicio", filtros.hasta);
  if (filtros.saldo) consulta = consulta.gt("saldo", 0).neq("estado", "cancelada");
  if (filtroBusqueda) consulta = consulta.or(filtroBusqueda);

  const desde = (pagina - 1) * POR_PAGINA;
  const { data, count, error } = await consulta
    .order("fecha_inicio", { ascending: false })
    .order("folio", { ascending: false })
    .range(desde, desde + POR_PAGINA - 1);

  const filas = ((data ?? []) as unknown as FilaRenta[]).map((f) => ({
    ...f, total: Number(f.total), saldo: Number(f.saldo),
  }));
  const total = count ?? 0;
  const paginas = Math.max(1, Math.ceil(total / POR_PAGINA));
  const puedeCrear = puede(usuario.rol, "rentas", "crear");
  const hayFiltros = Object.values(filtros).some(Boolean);

  const enlacePagina = (n: number) => {
    const p = new URLSearchParams(Object.entries(filtros).filter(([, v]) => v));
    if (n > 1) p.set("pagina", String(n));
    const s = p.toString();
    return s ? `/rentas?${s}` : "/rentas";
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Rentas</h1>
          <p className="text-sm text-slate-500">Contratos, entregas, devoluciones y cobros</p>
        </div>
        {puedeCrear && (
          <Link href="/rentas/nueva"
            className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-700">
            <Plus className="h-4 w-4" aria-hidden />
            Nueva renta
          </Link>
        )}
      </header>

      <form method="get" className="flex flex-wrap items-end gap-3 rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
        <label className="min-w-56 flex-1">
          <span className="text-xs font-medium text-slate-600">Buscar</span>
          <span className="relative mt-1 block">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
            <input name="q" defaultValue={filtros.q} placeholder="Folio, cliente, unidad o placa"
              className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-sm outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100" />
          </span>
        </label>
        <Filtro nombre="estado" etiqueta="Estado" valor={filtros.estado} todos="Todos"
          opciones={ESTADOS_RENTA.map((e) => [e, NOMBRE_ESTADO_RENTA[e]])} />
        <Filtro nombre="sucursal" etiqueta="Sucursal" valor={filtros.sucursal} todos="Todas"
          opciones={(listaSucursales ?? []).map((o) => [o.id as string, o.nombre as string])} />
        <label>
          <span className="text-xs font-medium text-slate-600">Desde</span>
          <input type="date" name="desde" defaultValue={filtros.desde} className={claseFiltro} />
        </label>
        <label>
          <span className="text-xs font-medium text-slate-600">Hasta</span>
          <input type="date" name="hasta" defaultValue={filtros.hasta} className={claseFiltro} />
        </label>
        <label className="flex items-center gap-2 pb-2 text-sm text-slate-700">
          <input type="checkbox" name="saldo" value="si" defaultChecked={!!filtros.saldo}
            className="h-4 w-4 rounded border-slate-300 accent-red-600" />
          Con saldo pendiente
        </label>
        <button type="submit"
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-700">
          Filtrar
        </button>
        {hayFiltros && (
          <Link href="/rentas" className="px-2 py-2 text-sm text-slate-500 hover:text-slate-900">Limpiar</Link>
        )}
      </form>

      {error ? (
        <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          No se pudieron cargar las rentas. Intenta de nuevo.
        </p>
      ) : filas.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <p className="text-sm font-medium text-slate-700">
            {hayFiltros ? "Ninguna renta coincide con los filtros." : "Aún no hay rentas registradas."}
          </p>
          {!hayFiltros && puedeCrear && (
            <Link href="/rentas/nueva" className="mt-3 inline-block text-sm font-semibold text-red-600 hover:text-red-700">
              Registrar la primera renta
            </Link>
          )}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl bg-white shadow-sm ring-1 ring-slate-200">
          <table className="min-w-full text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs font-semibold tracking-wide text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-3">Folio</th>
                <th className="px-4 py-3">Unidad</th>
                <th className="px-4 py-3">Cliente</th>
                <th className="px-4 py-3">Fechas</th>
                <th className="px-4 py-3 text-right">Total</th>
                <th className="px-4 py-3 text-right">Saldo</th>
                <th className="px-4 py-3">Estado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filas.map((f) => {
                const atrasada = f.estado === "en_renta" && f.fecha_fin < hoy;
                const venceHoy = f.estado === "en_renta" && f.fecha_fin === hoy;
                return (
                  <tr key={f.id} className="transition hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <Link href={`/rentas/${f.id}`} className="font-medium text-slate-900 hover:text-red-600">
                        #{f.folio}
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      {f.vehiculo?.nombre ?? "—"}
                      {f.vehiculo?.placa && <p className="font-mono text-xs text-slate-500">{f.vehiculo.placa}</p>}
                    </td>
                    <td className="px-4 py-3">{f.cliente?.nombre ?? "—"}</td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {formatoFecha(f.fecha_inicio)} → {formatoFecha(f.fecha_fin)}
                      <p className={`text-xs ${atrasada ? "font-semibold text-red-600" : venceHoy ? "font-semibold text-amber-700" : "text-slate-500"}`}>
                        {atrasada ? "Atrasada" : venceHoy ? "Regresa hoy" : `${f.dias} ${f.dias === 1 ? "día" : "días"}`}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">{formatoPesos.format(f.total)}</td>
                    <td className={`px-4 py-3 text-right tabular-nums ${f.estado !== "cancelada" && f.saldo > 0 ? "font-semibold text-amber-700" : "text-slate-500"}`}>
                      {f.estado === "cancelada" ? "—" : formatoPesos.format(f.saldo)}
                    </td>
                    <td className="px-4 py-3"><EtiquetaRenta estado={f.estado} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-sm text-slate-500">
            <span>{total === 1 ? "1 renta" : `${total.toLocaleString("es-MX")} rentas`}</span>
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

const claseFiltro =
  "mt-1 block rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100";

function Filtro({ nombre, etiqueta, valor, opciones, todos }: {
  nombre: string;
  etiqueta: string;
  valor: string;
  opciones: [string, string][];
  todos: string;
}) {
  return (
    <label>
      <span className="text-xs font-medium text-slate-600">{etiqueta}</span>
      <select name={nombre} defaultValue={valor} className={claseFiltro}>
        <option value="">{todos}</option>
        {opciones.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
      </select>
    </label>
  );
}
