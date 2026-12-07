-- =============================================================================
-- Acceso de la app (Data API) a las tablas · Creado por EE Solutions
--
-- Supabase ya no da acceso automático a tablas nuevas en todos los proyectos.
-- Este permiso solo deja que la app "toque" las tablas; qué filas ve y qué
-- puede hacer cada usuario lo siguen decidiendo las políticas RLS y permisos_rol.
-- Los usuarios sin sesión (anon) no reciben acceso.
-- =============================================================================

grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on all functions in schema public to authenticated;

alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public grant usage, select on sequences to authenticated;
alter default privileges in schema public grant execute on functions to authenticated;

-- La bitácora solo se escribe desde el trigger; nadie la modifica desde la app.
revoke insert, update, delete on bitacora from authenticated;
