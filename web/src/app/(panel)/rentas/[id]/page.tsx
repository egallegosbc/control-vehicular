import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { Ban, Camera } from "lucide-react";
import { BotonConfirmar } from "@/components/BotonConfirmar";
import { ComparacionFotos } from "@/components/ComparacionFotos";
import { EtiquetaInspeccion } from "@/components/EtiquetaInspeccion";
import { EtiquetaRenta } from "@/components/EtiquetaRenta";
import { formatoFecha, hoyMexico } from "@/lib/fechas";
import { fechaHora, type InspeccionResumen } from "@/lib/inspecciones";
import { fotosDeInspeccion, inspeccionesDe, type FotoInspeccion } from "@/lib/inspecciones-servidor";
import { puede } from "@/lib/permisos";
import { cargarRenta } from "@/lib/rentas-servidor";
import { crearClienteServidor } from "@/lib/supabase/server";
import { exigirModulo, puedeVerModulo } from "@/lib/usuario-actual";
import { formatoKm, formatoPesos, type Opcion } from "@/lib/vehiculos";
import { agregarPago, cancelarRenta, devolverRenta, entregarRenta } from "../acciones";
import { FormularioDevolucion, FormularioEntrega, FormularioPago } from "./FormulariosRenta";

export const metadata: Metadata = { title: "Detalle de renta" };

const AVISOS: Record<string, { texto: string; tipo: "ok" | "error" }> = {
  registrada: { texto: "Renta registrada.", tipo: "ok" },
  entregada: { texto: "Unidad entregada: la renta está en curso.", tipo: "ok" },
  devuelta: { texto: "Devolución registrada. La unidad quedó disponible y se actualizó su kilometraje.", tipo: "ok" },
  cancelada: { texto: "La renta se canceló.", tipo: "ok" },
  "inspeccion-eliminada": { texto: "La inspección se eliminó junto con sus fotos.", tipo: "ok" },
  "sin-permiso": { texto: "No tienes permiso para hacer este cambio.", tipo: "error" },
  "no-guardado": { texto: "No se pudo guardar: la renta cambió o ya estaba cerrada. Revisa e intenta de nuevo.", tipo: "error" },
};

function param(valor: string | string[] | undefined): string {
  return (Array.isArray(valor) ? valor[0] : valor) ?? "";
}

export default async function PaginaRenta({ params, searchParams }: PageProps<"/rentas/[id]">) {
  const usuario = await exigirModulo("rentas");
  const [{ id }, sp] = await Promise.all([params, searchParams]);

  const renta = await cargarRenta(id);
  if (!renta) notFound();

  const hoy = hoyMexico();
  const aviso = AVISOS[param(sp.aviso)];
  const puedeEditar = puede(usuario.rol, "rentas", "editar");
  const puedeCobrar = puede(usuario.rol, "rentas", "crear");
  const puedeCancelar = puede(usuario.rol, "rentas", "borrar");
  const abierta = renta.estado === "reservada" || renta.estado === "en_renta";
  const saldo = Math.round((renta.total - renta.pagado) * 100) / 100;
  const atrasada = renta.estado === "en_renta" && renta.fecha_fin < hoy;

  let formasPago: Opcion[] = [];
  if (puedeCobrar && renta.estado !== "cancelada" && saldo > 0) {
    const supabase = await crearClienteServidor();
    const { data } = await supabase
      .from("catalogos").select("id, nombre").eq("tipo", "forma_pago").eq("activo", true).order("orden");
    formasPago = (data ?? []) as Opcion[];
  }

  // Inspecciones de salida y regreso (si la empresa usa el módulo y el usuario lo ve).
  const verInspecciones = puedeVerModulo(usuario, "inspecciones");
  const inspecciones = verInspecciones ? await inspeccionesDe("renta_id", id) : [];
  const salida = inspecciones.find((i) => i.momento === "salida");
  const regreso = inspecciones.find((i) => i.momento === "regreso");
  const puedeInspeccionar = verInspecciones && puede(usuario.rol, "inspecciones", "crear");
  let comparar: { salida: FotoInspeccion[]; regreso: FotoInspeccion[] } | null = null;
  if (salida && regreso) {
    const [fs, fr] = await Promise.all([fotosDeInspeccion(salida.id), fotosDeInspeccion(regreso.id)]);
    comparar = { salida: fs, regreso: fr };
  }

  const datos: [string, ReactNode][] = [
    ["Unidad", renta.vehiculo
      ? <Link href={`/vehiculos/${renta.vehiculo.id}`} className="font-medium text-red-600 hover:text-red-700">{renta.vehiculo.nombre}</Link>
      : "—"],
    ["Placa", renta.vehiculo?.placa ?? "—"],
    ["Cliente", renta.cliente
      ? <>{renta.cliente.nombre}{renta.cliente.bloqueado && <span className="ml-2 text-xs font-semibold text-red-600">Lista negra</span>}</>
      : "—"],
    ["Teléfono", renta.cliente?.telefono ?? "—"],
    ["Destino", renta.destino ?? "—"],
    ["Salida", formatoFecha(renta.fecha_inicio)],
    ["Regreso", <span key="r" className={atrasada ? "font-semibold text-red-600" : ""}>{formatoFecha(renta.fecha_fin)}{atrasada ? " · Atrasada" : ""}</span>],
    ["Km de salida", renta.km_salida !== null ? `${formatoKm.format(renta.km_salida)} km` : "—"],
    ["Km de regreso", renta.km_regreso !== null ? `${formatoKm.format(renta.km_regreso)} km` : "—"],
    ["Km recorridos", renta.km_regreso !== null && renta.km_salida !== null
      ? `${formatoKm.format(renta.km_regreso - renta.km_salida)} km` : "—"],
    ["Depósito en garantía", renta.deposito ? formatoPesos.format(renta.deposito) : "—"],
    ["Registrada", new Date(renta.creado_en).toLocaleDateString("es-MX", { dateStyle: "medium", timeZone: "America/Mexico_City" })],
  ];

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link href="/rentas" className="text-sm text-slate-500 hover:text-slate-900">← Rentas</Link>
          <div className="mt-1 flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold text-slate-900">Renta #{renta.folio}</h1>
            <EtiquetaRenta estado={renta.estado} />
          </div>
          <p className="text-sm text-slate-500">
            {renta.vehiculo?.nombre ?? "Unidad"} · {renta.cliente?.nombre ?? "Sin cliente"} · {renta.dias} {renta.dias === 1 ? "día" : "días"}
          </p>
        </div>
        {puedeCancelar && abierta && (
          <form action={cancelarRenta.bind(null, id)}>
            <BotonConfirmar
              mensaje={`¿Cancelar la renta #${renta.folio}?${renta.estado === "en_renta" ? " La unidad volverá a estar disponible." : ""} Los pagos registrados se conservan.`}
              className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-red-600 ring-1 ring-red-200 transition hover:bg-red-50">
              <Ban className="h-4 w-4" aria-hidden />
              Cancelar renta
            </BotonConfirmar>
          </form>
        )}
      </header>

      {aviso && (
        <p role="status"
          className={`rounded-lg px-4 py-3 text-sm ${aviso.tipo === "ok" ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700"}`}>
          {aviso.texto}
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <div className="space-y-6">
          <dl className="grid gap-x-6 gap-y-4 rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200 sm:grid-cols-2 lg:grid-cols-3">
            {datos.map(([etiqueta, valor]) => (
              <div key={etiqueta}>
                <dt className="text-xs font-semibold tracking-wide text-slate-500 uppercase">{etiqueta}</dt>
                <dd className="mt-1 text-sm break-words text-slate-900">{valor}</dd>
              </div>
            ))}
          </dl>

          {puedeEditar && renta.estado === "reservada" && (
            <Tarjeta titulo="Entregar unidad"
              descripcion={renta.fecha_inicio > hoy
                ? `La salida está programada para el ${formatoFecha(renta.fecha_inicio)}. Si se entrega antes, se conserva la fecha programada.`
                : "Al entregar, la unidad queda “En renta”."}>
              <FormularioEntrega guardarAction={entregarRenta.bind(null, id)} kmActual={renta.vehiculo?.kilometraje_actual ?? 0} />
            </Tarjeta>
          )}

          {puedeEditar && renta.estado === "en_renta" && (
            <Tarjeta titulo="Registrar devolución" descripcion="La unidad vuelve a estar disponible y se actualiza su kilometraje.">
              <FormularioDevolucion guardarAction={devolverRenta.bind(null, id)} hoy={hoy}
                kmSalida={renta.km_salida} fechaInicio={renta.fecha_inicio} />
            </Tarjeta>
          )}

          {verInspecciones && renta.estado !== "cancelada" && (
            <section className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
              <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Inspección de la unidad</p>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <CasillaInspeccion titulo="Salida" inspeccion={salida}
                  crearHref={puedeInspeccionar && abierta ? `/inspecciones/nuevo?renta=${id}&momento=salida` : null}
                  sinPermiso="Se hace antes o al entregar la unidad." />
                <CasillaInspeccion titulo="Regreso" inspeccion={regreso}
                  crearHref={puedeInspeccionar && (renta.estado === "en_renta" || renta.estado === "devuelta")
                    ? `/inspecciones/nuevo?renta=${id}&momento=regreso` : null}
                  sinPermiso={renta.estado === "reservada" ? "Se hace cuando la unidad regrese." : "Sin inspección de regreso."} />
              </div>
              {comparar && (
                <details className="mt-4 rounded-lg ring-1 ring-slate-200">
                  <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-slate-700">
                    Comparar fotos de salida y regreso
                  </summary>
                  <div className="border-t border-slate-200 p-4">
                    <ComparacionFotos salida={comparar.salida} regreso={comparar.regreso} />
                  </div>
                </details>
              )}
            </section>
          )}

          <section className="rounded-xl bg-white shadow-sm ring-1 ring-slate-200">
            <p className="px-5 pt-5 text-xs font-semibold tracking-wide text-slate-500 uppercase">Pagos</p>
            {renta.pagos.length === 0 ? (
              <p className="px-5 py-4 text-sm text-slate-500">Sin pagos registrados.</p>
            ) : (
              <table className="mt-3 min-w-full text-sm">
                <thead className="border-y border-slate-200 bg-slate-50 text-left text-xs font-semibold tracking-wide text-slate-500 uppercase">
                  <tr>
                    <th className="px-5 py-2">Fecha</th>
                    <th className="px-5 py-2">Forma</th>
                    <th className="px-5 py-2">Referencia</th>
                    <th className="px-5 py-2 text-right">Monto</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {renta.pagos.map((p) => (
                    <tr key={p.id}>
                      <td className="px-5 py-2">{formatoFecha(p.fecha)}</td>
                      <td className="px-5 py-2">{p.forma ?? "—"}</td>
                      <td className="px-5 py-2 text-slate-500">{p.referencia ?? "—"}</td>
                      <td className="px-5 py-2 text-right tabular-nums">{formatoPesos.format(p.monto)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {formasPago.length > 0 && (
              <div className="border-t border-slate-200 p-5">
                <p className="mb-3 text-sm font-semibold text-slate-700">Agregar pago o abono</p>
                <FormularioPago guardarAction={agregarPago.bind(null, id)} formasPago={formasPago} saldo={saldo} />
              </div>
            )}
          </section>

          {renta.notas && (
            <div className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
              <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Notas</p>
              <p className="mt-1 text-sm whitespace-pre-line text-slate-900">{renta.notas}</p>
            </div>
          )}
        </div>

        <aside className="lg:self-start">
          <div className="space-y-2 rounded-xl bg-white p-5 text-sm shadow-sm ring-1 ring-slate-200">
            <p className="mb-2 text-xs font-semibold tracking-wide text-slate-500 uppercase">Importe</p>
            <Linea etiqueta={`${renta.dias} ${renta.dias === 1 ? "día" : "días"} × ${formatoPesos.format(renta.tarifa_diaria)}`}
              valor={formatoPesos.format(renta.subtotal)} />
            {renta.cargos_extra > 0 && <Linea etiqueta="Cargos extra" valor={formatoPesos.format(renta.cargos_extra)} />}
            <Linea etiqueta={renta.aplica_iva ? `IVA ${renta.tasa_iva} %` : "Sin IVA"} valor={formatoPesos.format(renta.iva)} />
            <div className="border-t border-slate-200 pt-2">
              <Linea etiqueta="Total" valor={formatoPesos.format(renta.total)} fuerte />
            </div>
            <Linea etiqueta="Pagado" valor={formatoPesos.format(renta.pagado)} />
            {renta.estado !== "cancelada" && (
              <Linea etiqueta={saldo < 0 ? "Saldo a favor del cliente" : "Saldo"} valor={formatoPesos.format(Math.abs(saldo))} fuerte
                color={saldo < 0 ? "text-sky-700" : saldo > 0 ? "text-amber-700" : "text-emerald-700"} />
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}


function Tarjeta({ titulo, descripcion, children }: { titulo: string; descripcion: string; children: ReactNode }) {
  return (
    <section className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
      <p className="text-sm font-semibold text-slate-900">{titulo}</p>
      <p className="mb-4 text-xs text-slate-500">{descripcion}</p>
      {children}
    </section>
  );
}

function Linea({ etiqueta, valor, fuerte, color }: { etiqueta: string; valor: string; fuerte?: boolean; color?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <span className="text-slate-500">{etiqueta}</span>
      <span className={`text-right tabular-nums ${fuerte ? "font-semibold" : ""} ${color ?? "text-slate-900"}`}>{valor}</span>
    </div>
  );
}

function CasillaInspeccion({ titulo, inspeccion, crearHref, sinPermiso }: {
  titulo: string; inspeccion?: InspeccionResumen; crearHref: string | null; sinPermiso: string;
}) {
  return (
    <div className="rounded-lg p-4 ring-1 ring-slate-200">
      <p className="text-sm font-semibold text-slate-900">{titulo}</p>
      {inspeccion ? (
        <div className="mt-2 space-y-2">
          <EtiquetaInspeccion inspeccion={inspeccion} />
          <p className="text-xs text-slate-500">
            {fechaHora(inspeccion.fecha)} · {formatoKm.format(inspeccion.kilometraje)} km
          </p>
          <Link href={`/inspecciones/${inspeccion.id}`} className="inline-block text-sm font-semibold text-red-600 hover:text-red-700">
            Ver inspección
          </Link>
        </div>
      ) : crearHref ? (
        <Link href={crearHref}
          className="mt-2 inline-flex items-center gap-2 rounded-lg bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 ring-1 ring-slate-300 transition hover:bg-slate-50">
          <Camera className="h-4 w-4" aria-hidden />
          Hacer inspección
        </Link>
      ) : (
        <p className="mt-2 text-xs text-slate-500">{sinPermiso}</p>
      )}
    </div>
  );
}
