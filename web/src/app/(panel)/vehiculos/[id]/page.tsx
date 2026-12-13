import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Camera, FilePlus, KeyRound, Pencil, Phone, RotateCcw, Trash2 } from "lucide-react";
import { EtiquetaRenta } from "@/components/EtiquetaRenta";
import { TablaDocumentos } from "@/components/TablaDocumentos";
import { TablaInspecciones } from "@/components/TablaInspecciones";
import { inspeccionesDe } from "@/lib/inspecciones-servidor";
import { esSeguro } from "@/lib/documentos";
import { documentosDe } from "@/lib/documentos-servidor";
import { formatoFecha, hoyMexico } from "@/lib/fechas";
import type { EstadoRenta } from "@/lib/rentas";
import { EtiquetaEstado } from "@/components/EtiquetaEstado";
import { puede, soloPropios, type Modulo } from "@/lib/permisos";
import { crearClienteServidor } from "@/lib/supabase/server";
import { exigirModulo, puedeVerModulo } from "@/lib/usuario-actual";
import { formatoKm, formatoPesos } from "@/lib/vehiculos";
import { cargarVehiculo } from "@/lib/vehiculos-servidor";
import { darDeBaja, reactivar } from "../acciones";
import { BotonConfirmar } from "@/components/BotonConfirmar";

export const metadata: Metadata = { title: "Detalle de unidad" };

const SECCIONES: { clave: string; titulo: string; modulo: Modulo | null; descripcion: string }[] = [
  { clave: "datos", titulo: "Datos", modulo: null, descripcion: "" },
  { clave: "rentas", titulo: "Rentas", modulo: "rentas", descripcion: "Historial de rentas de esta unidad" },
  { clave: "documentos", titulo: "Documentos", modulo: "documentos", descripcion: "Pólizas, tarjeta de circulación, verificaciones y permisos" },
  { clave: "inspecciones", titulo: "Inspecciones", modulo: "inspecciones", descripcion: "Fotos y revisión del estado de la unidad" },
  { clave: "combustible", titulo: "Combustible", modulo: "combustible", descripcion: "Cargas, litros y rendimiento (km/l)" },
  { clave: "mantenimiento", titulo: "Mantenimiento", modulo: "mantenimiento", descripcion: "Servicios, órdenes de taller y próximos mantenimientos" },
  { clave: "gastos", titulo: "Gastos", modulo: "gastos", descripcion: "Gastos asignados a esta unidad y costo por km" },
];

const AVISOS: Record<string, { texto: string; tipo: "ok" | "error" }> = {
  "dada-de-baja": { texto: "La unidad se dio de baja. Ya no aparece en la lista principal.", tipo: "ok" },
  reactivada: { texto: "La unidad se reactivó.", tipo: "ok" },
  "en-renta": { texto: "No se puede dar de baja una unidad que está en renta.", tipo: "error" },
  "sin-permiso": { texto: "No tienes permiso para hacer este cambio.", tipo: "error" },
  "documento-eliminado": { texto: "El documento se eliminó junto con sus archivos.", tipo: "ok" },
  "inspeccion-eliminada": { texto: "La inspección se eliminó junto con sus fotos.", tipo: "ok" },
  "no-guardado": { texto: "No se pudo guardar el cambio; el estado de la unidad cambió. Revisa e intenta de nuevo.", tipo: "error" },
};

function param(valor: string | string[] | undefined): string {
  return (Array.isArray(valor) ? valor[0] : valor) ?? "";
}

export default async function PaginaVehiculo({ params, searchParams }: PageProps<"/vehiculos/[id]">) {
  const usuario = await exigirModulo("vehiculos");
  const [{ id }, sp] = await Promise.all([params, searchParams]);

  const vehiculo = await cargarVehiculo(id, usuario);
  if (!vehiculo) notFound();

  // Nombres de tipo, sucursal y chofer (aunque estén inactivos).
  const supabase = await crearClienteServidor();
  const { data: rel } = await supabase
    .from("vehiculos")
    .select("tipo:catalogos(nombre), sucursal:sucursales(nombre), chofer:choferes(nombre)")
    .eq("id", id)
    .maybeSingle();
  const nombres = rel as unknown as {
    tipo: { nombre: string } | null;
    sucursal: { nombre: string } | null;
    chofer: { nombre: string } | null;
  } | null;

  const secciones = SECCIONES.filter((s) => !s.modulo || puedeVerModulo(usuario, s.modulo));
  const seccion = secciones.find((s) => s.clave === param(sp.seccion)) ?? secciones[0];
  const aviso = AVISOS[param(sp.aviso)];

  const captura = !soloPropios(usuario.rol, "vehiculos");
  const puedeEditar = captura && puede(usuario.rol, "vehiculos", "editar");
  const puedeBaja = captura && puede(usuario.rol, "vehiculos", "borrar");
  const esBaja = vehiculo.estado === "baja";

  // Historial de rentas (solo si se abre esa sección).
  type FilaRenta = { id: string; folio: number; estado: EstadoRenta; fecha_inicio: string; fecha_fin: string; total: number; cliente: { nombre: string } | null };
  let rentas: FilaRenta[] = [];
  if (seccion.clave === "rentas") {
    const { data } = await supabase
      .from("rentas_resumen")
      .select("id, folio, estado, fecha_inicio, fecha_fin, total, cliente:clientes(nombre)")
      .eq("vehiculo_id", id)
      .order("fecha_inicio", { ascending: false })
      .limit(20);
    rentas = (data ?? []) as unknown as FilaRenta[];
  }
  // Documentos: se cargan en su pestaña y en Datos (para el teléfono de siniestros del seguro vigente).
  const verDocumentos = puedeVerModulo(usuario, "documentos");
  const documentos = verDocumentos && (seccion.clave === "documentos" || seccion.clave === "datos")
    ? await documentosDe("vehiculo_id", id) : [];
  const seguroVigente = documentos.find((d) => !d.reemplazado && esSeguro(d.tipo?.nombre)
    && d.estado_vencimiento !== "vencido" && d.telefono_siniestros);
  const puedeAgregarDocumento = verDocumentos && puede(usuario.rol, "documentos", "crear");
  const hoy = hoyMexico();

  const inspecciones = seccion.clave === "inspecciones" ? await inspeccionesDe("vehiculo_id", id) : [];
  const puedeInspeccionar = puedeVerModulo(usuario, "inspecciones") && puede(usuario.rol, "inspecciones", "crear") && !esBaja;

  const puedeRentar = puedeVerModulo(usuario, "rentas") && puede(usuario.rol, "rentas", "crear") && !esBaja;

  const datos: [string, string][] = [
    ["Tipo", nombres?.tipo?.nombre ?? "—"],
    ["Marca", vehiculo.marca ?? "—"],
    ["Modelo", vehiculo.modelo ?? "—"],
    ["Año", vehiculo.anio ? String(vehiculo.anio) : "—"],
    ["Color", vehiculo.color ?? "—"],
    ["Placa", vehiculo.placa ?? "—"],
    ["VIN", vehiculo.vin ?? "—"],
    ["Kilometraje", `${formatoKm.format(Number(vehiculo.kilometraje_actual))} km`],
    ["Tarifa diaria", vehiculo.tarifa_diaria !== null ? formatoPesos.format(Number(vehiculo.tarifa_diaria)) : "—"],
    ["Sucursal", nombres?.sucursal?.nombre ?? "—"],
    ["Chofer asignado", nombres?.chofer?.nombre ?? "—"],
    ["Alta en el sistema", new Date(vehiculo.creado_en).toLocaleDateString("es-MX", { dateStyle: "medium" })],
  ];

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link href="/vehiculos" className="text-sm text-slate-500 hover:text-slate-900">← Vehículos</Link>
          <div className="mt-1 flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold text-slate-900">{vehiculo.nombre}</h1>
            <EtiquetaEstado estado={vehiculo.estado} />
          </div>
          <p className="text-sm text-slate-500">
            {[vehiculo.placa, vehiculo.marca, vehiculo.modelo, vehiculo.anio].filter(Boolean).join(" · ") || "Sin datos de placa ni modelo"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {puedeEditar && (
            <Link href={`/vehiculos/${id}/editar`}
              className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-slate-700 ring-1 ring-slate-300 transition hover:bg-slate-50">
              <Pencil className="h-4 w-4" aria-hidden />
              Editar
            </Link>
          )}
          {puedeBaja && !esBaja && vehiculo.estado !== "en_renta" && (
            <form action={darDeBaja.bind(null, id)}>
              <BotonConfirmar
                mensaje={`¿Dar de baja "${vehiculo.nombre}"? Dejará de aparecer en la lista, pero su historial se conserva y se puede reactivar.`}
                className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-red-600 ring-1 ring-red-200 transition hover:bg-red-50">
                <Trash2 className="h-4 w-4" aria-hidden />
                Dar de baja
              </BotonConfirmar>
            </form>
          )}
          {puedeBaja && esBaja && (
            <form action={reactivar.bind(null, id)}>
              <BotonConfirmar mensaje={`¿Reactivar "${vehiculo.nombre}"?`}
                className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-700">
                <RotateCcw className="h-4 w-4" aria-hidden />
                Reactivar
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

      <nav className="flex gap-1 overflow-x-auto border-b border-slate-200" aria-label="Secciones de la unidad">
        {secciones.map((s) => {
          const activa = s.clave === seccion.clave;
          return (
            <Link key={s.clave}
              href={s.clave === "datos" ? `/vehiculos/${id}` : `/vehiculos/${id}?seccion=${s.clave}`}
              aria-current={activa ? "page" : undefined}
              className={`border-b-2 px-4 py-2 text-sm font-medium whitespace-nowrap transition ${
                activa ? "border-red-600 text-red-600" : "border-transparent text-slate-500 hover:text-slate-900"
              }`}>
              {s.titulo}
            </Link>
          );
        })}
      </nav>

      {seccion.clave === "datos" ? (
        <section className="space-y-4">
          {seguroVigente && (
            <a href={`tel:${seguroVigente.telefono_siniestros?.replace(/[^\d+]/g, "")}`}
              className="flex flex-wrap items-center gap-3 rounded-xl bg-red-50 p-4 text-red-800 ring-1 ring-red-200 transition hover:bg-red-100">
              <Phone className="h-6 w-6" aria-hidden />
              <span>
                <span className="block text-xs font-semibold tracking-wide uppercase">
                  Siniestros · {seguroVigente.proveedor ?? "Aseguradora"}{seguroVigente.numero ? ` · póliza ${seguroVigente.numero}` : ""}
                </span>
                <span className="text-xl font-bold tabular-nums">{seguroVigente.telefono_siniestros}</span>
              </span>
            </a>
          )}
          <dl className="grid gap-x-6 gap-y-4 rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200 sm:grid-cols-2 lg:grid-cols-3">
            {datos.map(([etiqueta, valor]) => (
              <div key={etiqueta}>
                <dt className="text-xs font-semibold tracking-wide text-slate-500 uppercase">{etiqueta}</dt>
                <dd className="mt-1 text-sm break-words text-slate-900">{valor}</dd>
              </div>
            ))}
          </dl>
          {vehiculo.notas && (
            <div className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
              <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Notas</p>
              <p className="mt-1 text-sm whitespace-pre-line text-slate-900">{vehiculo.notas}</p>
            </div>
          )}
        </section>
      ) : seccion.clave === "documentos" ? (
        <section className="space-y-3">
          {puedeAgregarDocumento && !esBaja && (
            <Link href={`/documentos/nuevo?vehiculo=${id}`}
              className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-700">
              <FilePlus className="h-4 w-4" aria-hidden />
              Agregar documento
            </Link>
          )}
          {documentos.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-500">
              Esta unidad aún no tiene documentos (póliza, tarjeta de circulación, verificación…).
            </p>
          ) : (
            <TablaDocumentos documentos={documentos} hoy={hoy} />
          )}
        </section>
      ) : seccion.clave === "inspecciones" ? (
        <section className="space-y-3">
          {puedeInspeccionar && (
            <Link href={`/inspecciones/nuevo?vehiculo=${id}`}
              className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-700">
              <Camera className="h-4 w-4" aria-hidden />
              Inspeccionar unidad
            </Link>
          )}
          {inspecciones.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-500">
              Esta unidad aún no tiene inspecciones. Toma fotos de frente, atrás, lados y tablero para dejar registro de su estado.
            </p>
          ) : (
            <TablaInspecciones inspecciones={inspecciones} />
          )}
        </section>
      ) : seccion.clave === "rentas" ? (
        <section className="space-y-3">
          {puedeRentar && (
            <Link href={`/rentas/nueva?vehiculo=${id}`}
              className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-700">
              <KeyRound className="h-4 w-4" aria-hidden />
              Rentar esta unidad
            </Link>
          )}
          {rentas.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-500">
              Esta unidad aún no tiene rentas.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-xl bg-white shadow-sm ring-1 ring-slate-200">
              <table className="min-w-full text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs font-semibold tracking-wide text-slate-500 uppercase">
                  <tr>
                    <th className="px-4 py-3">Folio</th>
                    <th className="px-4 py-3">Cliente</th>
                    <th className="px-4 py-3">Fechas</th>
                    <th className="px-4 py-3 text-right">Total</th>
                    <th className="px-4 py-3">Estado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rentas.map((r) => (
                    <tr key={r.id} className="transition hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <Link href={`/rentas/${r.id}`} className="font-medium text-slate-900 hover:text-red-600">#{r.folio}</Link>
                      </td>
                      <td className="px-4 py-3">{r.cliente?.nombre ?? "—"}</td>
                      <td className="px-4 py-3 whitespace-nowrap">{formatoFecha(r.fecha_inicio)} → {formatoFecha(r.fecha_fin)}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{formatoPesos.format(Number(r.total))}</td>
                      <td className="px-4 py-3"><EtiquetaRenta estado={r.estado} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : (
        <section className="rounded-xl border border-dashed border-slate-300 bg-white p-6">
          <p className="text-sm font-semibold text-slate-700">{seccion.descripcion}</p>
          <p className="mt-1 text-sm text-slate-500">
            Esta sección se llenará cuando el módulo de {seccion.titulo.toLowerCase()} esté terminado.
          </p>
        </section>
      )}
    </div>
  );
}
