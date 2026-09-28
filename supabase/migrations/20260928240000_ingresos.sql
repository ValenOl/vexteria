-- ════════════════════════════════════════════════════════════════════════
-- EL HISTORIAL DE INGRESOS · pendiente del paso 7 del panel
--
-- Supabase Auth NO deja un historial en la base: `auth.audit_log_entries`
-- está vacía (las versiones nuevas mandan esos eventos a sus logs, fuera de la
-- base) y `auth.users` sólo guarda el ÚLTIMO ingreso. Así que se arma acá.
--
-- CÓMO SE REGISTRA. Cada SESIÓN NUEVA en `auth.sessions` es un ingreso: entrar
-- con contraseña, con el link de una invitación o con el de recuperar la
-- contraseña crean una. Refrescar el token NO crea sesión nueva, así que no
-- ensucia el historial. Lo registra la base, no el panel: ningún camino de
-- entrada se lo puede saltear.
--
-- QUIÉN LO VE (decisión de Valentín, 2026-09-28): cada uno el suyo, el dueño
-- el de la gente de sus negocios, y el staff de Vexter todos.
--
-- La IP se guarda pero NO se le da al panel: alcanza con el dispositivo para
-- saber si fue "la compu de la recepción" o "un celular". La IP de un empleado
-- no es algo que tenga que ver su jefe. Queda para soporte, desde SQL.
-- ════════════════════════════════════════════════════════════════════════

create table if not exists public.ingresos (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references auth.users (id) on delete cascade,
  creado_en   timestamptz not null default now(),
  user_agent  text,
  ip          inet
);

create index if not exists ingresos_usuario_idx on public.ingresos (user_id, creado_en desc);

comment on table public.ingresos is
  'Un registro por cada sesión nueva (cada vez que alguien entra al panel). Lo escribe el trigger registrar_ingreso sobre auth.sessions.';

-- ── el registro ─────────────────────────────────────────────────────────
-- ⚠️ NUNCA puede impedir que alguien entre. Si el insert fallara por lo que
-- sea, un trigger que tira error aborta la sesión y nadie podría loguearse.
-- Por eso el error se atrapa y queda como advertencia en el log de Postgres.
create or replace function public.registrar_ingreso()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  begin
    insert into public.ingresos (user_id, creado_en, user_agent, ip)
    values (new.user_id, coalesce(new.created_at, now()), new.user_agent, new.ip);
  exception when others then
    raise warning 'registrar_ingreso falló para %: %', new.user_id, sqlerrm;
  end;
  return new;
end;
$$;

drop trigger if exists registrar_ingreso on auth.sessions;
create trigger registrar_ingreso
  after insert on auth.sessions
  for each row execute function public.registrar_ingreso();

-- ── quién ve el historial de quién ──────────────────────────────────────
-- `security definer` para leer `tenant_members` y `profiles` sin que sus
-- políticas entren en juego (mismo motivo que `tenants_visibles()`).
create or replace function public.puedo_ver_ingresos_de(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    p_user = (select auth.uid())
    or exists (
      select 1 from public.profiles p
       where p.id = (select auth.uid()) and p.es_staff
    )
    or exists (
      select 1
        from public.tenant_members yo
        join public.tenant_members el on el.tenant_id = yo.tenant_id
       where yo.user_id = (select auth.uid())
         and yo.rol = 'owner'
         and el.user_id = p_user
    );
$$;

alter table public.ingresos enable row level security;

create policy "veo los ingresos que me corresponden"
  on public.ingresos for select
  using (public.puedo_ver_ingresos_de(user_id));

-- Sólo lectura, y sin la IP. Nadie escribe desde el panel: lo hace el trigger.
revoke all on public.ingresos from anon, authenticated;
grant select (id, user_id, creado_en, user_agent) on public.ingresos to authenticated;
