import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FilePlus, Pencil, RotateCcw, UserX } from "lucide-react";
import { BotonConfirmar } from "@/components/BotonConfirmar";
import { EtiquetaLicencia } from "@/components/EtiquetaLicencia";
import { TablaDocumentos } from "@/components/TablaDocumentos";
import { documentosDe } from "@/lib/documentos-servidor";
import {
  DIAS_AVISO_LICENCIA, TIPOS_LICENCIA, estadoLicencia, nombreLicencia, textoDiasLicencia,
} from "@/lib/choferes";
import { cargarChofer } from "@/lib/choferes-servidor";
import { formatoFecha, hoyMexico } from "@/lib/fechas";
import { puede, soloPropios } from "@/lib/permisos";
import { crearClienteServidor } from "@/lib/supabase/server";
import { exigirModulo, puedeVerModulo } from "@/lib/usuario-actual";
import { COLOR_ESTADO, NOMBRE_ESTADO, type EstadoVehiculo } from "@/lib/vehiculos";
import { asignarUnidad, darDeBajaChofer, quitarUnidad, reactivarChofer } from "../acciones";
import { FormularioAsignar, type UnidadDisponible } from "./FormularioAsignar";

export const metadata: Metadata = { title: "Detalle de chofer" };

const AVISOS: Record<string, { texto: string; tipo: "ok" | "error" }> = {
  guardado: { texto: "Cambios guardados.", tipo: "ok" },
  baja: { texto: "El chofer quedó dado de baja y sus unidades quedaron sin chofer.", tipo: "ok" },
  reactivado: { texto: "El chofer está activo de nuevo. Puedes asignarle unidades desde Vehículos.", tipo: "ok" },
  "sin-permiso": { texto: "Solo gerente o administrador pueden dar de baja o reactivar choferes.", tipo: "error" },
  asignada: { texto: "Unidad asignada.", tipo: "ok" },
  quitada: { texto: "La unidad quedó sin chofer.", tipo: "ok" },
  "sin-permiso-unidad": { texto: "No tienes permiso para cambiar el chofer de las unidades.", tipo: "error" },
  "documento-eliminado": { texto: "El documento se eliminó junto con sus archivos.", tipo: "ok" },
  "no-guardado": { texto: "No se pudo guardar el cambio; recarga la página e intenta de nuevo.", tipo: "error" },
};

const PESTANAS = [
  { clave: "datos", titulo: "Datos" },
  { clave: "unidades", titulo: "Unidades asignadas" },
  { clave: "licencia", titulo: "Licencia" },
  { clave: "documentos", titulo: "Documentos" },
] as const;

type FilaUnidad = {
  id: string;
  nombre: string;
  marca: string | null;
  modelo: string | null;
  anio: number | null;
  placa: string | null;
  estado: EstadoVehiculo;
  tipo: { nombre: string } | null;
};

const fechaHora = (iso: string) =>
  new Date(iso).toLocaleDateString("es-MX", { dateStyle: "medium", timeZone: "America/Mexico_City" });

function param(valor: string | string[] | undefined): string {
  return (Array.isArray(valor) ? valor[0] : valor) ?? "";
}

export default async function PaginaChofer({ params, searchParams }: PageProps<"/choferes/[id]">) {
  const usuario = await exigirModulo("choferes");
  const [{ id }, sp] = await Promise.all([params, searchParams]);

  const chofer = await cargarChofer(id);
  if (!chofer) notFound();

  const pestana = PESTANAS.find((p) => p.clave === param(sp.seccion)) ?? PESTANAS[0];
  const aviso = AVISOS[param(sp.aviso)];
  const hoy = hoyMexico();
  const lic = estadoLicencia(chofer.licencia_vence, hoy);
  const tipo = TIPOS_LICENCIA.find((t) => t.clave === chofer.licencia_tipo);

  const propio = soloPropios(usuario.rol, "choferes");
  const puedeEditar = puede(usuario.rol, "choferes", "editar");
  const puedeBaja = puede(usuario.rol, "choferes", "borrar");
  const verUnidades = puedeVerModulo(usuario, "vehiculos");
  const puedeAsignar = verUnidades && puede(usuario.rol, "vehiculos", "editar") && !soloPropios(usuario.rol, "vehiculos");

  // Unidades asignadas (también para decir cuántas se liberan al dar de baja).
  let unidades: FilaUnidad[] = [];
  if (verUnidades) {
    const supabase = await crearClienteServidor();
    const { data } = await supabase
      .from("vehiculos")
      .select("id, nombre, marca, modelo, anio, placa, estado, tipo:catalogos(nombre)")
      .eq("chofer_id", id)
      .order("nombre")
      .limit(100);
    unidades = (data ?? []) as unknown as FilaUnidad[];
  }

  // Unidades que se le pueden asignar (las que no son suyas y no están dadas de baja).
  let disponibles: UnidadDisponible[] = [];
  if (puedeAsignar && chofer.activo && pestana.clave === "unidades") {
    const supabase = await crearClienteServidor();
    const { data } = await supabase
      .from("vehiculos")
      .select("id, nombre, placa, chofer_id, chofer:choferes(nombre)")
      .neq("estado", "baja")
      .order("nombre")
      .limit(500);
    disponibles = ((data ?? []) as unknown as {
      id: string; nombre: string; placa: string | null; chofer_id: string | null; chofer: { nombre: string } | null;
    }[])
      .filter((u) => u.chofer_id !== id)
      .map((u) => ({ id: u.id, nombre: u.nombre, placa: u.placa, choferActual: u.chofer?.nombre ?? null }));
  }

  const mensajeBaja = unidades.length
    ? `¿Dar de baja a "${chofer.nombre}"? ${unidades.length === 1 ? "Su unidad quedará" : `Sus ${unidades.length} unidades quedarán`} sin chofer. El expediente no se borra.`
    : `¿Dar de baja a "${chofer.nombre}"? El expediente no se borra y se puede reactivar.`;

  const datos: [string, string][] = [
    ["Teléfono", chofer.telefono ?? "—"],
    ["Correo", chofer.correo ?? "—"],
    ["Sucursal", chofer.sucursal ?? "Sin sucursal"],
    ["Contacto de emergencia", chofer.contacto_emergencia ?? "—"],
    ["Licencia", [nombreLicencia(chofer.licencia_tipo), chofer.licencia_numero].filter(Boolean).join(" · ") || "—"],
    ["Usuario del sistema", chofer.usuario_id ? "Sí, entra a la app" : "No (se liga en Usuarios)"],
    ["Alta en el sistema", fechaHora(chofer.creado_en)],
    ...(chofer.baja_en ? [["Baja", fechaHora(chofer.baja_en)] as [string, string]] : []),
  ];

  const verDocumentos = puedeVerModulo(usuario, "documentos");
  const documentos = verDocumentos && pestana.clave === "documentos" ? await documentosDe("chofer_id", id) : [];
  const puedeAgregarDocumento = verDocumentos && puede(usuario.rol, "documentos", "crear") && chofer.activo;

  const pestanas = PESTANAS.filter((p) => (p.clave !== "unidades" || verUnidades) && (p.clave !== "documentos" || verDocumentos));

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link href="/choferes" className="text-sm text-slate-500 hover:text-slate-900">← Choferes</Link>
          <div className="mt-1 flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold text-slate-900">{chofer.nombre}</h1>
            {!chofer.activo && (
              <span className="inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600 ring-1 ring-slate-200 ring-inset">
                Dado de baja
              </span>
            )}
            <EtiquetaLicencia estado={lic.estado} />
          </div>
          <p className="text-sm text-slate-500">
            {[chofer.sucursal ?? "Sin sucursal", chofer.telefono].filter(Boolean).join(" · ")}
            {verUnidades && ` · ${unidades.length === 1 ? "1 unidad" : `${unidades.length} unidades`}`}
          </p>
        </div>
        <div className="flex flex-wrap items-start gap-2">
          {puedeEditar && (
            <Link href={`/choferes/${id}/editar`}
              className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-slate-700 ring-1 ring-slate-300 transition hover:bg-slate-50">
              <Pencil className="h-4 w-4" aria-hidden />
              {propio ? "Editar mis datos" : "Editar"}
            </Link>
          )}
          {puedeBaja && chofer.activo && (
            <form action={darDeBajaChofer.bind(null, id)}>
              <BotonConfirmar mensaje={mensajeBaja}
                className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-red-700 ring-1 ring-red-200 transition hover:bg-red-50">
                <UserX className="h-4 w-4" aria-hidden />
                Dar de baja
              </BotonConfirmar>
            </form>
          )}
          {puedeBaja && !chofer.activo && (
            <form action={reactivarChofer.bind(null, id)}>
              <BotonConfirmar mensaje={`¿Reactivar a "${chofer.nombre}"?`}
                className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-slate-700 ring-1 ring-slate-300 transition hover:bg-slate-50">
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

      {chofer.activo && (lic.estado === "vencida" || lic.estado === "por_vencer") && (
        <div className={`rounded-xl p-4 text-sm ring-1 ${lic.estado === "vencida"
          ? "bg-red-50 text-red-800 ring-red-200" : "bg-amber-50 text-amber-900 ring-amber-200"}`}>
          <p className="font-semibold">
            {lic.estado === "vencida" ? "Licencia vencida" : "Licencia por vencer"}: {textoDiasLicencia(lic.dias).toLowerCase()}
            {" "}({formatoFecha(chofer.licencia_vence)}).
          </p>
          <p className="mt-1">
            {lic.estado === "vencida"
              ? "No debería manejar hasta renovarla. Al renovarla, actualiza la fecha en Editar."
              : "Conviene programar la renovación. Al renovarla, actualiza la fecha en Editar."}
          </p>
        </div>
      )}

      <nav className="flex gap-1 overflow-x-auto border-b border-slate-200" aria-label="Secciones del chofer">
        {pestanas.map((p) => {
          const activa = p.clave === pestana.clave;
          return (
            <Link key={p.clave} href={p.clave === "datos" ? `/choferes/${id}` : `/choferes/${id}?seccion=${p.clave}`}
              aria-current={activa ? "page" : undefined}
              className={`border-b-2 px-4 py-2 text-sm font-medium whitespace-nowrap transition ${
                activa ? "border-red-600 text-red-600" : "border-transparent text-slate-500 hover:text-slate-900"
              }`}>
              {p.titulo}{p.clave === "unidades" ? ` (${unidades.length})` : ""}
            </Link>
          );
        })}
      </nav>

      {pestana.clave === "documentos" && verDocumentos ? (
        <section className="space-y-3">
          {puedeAgregarDocumento && (
            <Link href={`/documentos/nuevo?chofer=${id}`}
              className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-700">
              <FilePlus className="h-4 w-4" aria-hidden />
              Agregar documento
            </Link>
          )}
          {documentos.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-500">
              Aún no tiene documentos (copia de la licencia, constancias, exámenes médicos…).
            </p>
          ) : (
            <TablaDocumentos documentos={documentos} hoy={hoy} />
          )}
        </section>
      ) : pestana.clave === "licencia" ? (
        <section className="grid gap-4 lg:grid-cols-3">
          <dl className="grid gap-x-6 gap-y-4 rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200 sm:grid-cols-2 lg:col-span-2">
            <div>
              <dt className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Número</dt>
              <dd className="mt-1 font-mono text-sm text-slate-900">{chofer.licencia_numero ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Tipo</dt>
              <dd className="mt-1 text-sm text-slate-900">
                {tipo ? <>{tipo.nombre}<span className="block text-xs text-slate-500">{tipo.detalle}</span></> : "—"}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Vence el</dt>
              <dd className="mt-1 text-sm text-slate-900">{formatoFecha(chofer.licencia_vence)}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Aviso</dt>
              <dd className="mt-1 text-sm text-slate-900">{DIAS_AVISO_LICENCIA} días antes del vencimiento</dd>
            </div>
          </dl>
          <div className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
            <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Vigencia</p>
            <div className="mt-2"><EtiquetaLicencia estado={lic.estado} /></div>
            <p className="mt-2 text-sm text-slate-700">{textoDiasLicencia(lic.dias)}</p>
            <p className="mt-3 text-xs text-slate-500">La foto de la licencia se guarda en la pestaña Documentos (tipo “Licencia de conducir”).</p>
          </div>
        </section>
      ) : pestana.clave === "unidades" && verUnidades ? (
        <section className="space-y-4">
          {puedeAsignar && chofer.activo && (disponibles.length > 0
            ? <FormularioAsignar guardarAction={asignarUnidad.bind(null, id)} unidades={disponibles} chofer={chofer.nombre} />
            : <p className="text-sm text-slate-500">No hay otras unidades disponibles para asignar.</p>)}
          {unidades.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-500">
              {chofer.activo
                ? puedeAsignar
                  ? "No tiene unidades asignadas. Elige una arriba en “Asignar unidad”."
                  : "No tiene unidades asignadas."
                : "No tiene unidades: al darlo de baja quedaron sin chofer. Para asignarle unidades, primero reactívalo."}
            </p>
          ) : (
            <div className="overflow-x-auto rounded-xl bg-white shadow-sm ring-1 ring-slate-200">
              <table className="min-w-full text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs font-semibold tracking-wide text-slate-500 uppercase">
                  <tr>
                    <th className="px-4 py-3">Unidad</th>
                    <th className="px-4 py-3">Tipo</th>
                    <th className="px-4 py-3">Placa</th>
                    <th className="px-4 py-3">Estado</th>
                    {puedeAsignar && <th className="px-4 py-3"><span className="sr-only">Acciones</span></th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {unidades.map((u) => (
                    <tr key={u.id} className="transition hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <Link href={`/vehiculos/${u.id}`} className="font-medium text-slate-900 hover:text-red-600">{u.nombre}</Link>
                        <p className="text-xs text-slate-500">{[u.marca, u.modelo, u.anio].filter(Boolean).join(" ") || "—"}</p>
                      </td>
                      <td className="px-4 py-3">{u.tipo?.nombre ?? "—"}</td>
                      <td className="px-4 py-3 font-mono text-xs">{u.placa ?? "—"}</td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${COLOR_ESTADO[u.estado]}`}>
                          {NOMBRE_ESTADO[u.estado]}
                        </span>
                      </td>
                      {puedeAsignar && (
                        <td className="px-4 py-3 text-right">
                          <form action={quitarUnidad.bind(null, id, u.id)}>
                            <BotonConfirmar mensaje={`¿Quitar "${u.nombre}" a ${chofer.nombre}? La unidad quedará sin chofer.`}
                              className="text-sm font-medium text-slate-500 hover:text-red-600">
                              Quitar
                            </BotonConfirmar>
                          </form>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : (
        <section className="space-y-4">
          <dl className="grid gap-x-6 gap-y-4 rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200 sm:grid-cols-2 lg:grid-cols-3">
            {datos.map(([etiqueta, valor]) => (
              <div key={etiqueta}>
                <dt className="text-xs font-semibold tracking-wide text-slate-500 uppercase">{etiqueta}</dt>
                <dd className="mt-1 text-sm break-words text-slate-900">{valor}</dd>
              </div>
            ))}
          </dl>
          {chofer.notas && (
            <div className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
              <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Notas</p>
              <p className="mt-1 text-sm whitespace-pre-line text-slate-900">{chofer.notas}</p>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
