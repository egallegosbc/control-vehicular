import type { Metadata } from "next";
import Link from "next/link";
import { Plus, Search } from "lucide-react";
import { formatoFecha } from "@/lib/fechas";
import { puede } from "@/lib/permisos";
import { crearClienteServidor } from "@/lib/supabase/server";
import { exigirModulo } from "@/lib/usuario-actual";
import { formatoPesos } from "@/lib/vehiculos";

export const metadata: Metadata = { title: "Clientes" };

const POR_PAGINA = 25;

type FilaCliente = {
  id: string;
  nombre: string;
  razon_social: string | null;
  telefono: string | null;
  correo: string | null;
  rfc: string | null;
  bloqueado: boolean;
  limite_credito: number;
  rentas: number;
  por_cobrar: number;
  ultima_renta: string | null;
};

const ESTADOS: [string, string][] = [["activos", "Sin bloqueo"], ["bloqueados", "Lista negra"]];

function param(valor: string | string[] | undefined): string {
  return (Array.isArray(valor) ? valor[0] : valor)?.trim() ?? "";
}

export default async function PaginaClientes({ searchParams }: PageProps<"/clientes">) {
  const usuario = await exigirModulo("clientes");
  const sp = await searchParams;
  const filtros = {
    q: param(sp.q).slice(0, 60),
    estado: ["activos", "bloqueados"].includes(param(sp.estado)) ? param(sp.estado) : "",
    saldo: param(sp.saldo) === "si" ? "si" : "",
  };
  const pagina = Math.max(1, Number.parseInt(param(sp.pagina), 10) || 1);

  const supabase = await crearClienteServidor();
  let consulta = supabase
    .from("clientes_resumen")
    .select("id, nombre, razon_social, telefono, correo, rfc, bloqueado, limite_credito, rentas, por_cobrar, ultima_renta",
      { count: "exact" });

  if (filtros.estado === "activos") consulta = consulta.eq("bloqueado", false);
  if (filtros.estado === "bloqueados") consulta = consulta.eq("bloqueado", true);
  if (filtros.saldo) consulta = consulta.gt("por_cobrar", 0);
  if (filtros.q) {
    // Quita los caracteres que tienen significado en el filtro de Supabase.
    const q = filtros.q.replace(/[,()*%\\:"']/g, " ").trim();
    if (q) {
      const like = `%${q}%`;
      consulta = consulta.or(
        ["nombre", "razon_social", "telefono", "correo", "rfc"].map((c) => `${c}.ilike.${like}`).join(","),
      );
    }
  }

  const desde = (pagina - 1) * POR_PAGINA;
  const { data, count, error } = await consulta.order("nombre").range(desde, desde + POR_PAGINA - 1);

  const filas = ((data ?? []) as unknown as FilaCliente[]).map((f) => ({
    ...f, limite_credito: Number(f.limite_credito), por_cobrar: Number(f.por_cobrar), rentas: Number(f.rentas),
  }));
  const total = count ?? 0;
  const paginas = Math.max(1, Math.ceil(total / POR_PAGINA));
  const puedeCrear = puede(usuario.rol, "clientes", "crear");
  const hayFiltros = Object.values(filtros).some(Boolean);

  const enlacePagina = (n: number) => {
    const p = new URLSearchParams(Object.entries(filtros).filter(([, v]) => v));
    if (n > 1) p.set("pagina", String(n));
    const s = p.toString();
    return s ? `/clientes?${s}` : "/clientes";
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Clientes</h1>
          <p className="text-sm text-slate-500">Expedientes, datos fiscales y cobranza</p>
        </div>
        {puedeCrear && (
          <Link href="/clientes/nuevo"
            className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-700">
            <Plus className="h-4 w-4" aria-hidden />
            Nuevo cliente
          </Link>
        )}
      </header>

      <form method="get" className="flex flex-wrap items-end gap-3 rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
        <label className="min-w-56 flex-1">
          <span className="text-xs font-medium text-slate-600">Buscar</span>
          <span className="relative mt-1 block">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
            <input name="q" defaultValue={filtros.q} placeholder="Nombre, razón social, teléfono, correo o RFC"
              className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-sm outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100" />
          </span>
        </label>
        <label>
          <span className="text-xs font-medium text-slate-600">Estado</span>
          <select name="estado" defaultValue={filtros.estado}
            className="mt-1 block rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100">
            <option value="">Todos</option>
            {ESTADOS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-2 pb-2 text-sm text-slate-700">
          <input type="checkbox" name="saldo" value="si" defaultChecked={!!filtros.saldo}
            className="h-4 w-4 rounded border-slate-300 accent-red-600" />
          Con saldo por cobrar
        </label>
        <button type="submit"
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-700">
          Filtrar
        </button>
        {hayFiltros && <Link href="/clientes" className="px-2 py-2 text-sm text-slate-500 hover:text-slate-900">Limpiar</Link>}
      </form>

      {error ? (
        <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          No se pudieron cargar los clientes. Intenta de nuevo.
        </p>
      ) : filas.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <p className="text-sm font-medium text-slate-700">
            {hayFiltros ? "Ningún cliente coincide con los filtros." : "Aún no hay clientes registrados."}
          </p>
          {!hayFiltros && puedeCrear && (
            <Link href="/clientes/nuevo" className="mt-3 inline-block text-sm font-semibold text-red-600 hover:text-red-700">
              Dar de alta el primer cliente
            </Link>
          )}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl bg-white shadow-sm ring-1 ring-slate-200">
          <table className="min-w-full text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs font-semibold tracking-wide text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-3">Cliente</th>
                <th className="px-4 py-3">Contacto</th>
                <th className="px-4 py-3">RFC</th>
                <th className="px-4 py-3 text-right">Rentas</th>
                <th className="px-4 py-3">Última renta</th>
                <th className="px-4 py-3 text-right">Por cobrar</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filas.map((f) => {
                const sobreLimite = f.limite_credito > 0 && f.por_cobrar > f.limite_credito;
                return (
                  <tr key={f.id} className="transition hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <Link href={`/clientes/${f.id}`} className="font-medium text-slate-900 hover:text-red-600">{f.nombre}</Link>
                      {f.bloqueado && (
                        <span className="ml-2 inline-flex rounded-full bg-red-50 px-2 py-0.5 text-xs font-medium text-red-700 ring-1 ring-red-200 ring-inset">
                          Lista negra
                        </span>
                      )}
                      {f.razon_social && <p className="text-xs text-slate-500">{f.razon_social}</p>}
                    </td>
                    <td className="px-4 py-3">
                      {f.telefono ?? "—"}
                      {f.correo && <p className="text-xs text-slate-500">{f.correo}</p>}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">{f.rfc ?? "—"}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{f.rentas}</td>
                    <td className="px-4 py-3 whitespace-nowrap">{formatoFecha(f.ultima_renta)}</td>
                    <td className={`px-4 py-3 text-right tabular-nums ${f.por_cobrar > 0 ? "font-semibold text-amber-700" : "text-slate-500"}`}>
                      {formatoPesos.format(f.por_cobrar)}
                      {sobreLimite && <p className="text-xs font-medium text-red-600">Rebasa su límite</p>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-sm text-slate-500">
            <span>{total === 1 ? "1 cliente" : `${total.toLocaleString("es-MX")} clientes`}</span>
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
