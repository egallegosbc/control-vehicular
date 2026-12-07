import type { Metadata } from "next";
import { Truck } from "lucide-react";
import { FormularioLogin } from "./FormularioLogin";

export const metadata: Metadata = { title: "Iniciar sesión" };

export default function PaginaLogin() {
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-sm rounded-2xl bg-white p-8 shadow-sm ring-1 ring-slate-200">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-red-600 text-white">
            <Truck className="h-5 w-5" aria-hidden />
          </div>
          <div>
            <h1 className="text-lg font-bold">Control Vehicular</h1>
            <p className="text-sm text-slate-500">Inicia sesión para continuar</p>
          </div>
        </div>
        <FormularioLogin />
      </div>
    </main>
  );
}
