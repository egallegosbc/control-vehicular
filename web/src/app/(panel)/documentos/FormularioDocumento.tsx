"use client";

import Link from "next/link";
import { useActionState, useState, type ReactNode } from "react";
import { COBERTURAS, esSeguro, type Documento } from "@/lib/documentos";
import type { OpcionesDocumento } from "@/lib/documentos-servidor";
import type { EstadoFormulario } from "./acciones";

type Accion = (previo: EstadoFormulario, formData: FormData) => Promise<EstadoFormulario>;

const inicial: EstadoFormulario = { error: null, campos: {}, valores: {}, intento: 0 };

const claseCampo =
  "mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100 aria-invalid:border-red-500";

/** Valores iniciales: un documento guardado o los datos ya llenos de una renovación. */
export type ValoresDocumento = Partial<Record<keyof Documento, string | number | boolean | null>>;

type Props = {
  guardarAction: Accion;
  opciones: OpcionesDocumento;
  documento?: ValoresDocumento;
  /** Al editar o renovar no se cambia la unidad/chofer: se muestra este nombre. */
  deFijo?: string;
  /** Renovación: id del documento que se renueva. */
  renuevaA?: string;
  cancelarHref: string;
};

export function FormularioDocumento(props: Props) {
  const [estado, enviar, enviando] = useActionState(props.guardarAction, inicial);
  return <Contenido key={estado.intento} {...props} estado={estado} enviar={enviar} enviando={enviando} />;
}

function Contenido({ estado, enviar, enviando, opciones, documento, deFijo, renuevaA, cancelarHref }: Props & {
  estado: EstadoFormulario;
  enviar: (formData: FormData) => void;
  enviando: boolean;
}) {
  // Valor a mostrar: lo último que escribió el usuario, si no, lo guardado.
  const v = (campo: string): string => {
    if (campo in estado.valores) return estado.valores[campo];
    const guardado = documento?.[campo as keyof Documento];
    return guardado === null || guardado === undefined ? "" : String(guardado);
  };

  const [de, setDe] = useState<"vehiculo" | "chofer">(
    (v("de") || (v("chofer_id") ? "chofer" : "vehiculo")) === "chofer" ? "chofer" : "vehiculo",
  );
  const [tipo, setTipo] = useState(v("tipo_id"));
  const seguro = esSeguro(opciones.tipos.find((t) => t.id === tipo)?.nombre);

  return (
    <form action={enviar} className="space-y-6" noValidate>
      {estado.error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{estado.error}</p>
      )}

      <Seccion titulo="Documento">
        {deFijo ? (
          <div className="sm:col-span-2">
            {renuevaA && <input type="hidden" name="renueva_a" value={renuevaA} />}
            <input type="hidden" name="de" value={de} />
            <input type="hidden" name="vehiculo_id" value={v("vehiculo_id")} />
            <input type="hidden" name="chofer_id" value={v("chofer_id")} />
            <p className="text-sm font-medium text-slate-700">De</p>
            <p className="mt-1 text-sm text-slate-900">{deFijo}</p>
          </div>
        ) : (
          <>
            <fieldset className="sm:col-span-2">
              <legend className="text-sm font-medium text-slate-700">¿De quién es? *</legend>
              <div className="mt-1 flex gap-4">
                {([["vehiculo", "De una unidad"], ["chofer", "De un chofer"]] as const).map(([valor, texto]) => (
                  <label key={valor} className="flex items-center gap-2 text-sm text-slate-700">
                    <input type="radio" name="de" value={valor} checked={de === valor} onChange={() => setDe(valor)}
                      className="h-4 w-4 accent-red-600" />
                    {texto}
                  </label>
                ))}
              </div>
            </fieldset>
            {de === "vehiculo" ? (
              <Campo etiqueta="Unidad *" error={estado.campos.vehiculo_id}>
                <select name="vehiculo_id" defaultValue={v("vehiculo_id")} className={claseCampo} aria-invalid={!!estado.campos.vehiculo_id}>
                  <option value="">Elige…</option>
                  {opciones.vehiculos.map((o) => <option key={o.id} value={o.id}>{o.nombre}</option>)}
                </select>
              </Campo>
            ) : (
              <Campo etiqueta="Chofer *" error={estado.campos.chofer_id}>
                <select name="chofer_id" defaultValue={v("chofer_id")} className={claseCampo} aria-invalid={!!estado.campos.chofer_id}>
                  <option value="">Elige…</option>
                  {opciones.choferes.map((o) => <option key={o.id} value={o.id}>{o.nombre}</option>)}
                </select>
              </Campo>
            )}
          </>
        )}
        <Campo etiqueta="Tipo *" error={estado.campos.tipo_id}>
          <select name="tipo_id" value={tipo} onChange={(e) => setTipo(e.target.value)} className={claseCampo}
            aria-invalid={!!estado.campos.tipo_id}>
            <option value="">Elige…</option>
            {opciones.tipos.map((o) => <option key={o.id} value={o.id}>{o.nombre}</option>)}
          </select>
        </Campo>
        <Campo etiqueta="Descripción" ayuda="Ej. “Seguro anual”, “Verificación 1.er semestre”">
          <input name="descripcion" defaultValue={v("descripcion")} maxLength={200} className={claseCampo} />
        </Campo>
        <Campo etiqueta={seguro ? "Número de póliza" : "Número o folio"}>
          <input name="numero" defaultValue={v("numero")} maxLength={60} className={claseCampo} />
        </Campo>
        <Campo etiqueta={seguro ? "Aseguradora" : "Emitido por"} ayuda={seguro ? undefined : "Dependencia, verificentro, etc."}>
          <input name="proveedor" defaultValue={v("proveedor")} maxLength={120} className={claseCampo} />
        </Campo>
        <Campo etiqueta="Costo (MXN)" error={estado.campos.costo}>
          <input name="costo" type="number" inputMode="decimal" min={0} step="0.01" defaultValue={v("costo")}
            className={claseCampo} aria-invalid={!!estado.campos.costo} />
        </Campo>
      </Seccion>

      <Seccion titulo="Vigencia" nota="Con la fecha de vencimiento, la app avisa los días que elijas antes de que venza.">
        <Campo etiqueta="Vigente desde" error={estado.campos.vigente_desde}>
          <input name="vigente_desde" type="date" defaultValue={v("vigente_desde")} min="1990-01-01" max="2100-12-31"
            className={claseCampo} aria-invalid={!!estado.campos.vigente_desde} />
        </Campo>
        <Campo etiqueta="Vence el" error={estado.campos.vence_el}>
          <input name="vence_el" type="date" defaultValue={v("vence_el")} min="1990-01-01" max="2100-12-31"
            className={claseCampo} aria-invalid={!!estado.campos.vence_el} />
        </Campo>
        <Campo etiqueta="Avisar con (días de anticipación)" error={estado.campos.dias_aviso}>
          <input name="dias_aviso" type="number" inputMode="numeric" min={0} max={365} step={1}
            defaultValue={v("dias_aviso") || "30"} className={claseCampo} aria-invalid={!!estado.campos.dias_aviso} />
        </Campo>
      </Seccion>

      {seguro ? (
        <Seccion titulo="Datos del seguro"
          nota="El teléfono de siniestros se muestra en la ficha de la unidad para tenerlo a la mano en un choque.">
          <Campo etiqueta="Cobertura" error={estado.campos.cobertura}>
            <select name="cobertura" defaultValue={v("cobertura")} className={claseCampo} aria-invalid={!!estado.campos.cobertura}>
              <option value="">Sin dato</option>
              {COBERTURAS.map((c) => <option key={c.clave} value={c.clave}>{c.nombre}</option>)}
            </select>
          </Campo>
          <Campo etiqueta="Teléfono de siniestros">
            <input name="telefono_siniestros" type="tel" defaultValue={v("telefono_siniestros")} maxLength={30} className={claseCampo}
              placeholder="Ej. 800 000 0000" />
          </Campo>
          <Campo etiqueta="Deducible" ayuda="Ej. “5% daños materiales, 10% robo total”" ancho>
            <input name="deducible" defaultValue={v("deducible")} maxLength={200} className={claseCampo} />
          </Campo>
        </Seccion>
      ) : (
        <>
          {/* Si el tipo deja de ser seguro, estos datos se borran al guardar. */}
          <input type="hidden" name="cobertura" value="" />
          <input type="hidden" name="telefono_siniestros" value="" />
          <input type="hidden" name="deducible" value="" />
        </>
      )}

      <Seccion titulo="Notas">
        <Campo etiqueta="Notas" ancho>
          <textarea name="notas" defaultValue={v("notas")} rows={3} maxLength={2000} className={claseCampo} />
        </Campo>
      </Seccion>

      <div className="flex justify-end gap-3">
        <Link href={cancelarHref} className="rounded-lg px-4 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-100">
          Cancelar
        </Link>
        <button type="submit" disabled={enviando}
          className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-700 disabled:opacity-60">
          {enviando ? "Guardando…" : renuevaA ? "Guardar renovación" : "Guardar"}
        </button>
      </div>
    </form>
  );
}

function Seccion({ titulo, nota, children }: { titulo: string; nota?: string; children: ReactNode }) {
  return (
    <fieldset className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
      <legend className="sr-only">{titulo}</legend>
      <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">{titulo}</p>
      {nota && <p className="mt-1 text-xs text-slate-500">{nota}</p>}
      <div className="mt-3 grid gap-4 sm:grid-cols-2">{children}</div>
    </fieldset>
  );
}

function Campo({ etiqueta, error, ayuda, ancho, children }: {
  etiqueta: string; error?: string; ayuda?: string; ancho?: boolean; children: ReactNode;
}) {
  return (
    <label className={`block ${ancho ? "sm:col-span-2" : ""}`}>
      <span className="text-sm font-medium text-slate-700">{etiqueta}</span>
      {children}
      {error ? <span className="mt-1 block text-xs text-red-600">{error}</span>
        : ayuda ? <span className="mt-1 block text-xs text-slate-500">{ayuda}</span> : null}
    </label>
  );
}
