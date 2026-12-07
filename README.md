# Control Vehicular

Software multiempresa para el control de flotillas y la renta de unidades.
**Creado por EE Solutions.**

Basado en el funcionamiento de la app anterior (FleetFlow RMS), ampliado a un producto
comercial completo con usuarios por rol, varias empresas y módulos activables.

## Estado: Fase 1 (MVP) en construcción

| Parte | Estado |
| --- | --- |
| Base de datos multiempresa con roles, permisos, rentas y bitácora | Lista (`supabase/migrations`) |
| Inicio de sesión, menú por rol, crédito "Creado por EE Solutions" | Listo |
| Tablero con indicadores básicos | Listo |
| Pantallas de cada módulo (alta, edición, listas, filtros) | Siguiente paso |

## Tecnología

- **Web:** Next.js 16 + React 19 + TypeScript + Tailwind CSS 4 (`web/`)
- **Base de datos, inicio de sesión y archivos:** Supabase (PostgreSQL + Row Level Security) (`supabase/`)
- **App móvil del chofer:** React Native con Expo (Fase 2, irá en `movil/`)

## Estructura

```
.
├── web/                      Aplicación web (Next.js)
│   ├── src/app/login/        Inicio de sesión
│   ├── src/app/(panel)/      Pantallas con sesión: tablero y un folder por módulo
│   ├── src/components/       Menú lateral, crédito EE Solutions, etc.
│   ├── src/lib/permisos.ts   Roles y matriz de permisos (fuente única)
│   ├── src/lib/navegacion.ts Menú lateral
│   ├── src/proxy.ts          Protege las rutas y renueva la sesión
│   └── scripts/              Generador de la migración de permisos
├── supabase/migrations/      Esquema de base de datos (SQL)
└── .vscode/                  Configuración recomendada para VS Code
```

## Cómo correrlo en tu computadora (VS Code)

1. Instala [Node.js 22 o superior](https://nodejs.org) y [VS Code](https://code.visualstudio.com).
2. Clona el repositorio y ábrelo en VS Code. Acepta instalar las **extensiones recomendadas**.
3. Crea un proyecto en [Supabase](https://supabase.com) (el plan gratuito sirve para desarrollo).
4. Aplica la base de datos: en Supabase → **SQL Editor**, ejecuta en orden los archivos de
   `supabase/migrations/`. (Si usas la CLI de Supabase: `supabase link` y `supabase db push`.)
5. Copia `web/.env.example` como `web/.env.local` y llena la URL y la llave publicable de tu proyecto
   (Supabase → Project Settings → API).
6. Instala dependencias y arranca:
   ```bash
   cd web
   npm install
   npm run dev
   ```
   O en VS Code: **Terminal → Run Task → Web: iniciar en desarrollo**.
7. Abre http://localhost:3000.

### Crear la primera empresa y el primer usuario

1. En Supabase → **Authentication → Users**, crea un usuario con correo y contraseña.
2. En el **SQL Editor** ejecuta (cambia los datos):

```sql
-- Empresa (con el módulo de rentas encendido; quita 'rentas' si no renta unidades)
insert into empresas (nombre, modulos_activos) values ('Mi Empresa', '{rentas}') returning id;

-- Perfil del usuario como administrador de esa empresa
insert into perfiles (id, empresa_id, nombre, rol)
values ('<id del usuario>', '<id de la empresa>', 'Nombre Apellido', 'admin_empresa');
```

Al crear la empresa se cargan sus catálogos base (tipos de unidad, formas de pago, tipos de documento,
conceptos de gasto), que después se pueden editar.

## Roles

| Rol | Clave |
| --- | --- |
| Súper administrador (EE Solutions) | `super_admin` |
| Administrador de empresa | `admin_empresa` |
| Gerente de flotilla | `gerente_flotilla` |
| Secretaria / capturista | `capturista` |
| Jefe de taller | `taller` |
| Contador / finanzas | `contador` |
| Chofer | `chofer` |
| Consulta / auditor | `auditor` |

La matriz de permisos vive en `web/src/lib/permisos.ts`. Si la cambias, ejecuta
`npm run permisos:generar` (en `web/`) para regenerar la migración
`supabase/migrations/20261207000100_permisos_y_catalogos.sql`, y aplícala en Supabase.

## Seguridad

- Cada tabla de negocio lleva `empresa_id` y **Row Level Security**: una empresa nunca ve datos de otra,
  aunque alguien manipule la aplicación.
- Los permisos por rol se validan en la base de datos, no solo en la interfaz.
- Rentas y Clientes solo funcionan si la empresa tiene el módulo `rentas` activo.
- Una misma unidad no puede rentarse dos veces en fechas que se cruzan (lo impide la base de datos).
- Todo alta, cambio o baja queda en la tabla `bitacora` con usuario, fecha y valores anteriores.

## Comandos (en `web/`)

| Comando | Qué hace |
| --- | --- |
| `npm run dev` | Inicia en modo desarrollo |
| `npm run build` | Compila para producción |
| `npm run typecheck` | Revisa tipos de TypeScript |
| `npm run lint` | Revisa el estilo del código |
| `npm run permisos:generar` | Regenera la migración de permisos desde `permisos.ts` |

---

© EE Solutions. Todos los derechos reservados.
