import { Suspense } from "react";
import { LogOut } from "lucide-react";
import { MenuLateral } from "@/components/MenuLateral";
import { NOMBRE_ROL } from "@/lib/permisos";
import { menuDeUsuario, obtenerUsuarioActual } from "@/lib/usuario-actual";
import { cerrarSesion } from "../login/acciones";

export default function LayoutPanel({ children }: LayoutProps<"/">) {
  return (
    <Suspense fallback={<CargandoPanel />}>
      <Panel>{children}</Panel>
    </Suspense>
  );
}

async function Panel({ children }: { children: React.ReactNode }) {
  const usuario = await obtenerUsuarioActual();
  const empresa = usuario.empresa?.nombre ?? "EE Solutions · Plataforma";

  return (
    <div className="flex h-screen">
      <MenuLateral elementos={menuDeUsuario(usuario)} empresa={empresa} />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-end gap-4 border-b border-slate-200 bg-white px-6 py-3">
          <div className="text-right leading-tight">
            <p className="text-sm font-medium">{usuario.nombre}</p>
            <p className="text-xs text-slate-500">{NOMBRE_ROL[usuario.rol]}</p>
          </div>
          <form action={cerrarSesion}>
            <button
              type="submit"
              title="Cerrar sesión"
              className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
            >
              <LogOut className="h-4 w-4" aria-hidden />
              <span className="sr-only">Cerrar sesión</span>
            </button>
          </form>
        </header>
        <main className="flex-1 overflow-y-auto p-6 pb-16">{children}</main>
      </div>
    </div>
  );
}

function CargandoPanel() {
  return (
    <div className="flex h-screen">
      <div className="w-64 shrink-0 bg-slate-900" />
      <div className="flex-1 animate-pulse bg-slate-50" />
    </div>
  );
}
