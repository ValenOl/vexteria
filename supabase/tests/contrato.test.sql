-- ════════════════════════════════════════════════════════════════════════
-- EL CONTRATO DEL ESQUEMA
--
-- Reglas que tienen que valer SIEMPRE, también para las tablas y funciones
-- que todavía no existen. No usa datos: mira el catálogo.
--
-- El 2026-09-28 aparecieron tres agujeros del mismo tipo: RLS decide QUÉ
-- FILAS ve cada uno, pero no QUÉ COLUMNAS. Supabase le da por defecto a
-- `anon` y `authenticated` todos los permisos sobre cada tabla nueva, así
-- que una columna sensible queda abierta hasta que alguien la cierra a mano.
-- Estos tests son esa lista, escrita para que no dependa de acordarse.
--
-- Si un test de acá falla después de una migración, la migración abrió algo.
-- ════════════════════════════════════════════════════════════════════════

begin;
create extension if not exists pgtap with schema extensions;
select plan(41);

-- ── RLS en todas las tablas ─────────────────────────────────────────────
-- Una tabla de `public` sin RLS es una tabla que la API sirve entera.
select is(
  (select array_agg(c.relname::text order by c.relname)
     from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity),
  null,
  'todas las tablas de public tienen RLS prendido'
);

-- ── funciones con permisos de dueño ─────────────────────────────────────
-- Una función SECURITY DEFINER corre con los permisos de quien la creó. Sin
-- un search_path fijo, alguien puede crear un objeto con el mismo nombre en
-- otro esquema y hacer que la función use el suyo.
select is(
  (select array_agg(p.proname::text order by p.proname)
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosecdef
      and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c
                       where c like 'search_path=%')),
  null,
  'toda función SECURITY DEFINER fija su search_path'
);

-- ── lo que nadie de afuera puede ejecutar ───────────────────────────────
select ok(not has_function_privilege('anon', 'public.borrar_datos_vencidos(int)', 'execute'),
  'anon no puede disparar el borrado');
select ok(not has_function_privilege('authenticated', 'public.borrar_datos_vencidos(int)', 'execute'),
  'un usuario del panel no puede disparar el borrado');
select ok(not has_function_privilege('anon', 'public.costos_del_negocio(uuid, int)', 'execute'),
  'anon no puede pedir costos');

-- ── tenants: el cliente ve el nombre, nada más ──────────────────────────
-- Lo demás es configuración de Vexter: el prompt, los orígenes permitidos,
-- los topes de gasto, el modelo. El agujero del 28/09 era que el dueño se
-- podía subir el tope de gasto.
select ok(has_column_privilege('authenticated', 'public.tenants', 'name', 'select'),
  'tenants.name se lee');
select ok(not has_column_privilege('authenticated', 'public.tenants', 'system_prompt', 'select'),
  'tenants.system_prompt NO se lee');
select ok(not has_column_privilege('authenticated', 'public.tenants', 'allowed_origins', 'select'),
  'tenants.allowed_origins NO se lee');
select ok(not has_column_privilege('authenticated', 'public.tenants', 'daily_cost_cap_usd', 'select'),
  'tenants.daily_cost_cap_usd NO se lee');
select ok(not has_column_privilege('authenticated', 'public.tenants', 'alert_email', 'select'),
  'tenants.alert_email NO se lee');
select ok(not has_column_privilege('authenticated', 'public.tenants', 'daily_cost_cap_usd', 'update'),
  'tenants.daily_cost_cap_usd NO se cambia');
select ok(not has_column_privilege('authenticated', 'public.tenants', 'daily_conversation_cap', 'update'),
  'tenants.daily_conversation_cap NO se cambia');
select ok(not has_column_privilege('authenticated', 'public.tenants', 'plan', 'update'),
  'tenants.plan NO se cambia');
select ok(not has_column_privilege('authenticated', 'public.tenants', 'model', 'update'),
  'tenants.model NO se cambia');
select ok(not has_table_privilege('authenticated', 'public.tenants', 'insert'),
  'un usuario del panel no crea negocios');
select ok(not has_table_privilege('authenticated', 'public.tenants', 'delete'),
  'un usuario del panel no borra negocios');

-- ── costos: sólo por costos_del_negocio, que es sólo para staff ─────────
select ok(not has_table_privilege('authenticated', 'public.usage_daily', 'select'),
  'usage_daily no se lee directo');
select ok(not has_column_privilege('authenticated', 'public.messages', 'cost_usd', 'select'),
  'messages.cost_usd NO se lee');
select ok(not has_column_privilege('authenticated', 'public.messages', 'tokens_in', 'select'),
  'messages.tokens_in NO se lee');
select ok(not has_column_privilege('authenticated', 'public.messages', 'cost_usd', 'insert'),
  'messages.cost_usd NO se escribe');
select ok(has_column_privilege('authenticated', 'public.messages', 'content', 'select'),
  'messages.content se lee (es la bandeja)');

-- ── mensajes: se escriben, no se editan ni se borran ────────────────────
select ok(not has_table_privilege('authenticated', 'public.messages', 'update'),
  'un mensaje no se edita desde el panel');
select ok(not has_table_privilege('authenticated', 'public.messages', 'delete'),
  'un mensaje no se borra desde el panel');

-- ── leads y pedidos: desde el panel sólo se tilda "contactado" ──────────
select ok(has_column_privilege('authenticated', 'public.leads', 'contactado_en', 'update'),
  'leads.contactado_en se tilda');
select ok(not has_column_privilege('authenticated', 'public.leads', 'contacto', 'update'),
  'leads.contacto NO se cambia');
select ok(not has_column_privilege('authenticated', 'public.leads', 'contactado_por', 'update'),
  'leads.contactado_por NO se escribe a mano (lo sella el trigger)');
select ok(not has_table_privilege('authenticated', 'public.leads', 'delete'),
  'un lead no se borra desde el panel');
select ok(has_column_privilege('authenticated', 'public.pedidos', 'contactado_en', 'update'),
  'pedidos.contactado_en se tilda');
select ok(not has_column_privilege('authenticated', 'public.pedidos', 'servicio', 'update'),
  'pedidos.servicio NO se cambia');
select ok(not has_table_privilege('authenticated', 'public.pedidos', 'delete'),
  'un pedido no se borra desde el panel');

-- ── perfiles: nadie se hace staff solo ──────────────────────────────────
select ok(not has_column_privilege('authenticated', 'public.profiles', 'es_staff', 'update'),
  'profiles.es_staff NO se cambia');
select ok(not has_column_privilege('authenticated', 'public.profiles', 'email', 'update'),
  'profiles.email NO se cambia (lo mantiene el trigger desde auth.users)');
select ok(has_column_privilege('authenticated', 'public.profiles', 'nombre', 'update'),
  'profiles.nombre se cambia');

-- ── membresía: el rol se cambia, el resto no ────────────────────────────
select ok(not has_column_privilege('authenticated', 'public.tenant_members', 'tenant_id', 'update'),
  'tenant_members.tenant_id NO se cambia (no se muda a alguien de negocio)');
select ok(not has_column_privilege('authenticated', 'public.tenant_members', 'user_id', 'update'),
  'tenant_members.user_id NO se cambia');

-- ── invitaciones: se crean y se cancelan, no se editan ──────────────────
select ok(not has_table_privilege('authenticated', 'public.invitaciones', 'update'),
  'una invitación no se edita (ni se le estira el vencimiento)');
select ok(not has_column_privilege('authenticated', 'public.invitaciones', 'vence_en', 'insert'),
  'invitaciones.vence_en NO se elige al crearla');

-- ── ingresos: se ven, pero sin la IP ────────────────────────────────────
select ok(not has_column_privilege('authenticated', 'public.ingresos', 'ip', 'select'),
  'ingresos.ip NO se lee');
select ok(not has_table_privilege('authenticated', 'public.ingresos', 'insert'),
  'los ingresos no se inventan (los escribe el trigger de auth.sessions)');

-- ── borrados: es para soporte, desde SQL ────────────────────────────────
select ok(not has_table_privilege('authenticated', 'public.borrados', 'select'),
  'el registro de borrados no se lee desde el panel');
select ok(not has_table_privilege('anon', 'public.borrados', 'select'),
  'ni desde afuera');

select * from finish();
rollback;
