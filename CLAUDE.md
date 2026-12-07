# CLAUDE.md · Control Vehicular

Instrucciones para Claude Code en este repositorio. Responde siempre en **español**, claro y directo.

## El producto

- Software **comercial multiempresa (SaaS)** de control vehicular que EE Solutions venderá a empresas.
- Sirve a dos tipos de clientes: empresas con **flotilla propia** y **arrendadoras**. Rentas y Clientes
  son un **módulo activable** por empresa (`empresas.modulos_activos` contiene `'rentas'`).
- Usuarios por **rol** (8 roles base). La matriz vive en `web/src/lib/permisos.ts`.
- Crédito **"Creado por EE Solutions"** fijo abajo a la izquierda en todas las pantallas
  (`web/src/components/CreditoEESolutions.tsx`). Nunca se quita ni se oculta.
- Se basa en el **funcionamiento** de la app anterior (FleetFlow RMS en Base44: Dashboard, Registro y Tabla de
  Rentas, Costos, KPIs, Operaciones). Nunca copies ni uses sus datos; solo su lógica, mejorada.
- Plan maestro (módulos, roles, fases): https://claude.ai/artifact/MEM7BLf7Zfyin4NqhhdvW6
- Mercado supuesto: México (MXN, IVA 16 %, CFDI). Formatos `es-MX`.

## Fase actual: Fase 1 (MVP)

Hecho: esquema de base de datos, login, menú por rol, tablero básico, páginas vacías por módulo.

Siguiente, en este orden (cada punto = una rama y un PR):

1. **Vehículos**: lista con búsqueda y filtros (tipo, estado, sucursal), alta, edición, detalle, baja lógica.
2. **Rentas**: registro (unidad, cliente, destino, fechas, tarifa, IVA, pago dividido), tabla con filtros,
   devolución con km de regreso. Respeta el bloqueo de doble renta (`sin_doble_renta`).
3. Clientes · Choferes · Documentos y seguros (alertas de vencimiento) · Combustible · Mantenimiento ·
   Gastos y costos · Reportes/KPIs (todos los de la app anterior + costo por km y rentabilidad por unidad) ·
   Usuarios · Configuración (catálogos) · Bitácora.
4. Importar y exportar Excel; exportar PDF.

## Cómo trabajar con el usuario (obligatorio)

1. **Dar opciones antes de actuar.** Ante cualquier decisión que cambie el resultado (diseño de pantalla,
   campos, librería, orden de trabajo, nombre), presenta **2 o 3 opciones** con pros y contras cortos,
   marca **una recomendada** y explica por qué. Usa la herramienta de preguntas con opciones cuando esté
   disponible. Espera la elección; si la duda es menor y reversible, sigue con la recomendada y dilo.
2. **Revisar al terminar cada petición**, antes de decir que está listo:
   - `npm run typecheck`, `npm run lint` y `npm run build` (en `web/`) sin errores.
   - Revisión propia del cambio: errores de lógica, permisos (¿respeta rol y empresa?), casos límite,
     textos en español, crédito de EE Solutions visible.
   - Resume en 3 a 5 líneas qué cambió, cómo se probó y qué queda pendiente.
3. **Proponer mejoras** si ves una forma más eficiente, pero como opción, no como cambio no pedido.
4. Explica los términos técnicos de forma simple: el usuario no es programador de tiempo completo.

## Sincronización con el proyecto en Claude

GitHub es el punto de sincronía. El proyecto "Control Vehicular" en Claude lee este mismo repositorio.

- Nunca trabajes directo en `main`. Crea una rama por tarea: `modulo/vehiculos`, `modulo/rentas`, `fix/...`.
- Haz commits pequeños con mensajes en español.
- Al terminar: `git push` y abre un PR hacia `main` (pregunta antes de hacer push).
- Antes de empezar algo nuevo: `git checkout main && git pull`.

## Arquitectura y convenciones

- `web/`: **Next.js 16** (App Router, `cacheComponents` activado) + React 19 + TypeScript + Tailwind 4.
  Esta versión cambia APIs: consulta `web/node_modules/next/dist/docs/` antes de usar algo que no conozcas.
  - El middleware ahora es `src/proxy.ts`.
  - Lo que lee cookies o sesión debe estar dentro de un `<Suspense>` (ya lo hace `(panel)/layout.tsx`).
- `supabase/migrations/`: SQL. **Nunca edites una migración ya aplicada**; crea una nueva con fecha.
  La migración de permisos se genera con `npm run permisos:generar` (no la edites a mano).
- Seguridad: toda tabla de negocio lleva `empresa_id` + RLS. Los permisos se validan en la base de datos;
  la interfaz solo oculta botones (`puede()` en `permisos.ts`).
- Cada página de módulo empieza con `await exigirModulo("<modulo>")`.
- Escrituras con **Server Actions** (`"use server"`) usando `crearClienteServidor()`; valida los datos en
  el servidor antes de guardar.
- Nombres de código, rutas y tablas en español, sin acentos (`vehiculos`, `fecha_inicio`).
- Montos en `numeric(12,2)` y en pantalla con `Intl.NumberFormat("es-MX", { currency: "MXN" })`.
- Estilo visual: barra lateral `slate-900`, color de acción `red-600`, tarjetas blancas con `ring-slate-200`.
- No agregues dependencias sin dar opciones primero.

## Comandos (en `web/`)

| Comando | Para qué |
| --- | --- |
| `npm run dev` | Correr en desarrollo (http://localhost:3000) |
| `npm run typecheck` · `npm run lint` · `npm run build` | Revisiones antes de entregar |
| `npm run permisos:generar` | Regenerar la migración de permisos |

Requiere `web/.env.local` (copiar de `web/.env.example`). Si falta, la app manda al login con un aviso.
