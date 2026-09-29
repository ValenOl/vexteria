-- ════════════════════════════════════════════════════════════════════════
-- LA HUELLA DEL ESQUEMA
--
-- Una línea de texto por cada cosa que define la base: extensiones, enums,
-- columnas, restricciones, índices, RLS, políticas, permisos (por tabla y
-- por columna), funciones, triggers y trabajos de pg_cron.
--
-- Sirve para comparar dos bases sin pg_dump (que necesita Docker): la de
-- producción y la que arma el CI desde `supabase/migrations`. Si las dos
-- huellas son iguales, las migraciones describen la base real.
--
--   pnpm exec supabase db query --linked -f supabase/scripts/huella.sql
--
-- Sólo lee el catálogo. No toca datos.
-- ════════════════════════════════════════════════════════════════════════

with lineas(l) as (
  -- extensiones (sin versión: el CI y producción pueden diferir en eso)
  select 'ext ' || e.extname || ' @' || n.nspname
  from pg_extension e join pg_namespace n on n.oid = e.extnamespace
  where e.extname in ('vector', 'pg_cron', 'pgcrypto', 'uuid-ossp')

  union all
  -- enums, con sus valores en orden
  select 'enum ' || t.typname || ' = ' ||
         string_agg(e.enumlabel, ',' order by e.enumsortorder)
  from pg_type t
  join pg_enum e on e.enumtypid = t.oid
  join pg_namespace n on n.oid = t.typnamespace
  where n.nspname = 'public'
  group by t.typname

  union all
  -- columnas
  select 'col ' || c.relname || '.' || a.attname || ' ' ||
         format_type(a.atttypid, a.atttypmod) ||
         case when a.attnotnull then ' not null' else '' end ||
         coalesce(' default ' || pg_get_expr(d.adbin, d.adrelid), '') ||
         case when a.attidentity <> '' then ' identity' else '' end
  from pg_attribute a
  join pg_class c on c.oid = a.attrelid
  join pg_namespace n on n.oid = c.relnamespace
  left join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
  where n.nspname = 'public' and c.relkind = 'r'
    and a.attnum > 0 and not a.attisdropped

  union all
  -- restricciones (pk, fk, unique, check)
  select 'con ' || c.relname || ' ' || k.conname || ' ' || pg_get_constraintdef(k.oid)
  from pg_constraint k
  join pg_class c on c.oid = k.conrelid
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public'

  union all
  -- índices
  select 'idx ' || pg_get_indexdef(i.indexrelid)
  from pg_index i
  join pg_class c on c.oid = i.indrelid
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public'

  union all
  -- RLS prendido o no
  select 'rls ' || c.relname || ' ' || c.relrowsecurity || ' force=' || c.relforcerowsecurity
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r'

  union all
  -- políticas
  select 'pol ' || tablename || ' ' || policyname || ' ' || cmd || ' ' ||
         array_to_string(roles, ',') || ' using(' || coalesce(qual, '') ||
         ') check(' || coalesce(with_check, '') || ')'
  from pg_policies
  where schemaname = 'public'

  union all
  -- permisos por tabla, para los roles que ven la API
  select 'grant ' || table_name || ' ' || grantee || ' ' || privilege_type
  from information_schema.role_table_grants
  where table_schema = 'public'
    and grantee in ('anon', 'authenticated', 'service_role')

  union all
  -- permisos por columna (los que abren columnas sueltas)
  select 'colgrant ' || table_name || '.' || column_name || ' ' || grantee || ' ' || privilege_type
  from information_schema.column_privileges
  where table_schema = 'public'
    and grantee in ('anon', 'authenticated')

  union all
  -- funciones: firma, seguridad y un hash del cuerpo
  select 'fn ' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ') ' ||
         case when p.prosecdef then 'definer' else 'invoker' end ||
         ' ' || md5(pg_get_functiondef(p.oid))
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prokind = 'f'
    and not exists (select 1 from pg_depend dep
                    where dep.objid = p.oid and dep.deptype = 'e')

  union all
  -- quién puede ejecutar cada función
  select 'exec ' || p.proname || ' ' || r.rolname
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  cross join pg_roles r
  where n.nspname = 'public' and p.prokind = 'f'
    and r.rolname in ('anon', 'authenticated', 'public')
    and not exists (select 1 from pg_depend dep
                    where dep.objid = p.oid and dep.deptype = 'e')
    and has_function_privilege(r.oid, p.oid, 'execute')

  union all
  -- triggers en public, y en auth.users y auth.sessions (perfiles, invitaciones, ingresos)
  select 'trg ' || n.nspname || '.' || c.relname || ' ' || pg_get_triggerdef(t.oid)
  from pg_trigger t
  join pg_class c on c.oid = t.tgrelid
  join pg_namespace n on n.oid = c.relnamespace
  where not t.tgisinternal
    and (n.nspname = 'public' or (n.nspname = 'auth' and c.relname in ('users', 'sessions')))

  union all
  -- event triggers (el RLS automático de Supabase)
  select 'evt ' || evtname || ' ' || evtevent || ' ' || evtfoid::regproc::text
  from pg_event_trigger
  where evtname = 'ensure_rls'
)
select regexp_replace(l, '\s+', ' ', 'g') as l from lineas
union all
-- pg_cron guarda sus trabajos en una tabla, no en el catálogo
select regexp_replace('cron ' || jobname || ' ' || schedule || ' ' || command, '\s+', ' ', 'g') from cron.job
order by 1;
