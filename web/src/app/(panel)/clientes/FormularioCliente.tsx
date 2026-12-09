"use client";

import Link from "next/link";
import { useActionState, useState, type ReactNode } from "react";
import type { Cliente } from "@/lib/clientes";
import { limpiarRfc, regimenesPara, validarRfc } from "@/lib/sat";
import type { EstadoFormulario } from "./acciones";

type Accion = (previo: EstadoFormulario, formData: FormData) => Promise<EstadoFormulario>;

const inicial: EstadoFormulario = { error: null, campos: {}, valores: {}, intento: 0 };

const claseCampo =
  "mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100 aria-invalid:border-red-500";

export function FormularioCliente({ guardarAction, cliente, cancelarHref }: {
  guardarAction: Accion;
  cliente?: Cliente;
  cancelarHref: string;
}) {
  const [estado, enviar, enviando] = useActionState(guardarAction, inicial);
  return <Contenido key={estado.intento} estado={estado} enviar={enviar} enviando={enviando}
    cliente={cliente} cancelarHref={cancelarHref} />;
}

function Contenido({ estado, enviar, enviando, cliente, cancelarHref }: {
  estado: EstadoFormulario;
  enviar: (formData: FormData) => void;
  enviando: boolean;
  cliente?: Cliente;
  cancelarHref: string;
}) {
  // Valor a mostrar: lo último que escribió el usuario, si no, lo guardado.
  const v = (campo: keyof Cliente): string => {
    if (campo in estado.valores) return estado.valores[campo];
    const guardado = cliente?.[campo];
    return guardado === null || guardado === undefined ? "" : String(guardado);
  };

  const [rfc, setRfc] = useState(v("rfc"));
  const [regimen, setRegimen] = useState(v("regimen_fiscal"));
  const revision = rfc ? validarRfc(rfc) : null;
  const regimenes = regimenesPara(rfc);
  const regimenValido = !regimen || regimenes.some((r) => r.clave === regimen);

  return (
    <form action={enviar} className="space-y-6" noValidate>
      {estado.error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{estado.error}</p>
      )}

      <Seccion titulo="Contacto">
        <Campo etiqueta="Nombre completo *" error={estado.campos.nombre} ancho>
          <input name="nombre" defaultValue={v("nombre")} maxLength={120} className={claseCampo}
            aria-invalid={!!estado.campos.nombre} />
        </Campo>
        <Campo etiqueta="Teléfono">
          <input name="telefono" type="tel" defaultValue={v("telefono")} maxLength={30} className={claseCampo} />
        </Campo>
        <Campo etiqueta="Correo" error={estado.campos.correo}>
          <input name="correo" type="email" defaultValue={v("correo")} maxLength={120} className={claseCampo}
            aria-invalid={!!estado.campos.correo} />
        </Campo>
        <Campo etiqueta="Identificación (INE / pasaporte)">
          <input name="identificacion" defaultValue={v("identificacion")} maxLength={40} className={claseCampo} />
        </Campo>
        <Campo etiqueta="Licencia de conducir">
          <input name="licencia" defaultValue={v("licencia")} maxLength={40} className={claseCampo} />
        </Campo>
      </Seccion>

      <Seccion titulo="Datos fiscales (para facturar)"
        nota="Opcionales. Si capturas alguno, se piden los cuatro, tal como aparecen en la constancia de situación fiscal.">
        <Campo etiqueta="RFC" error={estado.campos.rfc}
          ayuda={revision ? (revision.ok ? `Persona ${revision.tipo === "moral" ? "moral" : "física"}` : revision.error) : "12 caracteres (moral) o 13 (física)"}>
          <input name="rfc" value={rfc} onChange={(e) => setRfc(limpiarRfc(e.target.value))} maxLength={13}
            className={`${claseCampo} uppercase`} aria-invalid={!!estado.campos.rfc || (revision ? !revision.ok : false)} />
        </Campo>
        <Campo etiqueta="Código postal fiscal" error={estado.campos.codigo_postal_fiscal}>
          <input name="codigo_postal_fiscal" inputMode="numeric" defaultValue={v("codigo_postal_fiscal")} maxLength={5}
            className={claseCampo} aria-invalid={!!estado.campos.codigo_postal_fiscal} />
        </Campo>
        <Campo etiqueta="Razón social" error={estado.campos.razon_social}
          ayuda="Sin el régimen societario (ej. “CONSTRUCTORA DEMO”, sin “SA DE CV”)" ancho>
          <input name="razon_social" defaultValue={v("razon_social")} maxLength={250}
            className={`${claseCampo} uppercase`} aria-invalid={!!estado.campos.razon_social} />
        </Campo>
        <Campo etiqueta="Régimen fiscal" error={estado.campos.regimen_fiscal ?? (regimenValido ? undefined : "No aplica al tipo de persona del RFC.")} ancho>
          <select name="regimen_fiscal" value={regimen} onChange={(e) => setRegimen(e.target.value)} className={claseCampo}
            aria-invalid={!!estado.campos.regimen_fiscal || !regimenValido}>
            <option value="">Elige…</option>
            {/* Si el guardado ya no aplica, se muestra para que se pueda corregir. */}
            {!regimenValido && <option value={regimen}>{regimen} (no aplica)</option>}
            {regimenes.map((r) => <option key={r.clave} value={r.clave}>{r.clave} · {r.nombre}</option>)}
          </select>
        </Campo>
      </Seccion>

      <Seccion titulo="Crédito y notas">
        <Campo etiqueta="Límite de crédito (MXN)" error={estado.campos.limite_credito}
          ayuda="Saldo máximo pendiente. 0 = sin límite definido; al rentar solo se muestra un aviso">
          <input name="limite_credito" type="number" inputMode="decimal" min={0} step="0.01"
            defaultValue={v("limite_credito") || "0"} className={claseCampo} aria-invalid={!!estado.campos.limite_credito} />
        </Campo>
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
