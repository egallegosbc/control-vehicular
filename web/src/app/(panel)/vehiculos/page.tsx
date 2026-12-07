import type { Metadata } from "next";
import Link from "next/link";
import { Plus, Search } from "lucide-react";
import { puede, soloPropios } from "@/lib/permisos";
import { crearClienteServidor } from "@/lib/supabase/server";
import { exigirModulo } from "@/lib/usuario-actual";
import { EtiquetaEstado } from "@/components/EtiquetaEstado";
import { cargarOpcionesVehiculo, choferesDelUsuario } from "@/lib/vehiculos-servidor";
import {
  ESTADOS_VEHICULO,
  NOMBRE_ESTADO,
  esEstadoVehiculo,
  formatoKm,
  type EstadoVehiculo,
} from "@/lib/vehiculos";

export const metadata: Metadata = { title: "Vehículos" };

const POR_PAGINA = 25;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type FilaVehiculo = {
  id: string;
  nombre: string;
  marca: string | null;
  modelo: string | null;
  anio: number | null;
  placa: string | null;
  kilometraje_actual: number;
  estado: EstadoVehiculo;
  tipo: { nombre: string } | null;
  sucursal: { nombre: string } | null;
  chofer: { nombre: string } | null;
};

function param(valor: string | string[] | undefined): string {
  return (Array.isArray(valor) ? valor[0] : valor)?.trim() ?? "";
}

export default async function PaginaVehiculos({ searchParams }: PageProps<"/vehiculos">) {
  const usuario = await exigirModulo("vehiculos");
  const sp = await searchParams;
  const filtros = {
    q: param(sp.q).slice(0, 60),
    tipo: param(sp.tipo),
    estado: param(sp.estado),
    sucursal: param(sp.sucursal),
  };
  const pagina = Math.max(1, Number.parseInt(param(sp.pagina), 10) || 1);

  const supabase = await crearClienteServidor();
  const [opciones, choferesPropios] = await Promise.all([
    cargarOpcionesVehiculo(usuario),
    choferesDelUsuario(usuario),
  ]);

  let consulta = supabase
    .from("vehiculos")
    .select(
      "id, nombre, marca, modelo, anio, placa, kilometraje_actual, estado, " +
        "tipo:catalogos(nombre), sucursal:sucursales(nombre), chofer:choferes(nombre)",
      { count: "exact" },
    );

  if (esEstadoVehiculo(filtros.estado)) consulta = consulta.eq("estado", filtros.estado);
  else consulta = consulta.neq("estado", "baja"); // Las bajas se ven solo con su filtro.

  // Un id mal escrito en la URL se ignora en lugar de romper la consulta.
  if (UUID.test(filtros.tipo)) consulta = consulta.eq("tipo_id", filtros.tipo);
  if (UUID.test(filtros.sucursal)) consulta = consulta.eq("sucursal_id", filtros.sucursal);
  if (usuario.sucursalesPermitidas.length) consulta = consulta.in("sucursal_id", usuario.sucursalesPermitidas);
  if (choferesPropios) consulta = consulta.in("chofer_id", choferesPropios);

  if (filtros.q) {
    // Quita los caracteres que tienen significado en el filtro de Supabase.
    const q = filtros.q.replace(/[,()*%\\:"']/g, " ").trim();
    if (q) {
      const like = `%${q}%`;
      consulta = consulta.or(
        ["nombre", "placa", "marca", "modelo", "vin"].map((c) => `${c}.ilike.${like}`).join(","),
      );
    }
  }

  const desde = (pagina - 1) * POR_PAGINA;
  const { data, count, error } = await consulta
    .order("nombre")
    .range(desde, desde + POR_PAGINA - 1);

  const filas = (data ?? []) as unknown as FilaVehiculo[];
  const total = count ?? 0;
  const paginas = Math.max(1, Math.ceil(total / POR_PAGINA));
  const puedeCrear = puede(usuario.rol, "vehiculos", "crear") && !soloPropios(usuario.rol, "vehiculos");
  const hayFiltros = Object.values(filtros).some(Boolean);

  const enlacePagina = (n: number) => {
    const p = new URLSearchParams(Object.entries(filtros).filter(([, v]) => v));
    if (n > 1) p.set("pagina", String(n));
    const s = p.toString();
    return s ? `/vehiculos?${s}` : "/vehiculos";
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Vehículos</h1>
          <p className="text-sm text-slate-500">
            {choferesPropios ? "Unidades asignadas a ti" : "Expediente de cada unidad"}
          </p>
        </div>
        {puedeCrear && (
          <Link href="/vehiculos/nuevo"
            className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-700">
            <Plus className="h-4 w-4" aria-hidden />
            Nueva unidad
          </Link>
        )}
      </header>

      <form method="get" className="flex flex-wrap items-end gap-3 rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
        <label className="min-w-56 flex-1">
          <span className="text-xs font-medium text-slate-600">Buscar</span>
          <span className="relative mt-1 block">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
            <input name="q" defaultValue={filtros.q} placeholder="Nombre, placa, marca, modelo o VIN"
              className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-sm outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100" />
          </span>
        </label>
        <Filtro nombre="tipo" etiqueta="Tipo" valor={filtros.tipo} todos="Todos"
          opciones={opciones.tipos.map((o) => [o.id, o.nombre])} />
        <Filtro nombre="estado" etiqueta="Estado" valor={filtros.estado} todos="Todos (sin bajas)"
          opciones={ESTADOS_VEHICULO.map((e) => [e, NOMBRE_ESTADO[e]])} />
        <Filtro nombre="sucursal" etiqueta="Sucursal" valor={filtros.sucursal} todos="Todas"
          opciones={opciones.sucursales.map((o) => [o.id, o.nombre])} />
        <button type="submit"
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-700">
          Filtrar
        </button>
        {hayFiltros && (
          <Link href="/vehiculos" className="px-2 py-2 text-sm text-slate-500 hover:text-slate-900">
            Limpiar
          </Link>
        )}
      </form>

      {error ? (
        <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          No se pudieron cargar las unidades. Intenta de nuevo.
        </p>
      ) : filas.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <p className="text-sm font-medium text-slate-700">
            {hayFiltros ? "Ninguna unidad coincide con los filtros." : "Aún no hay unidades registradas."}
          </p>
          {!hayFiltros && puedeCrear && (
            <Link href="/vehiculos/nuevo" className="mt-3 inline-block text-sm font-semibold text-red-600 hover:text-red-700">
              Dar de alta la primera unidad
            </Link>
          )}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl bg-white shadow-sm ring-1 ring-slate-200">
          <table className="min-w-full text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs font-semibold tracking-wide text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-3">Unidad</th>
                <th className="px-4 py-3">Placa</th>
                <th className="px-4 py-3">Tipo</th>
                <th className="px-4 py-3">Sucursal</th>
                <th className="px-4 py-3">Chofer</th>
                <th className="px-4 py-3 text-right">Km</th>
                <th className="px-4 py-3">Estado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filas.map((f) => (
                <tr key={f.id} className="transition hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <Link href={`/vehiculos/${f.id}`} className="font-medium text-slate-900 hover:text-red-600">
                      {f.nombre}
                    </Link>
                    <p className="text-xs text-slate-500">
                      {[f.marca, f.modelo, f.anio].filter(Boolean).join(" · ") || "—"}
                    </p>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs">{f.placa ?? "—"}</td>
                  <td className="px-4 py-3">{f.tipo?.nombre ?? "—"}</td>
                  <td className="px-4 py-3">{f.sucursal?.nombre ?? "—"}</td>
                  <td className="px-4 py-3">{f.chofer?.nombre ?? "—"}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{formatoKm.format(Number(f.kilometraje_actual))}</td>
                  <td className="px-4 py-3"><EtiquetaEstado estado={f.estado} /></td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-sm text-slate-500">
            <span>{total === 1 ? "1 unidad" : `${total.toLocaleString("es-MX")} unidades`}</span>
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
      <select name={nombre} defaultValue={valor}
        className="mt-1 block rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100">
        <option value="">{todos}</option>
        {opciones.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
      </select>
    </label>
  );
}
