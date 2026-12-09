"use client";

import Link from "next/link";
import { useActionState, type ReactNode } from "react";
import { TIPOS_LICENCIA, type Chofer } from "@/lib/choferes";
import type { Opcion } from "@/lib/vehiculos";
import type { EstadoFormulario } from "./acciones";

type Accion = (previo: EstadoFormulario, formData: FormData) => Promise<EstadoFormulario>;

const inicial: EstadoFormulario = { error: null, campos: {}, valores: {}, intento: 0 };

const claseCampo =
  "mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100 aria-invalid:border-red-500";

type Props = {
  guardarAction: Accion;
  chofer?: Chofer;
  sucursales: Opcion[];
  /** El propio chofer: solo ve teléfono, correo y contacto de emergencia. */
  soloContacto?: boolean;
  /** El usuario solo puede elegir sus sucursales (no "Sin sucursal"). */
  sucursalObligatoria?: boolean;
  cancelarHref: string;
};

export function FormularioChofer(props: Props) {
  const [estado, enviar, enviando] = useActionState(props.guardarAction, inicial);
  return <Contenido key={estado.intento} {...props} estado={estado} enviar={enviar} enviando={enviando} />;
}

function Contenido({ estado, enviar, enviando, chofer, sucursales, soloContacto, sucursalObligatoria, cancelarHref }: Props & {
  estado: EstadoFormulario;
  enviar: (formData: FormData) => void;
  enviando: boolean;
}) {
  // Valor a mostrar: lo último que escribió el usuario, si no, lo guardado.
  const v = (campo: keyof Chofer): string => {
    if (campo in estado.valores) return estado.valores[campo];
    const guardado = chofer?.[campo];
    return guardado === null || guardado === undefined ? "" : String(guardado);
  };

  const contacto = (
    <>
      <Campo etiqueta="Teléfono">
        <input name="telefono" type="tel" defaultValue={v("telefono")} maxLength={30} className={claseCampo} />
      </Campo>
      <Campo etiqueta="Correo" error={estado.campos.correo}>
        <input name="correo" type="email" defaultValue={v("correo")} maxLength={120} className={claseCampo}
          aria-invalid={!!estado.campos.correo} />
      </Campo>
      <Campo etiqueta="Contacto de emergencia" ayuda="Nombre, parentesco y teléfono" ancho>
        <input name="contacto_emergencia" defaultValue={v("contacto_emergencia")} maxLength={200} className={claseCampo}
          placeholder="Ej. Rosa Ramírez (esposa) · 55 1234 5678" />
      </Campo>
    </>
  );

  return (
    <form action={enviar} className="space-y-6" noValidate>
      {estado.error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{estado.error}</p>
      )}

      {soloContacto ? (
        <Seccion titulo="Tus datos de contacto"
          nota="Para cambiar tu nombre, sucursal o licencia, pídeselo a tu gerente.">
          {contacto}
        </Seccion>
      ) : (
        <>
          <Seccion titulo="Datos personales">
            <Campo etiqueta="Nombre completo *" error={estado.campos.nombre} ancho>
              <input name="nombre" defaultValue={v("nombre")} maxLength={120} className={claseCampo}
                aria-invalid={!!estado.campos.nombre} />
            </Campo>
            {contacto}
            <Campo etiqueta={sucursalObligatoria ? "Sucursal *" : "Sucursal"} error={estado.campos.sucursal_id}>
              <select name="sucursal_id" defaultValue={v("sucursal_id")} className={claseCampo}
                aria-invalid={!!estado.campos.sucursal_id}>
                <option value="">{sucursalObligatoria ? "Elige…" : "Sin sucursal"}</option>
                {sucursales.map((s) => <option key={s.id} value={s.id}>{s.nombre}</option>)}
              </select>
            </Campo>
          </Seccion>

          <Seccion titulo="Licencia de conducir"
            nota="Con la fecha de vencimiento, la app avisa 30 días antes y cuando ya venció.">
            <Campo etiqueta="Número de licencia" error={estado.campos.licencia_numero}>
              <input name="licencia_numero" defaultValue={v("licencia_numero")} maxLength={30}
                className={`${claseCampo} uppercase`} aria-invalid={!!estado.campos.licencia_numero} />
            </Campo>
            <Campo etiqueta="Tipo" error={estado.campos.licencia_tipo}>
              <select name="licencia_tipo" defaultValue={v("licencia_tipo")} className={claseCampo}
                aria-invalid={!!estado.campos.licencia_tipo}>
                <option value="">Sin dato</option>
                <optgroup label="Federal (SCT)">
                  {TIPOS_LICENCIA.filter((t) => t.clave.startsWith("federal")).map((t) => (
                    <option key={t.clave} value={t.clave}>{t.nombre} · {t.detalle}</option>
                  ))}
                </optgroup>
                <optgroup label="Estatal">
                  {TIPOS_LICENCIA.filter((t) => t.clave.startsWith("estatal")).map((t) => (
                    <option key={t.clave} value={t.clave}>{t.nombre} · {t.detalle}</option>
                  ))}
                </optgroup>
              </select>
            </Campo>
            <Campo etiqueta="Vence el" error={estado.campos.licencia_vence}>
              <input name="licencia_vence" type="date" defaultValue={v("licencia_vence")} min="1990-01-01" max="2100-12-31"
                className={claseCampo} aria-invalid={!!estado.campos.licencia_vence} />
            </Campo>
          </Seccion>

          <Seccion titulo="Notas">
            <Campo etiqueta="Notas" ancho>
              <textarea name="notas" defaultValue={v("notas")} rows={3} maxLength={2000} className={claseCampo} />
            </Campo>
          </Seccion>
        </>
      )}

      <div className="flex justify-end gap-3">
        <Link href={cancelarHref} className="rounded-lg px-4 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-100">
          Cancelar
        </Link>
        <button type="submit" disabled={enviando}
          className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-700 disabled:opacity-60">
          {enviando ? "Guardando…" : "Guardar"}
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
