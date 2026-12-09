import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { KeyRound, Pencil, ShieldCheck } from "lucide-react";
import { BotonConfirmar } from "@/components/BotonConfirmar";
import { EtiquetaRenta } from "@/components/EtiquetaRenta";
import { cargarCliente } from "@/lib/clientes-servidor";
import { formatoFecha, hoyMexico } from "@/lib/fechas";
import { puede } from "@/lib/permisos";
import type { EstadoRenta } from "@/lib/rentas";
import { nombreRegimen } from "@/lib/sat";
import { crearClienteServidor } from "@/lib/supabase/server";
import { exigirModulo, puedeVerModulo } from "@/lib/usuario-actual";
import { formatoPesos } from "@/lib/vehiculos";
import { bloquearCliente, desbloquearCliente } from "../acciones";
import { FormularioBloqueo } from "./FormularioBloqueo";

export const metadata: Metadata = { title: "Detalle de cliente" };

const AVISOS: Record<string, { texto: string; tipo: "ok" | "error" }> = {
  bloqueado: { texto: "El cliente quedó en la lista negra. No podrá rentar.", tipo: "ok" },
  desbloqueado: { texto: "El cliente salió de la lista negra.", tipo: "ok" },
  "sin-permiso": { texto: "Solo gerente o administrador pueden cambiar la lista negra.", tipo: "error" },
  "no-guardado": { texto: "No se pudo guardar el cambio; recarga la página e intenta de nuevo.", tipo: "error" },
};

const PESTANAS = [
  { clave: "datos", titulo: "Datos" },
  { clave: "rentas", titulo: "Rentas" },
  { clave: "cuenta", titulo: "Estado de cuenta" },
] as const;

type FilaRenta = {
  id: string;
  folio: number;
  estado: EstadoRenta;
  fecha_inicio: string;
  fecha_fin: string;
  total: number;
  pagado: number;
  saldo: number;
  vehiculo: { nombre: string } | null;
};

function param(valor: string | string[] | undefined): string {
  return (Array.isArray(valor) ? valor[0] : valor) ?? "";
}

export default async function PaginaCliente({ params, searchParams }: PageProps<"/clientes/[id]">) {
  const usuario = await exigirModulo("clientes");
  const [{ id }, sp] = await Promise.all([params, searchParams]);

  const cliente = await cargarCliente(id);
  if (!cliente) notFound();

  const pestana = PESTANAS.find((p) => p.clave === param(sp.seccion)) ?? PESTANAS[0];
  const aviso = AVISOS[param(sp.aviso)];
  const hoy = hoyMexico();

  const puedeEditar = puede(usuario.rol, "clientes", "editar");
  const puedeBloquear = puede(usuario.rol, "clientes", "borrar");
  const verRentas = puedeVerModulo(usuario, "rentas");
  const puedeRentar = verRentas && puede(usuario.rol, "rentas", "crear") && !cliente.bloqueado;
  const sobreLimite = cliente.limite_credito > 0 && cliente.por_cobrar > cliente.limite_credito;

  // Rentas del cliente (para las pestañas Rentas y Estado de cuenta).
  let rentas: FilaRenta[] = [];
  if (verRentas && pestana.clave !== "datos") {
    const supabase = await crearClienteServidor();
    let consulta = supabase
      .from("rentas_resumen")
      .select("id, folio, estado, fecha_inicio, fecha_fin, total, pagado, saldo, vehiculo:vehiculos(nombre)")
      .eq("cliente_id", id)
      .order("fecha_inicio", { ascending: false })
      .limit(200);
    // Estado de cuenta: solo lo que tiene saldo (sin canceladas).
    if (pestana.clave === "cuenta") consulta = consulta.gt("saldo", 0).neq("estado", "cancelada");
    const { data } = await consulta;
    rentas = ((data ?? []) as unknown as FilaRenta[]).map((r) => ({
      ...r, total: Number(r.total), pagado: Number(r.pagado), saldo: Number(r.saldo),
    }));
  }

  const datos: [string, string][] = [
    ["Teléfono", cliente.telefono ?? "—"],
    ["Correo", cliente.correo ?? "—"],
    ["Identificación", cliente.identificacion ?? "—"],
    ["Licencia", cliente.licencia ?? "—"],
    ["RFC", cliente.rfc ?? "—"],
    ["Razón social", cliente.razon_social ?? "—"],
    ["Régimen fiscal", nombreRegimen(cliente.regimen_fiscal) ?? "—"],
    ["CP fiscal", cliente.codigo_postal_fiscal ?? "—"],
    ["Límite de crédito", cliente.limite_credito > 0 ? formatoPesos.format(cliente.limite_credito) : "Sin límite definido"],
    ["Rentas", String(cliente.rentas)],
    ["Última renta", formatoFecha(cliente.ultima_renta)],
    ["Alta en el sistema", new Date(cliente.creado_en).toLocaleDateString("es-MX", { dateStyle: "medium", timeZone: "America/Mexico_City" })],
  ];

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link href="/clientes" className="text-sm text-slate-500 hover:text-slate-900">← Clientes</Link>
          <div className="mt-1 flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold text-slate-900">{cliente.nombre}</h1>
            {cliente.bloqueado && (
              <span className="inline-flex rounded-full bg-red-50 px-2 py-0.5 text-xs font-medium text-red-700 ring-1 ring-red-200 ring-inset">
                Lista negra
              </span>
            )}
          </div>
          <p className="text-sm text-slate-500">
            {[cliente.telefono, cliente.rfc].filter(Boolean).join(" · ") || "Sin teléfono ni RFC"}
            {verRentas && (
              <> · Por cobrar: <span className={cliente.por_cobrar > 0 ? "font-semibold text-amber-700" : ""}>
                {formatoPesos.format(cliente.por_cobrar)}</span></>
            )}
            {sobreLimite && <span className="ml-1 font-semibold text-red-600">(rebasa su límite)</span>}
          </p>
        </div>
        <div className="flex flex-wrap items-start gap-2">
          {puedeRentar && (
            <Link href={`/rentas/nueva?cliente=${id}`}
              className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-700">
              <KeyRound className="h-4 w-4" aria-hidden />
              Nueva renta
            </Link>
          )}
          {puedeEditar && (
            <Link href={`/clientes/${id}/editar`}
              className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-slate-700 ring-1 ring-slate-300 transition hover:bg-slate-50">
              <Pencil className="h-4 w-4" aria-hidden />
              Editar
            </Link>
          )}
          {puedeBloquear && !cliente.bloqueado && <FormularioBloqueo guardarAction={bloquearCliente.bind(null, id)} />}
          {puedeBloquear && cliente.bloqueado && (
            <form action={desbloquearCliente.bind(null, id)}>
              <BotonConfirmar mensaje={`¿Quitar a "${cliente.nombre}" de la lista negra? Podrá volver a rentar.`}
                className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-slate-700 ring-1 ring-slate-300 transition hover:bg-slate-50">
                <ShieldCheck className="h-4 w-4" aria-hidden />
                Quitar de lista negra
              </BotonConfirmar>
            </form>
          )}
        </div>
      </header>

      {aviso && (
        <p role="status"
          className={`rounded-lg px-4 py-3 text-sm ${aviso.tipo === "ok" ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700"}`}>
          {aviso.texto}
        </p>
      )}

      {cliente.bloqueado && (
        <div className="rounded-xl bg-red-50 p-4 text-sm text-red-800 ring-1 ring-red-200">
          <p className="font-semibold">En lista negra desde {cliente.bloqueado_en
            ? new Date(cliente.bloqueado_en).toLocaleDateString("es-MX", { dateStyle: "medium", timeZone: "America/Mexico_City" })
            : "—"}</p>
          <p className="mt-1 whitespace-pre-line">Motivo: {cliente.motivo_bloqueo ?? "—"}</p>
        </div>
      )}

      <nav className="flex gap-1 overflow-x-auto border-b border-slate-200" aria-label="Secciones del cliente">
        {PESTANAS.filter((p) => p.clave === "datos" || verRentas).map((p) => {
          const activa = p.clave === pestana.clave;
          return (
            <Link key={p.clave} href={p.clave === "datos" ? `/clientes/${id}` : `/clientes/${id}?seccion=${p.clave}`}
              aria-current={activa ? "page" : undefined}
              className={`border-b-2 px-4 py-2 text-sm font-medium whitespace-nowrap transition ${
                activa ? "border-red-600 text-red-600" : "border-transparent text-slate-500 hover:text-slate-900"
              }`}>
              {p.titulo}{p.clave === "rentas" ? ` (${cliente.rentas})` : ""}
            </Link>
          );
        })}
      </nav>

      {pestana.clave === "datos" || !verRentas ? (
        <section className="space-y-4">
          <dl className="grid gap-x-6 gap-y-4 rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200 sm:grid-cols-2 lg:grid-cols-3">
            {datos.map(([etiqueta, valor]) => (
              <div key={etiqueta}>
                <dt className="text-xs font-semibold tracking-wide text-slate-500 uppercase">{etiqueta}</dt>
                <dd className="mt-1 text-sm break-words text-slate-900">{valor}</dd>
              </div>
            ))}
          </dl>
          {cliente.notas && (
            <div className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
              <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Notas</p>
              <p className="mt-1 text-sm whitespace-pre-line text-slate-900">{cliente.notas}</p>
            </div>
          )}
        </section>
      ) : rentas.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-500">
          {pestana.clave === "cuenta" ? "El cliente no tiene saldo pendiente." : "Este cliente aún no tiene rentas."}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-xl bg-white shadow-sm ring-1 ring-slate-200">
          <table className="min-w-full text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs font-semibold tracking-wide text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-3">Folio</th>
                <th className="px-4 py-3">Unidad</th>
                <th className="px-4 py-3">Fechas</th>
                <th className="px-4 py-3 text-right">Total</th>
                {pestana.clave === "cuenta" && <th className="px-4 py-3 text-right">Pagado</th>}
                <th className="px-4 py-3 text-right">Saldo</th>
                {pestana.clave === "rentas" && <th className="px-4 py-3">Estado</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rentas.map((r) => {
                const vencida = r.estado === "devuelta" || r.fecha_fin < hoy;
                return (
                  <tr key={r.id} className="transition hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <Link href={`/rentas/${r.id}`} className="font-medium text-slate-900 hover:text-red-600">#{r.folio}</Link>
                    </td>
                    <td className="px-4 py-3">{r.vehiculo?.nombre ?? "—"}</td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {formatoFecha(r.fecha_inicio)} → {formatoFecha(r.fecha_fin)}
                      {pestana.clave === "cuenta" && vencida && <p className="text-xs font-semibold text-red-600">Vencida</p>}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">{formatoPesos.format(r.total)}</td>
                    {pestana.clave === "cuenta" && <td className="px-4 py-3 text-right tabular-nums">{formatoPesos.format(r.pagado)}</td>}
                    <td className={`px-4 py-3 text-right tabular-nums ${r.estado !== "cancelada" && r.saldo > 0 ? "font-semibold text-amber-700" : "text-slate-500"}`}>
                      {r.estado === "cancelada" ? "—" : formatoPesos.format(r.saldo)}
                    </td>
                    {pestana.clave === "rentas" && <td className="px-4 py-3"><EtiquetaRenta estado={r.estado} /></td>}
                  </tr>
                );
              })}
            </tbody>
            {pestana.clave === "cuenta" && (
              <tfoot className="border-t border-slate-200 bg-slate-50">
                <tr>
                  <td colSpan={5} className="px-4 py-3 text-right font-semibold text-slate-700">Total por cobrar</td>
                  <td className="px-4 py-3 text-right font-semibold text-amber-700 tabular-nums">
                    {formatoPesos.format(rentas.reduce((s, r) => s + r.saldo, 0))}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      )}
    </div>
  );
}
