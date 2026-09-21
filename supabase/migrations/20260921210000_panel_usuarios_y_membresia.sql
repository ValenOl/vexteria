-- ════════════════════════════════════════════════════════════════════════
-- EL PANEL · usuarios, membresía y el estado de cada hilo
-- Decisión O (docs/decisiones.md) · A8 y A9 (AGENTS.md §2)
--
-- El panel lo usan los CLIENTES: el dueño del gimnasio entra y ve lo suyo.
-- Esto crea las dos tablas que hacían falta para eso, y los campos que le
-- faltaban a `conversations` para funcionar como bandeja.
--
-- NO se crea una tabla de usuarios propia: los usuarios son los de
-- `auth.users`, que los maneja Supabase Auth. `profiles` cuelga de ahí.
-- ════════════════════════════════════════════════════════════════════════

-- ── perfiles ────────────────────────────────────────────────────────────
-- Lo que necesitamos saber de un usuario y que `auth.users` no guarda.
-- Se borra solo cuando se borra el usuario (on delete cascade).
create table if not exists public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  nombre      text,
  -- Staff de Vexter: ve TODOS los tenants. Hoy son dos personas.
  -- Va acá y no como un rol de `tenant_members` porque no pertenece a un
  -- tenant: es transversal. Un cliente nunca lo tiene.
  es_staff    boolean not null default false,
  creado_en   timestamptz not null default now()
);

comment on column public.profiles.es_staff is
  'Staff de Vexter: ve todos los tenants. Nunca se le pone a un cliente.';

-- ── el rol dentro de un negocio ─────────────────────────────────────────
create type public.rol_tenant as enum (
  'owner',   -- el dueño: ve todo lo suyo e invita gente
  'agent',   -- contesta en la bandeja
  'viewer'   -- sólo mira
);

-- ── membresía usuario ↔ tenant ──────────────────────────────────────────
-- Es la tabla que decide QUÉ VE CADA UNO. Todas las políticas de RLS
-- (siguiente migración) preguntan acá.
create table if not exists public.tenant_members (
  user_id     uuid not null references auth.users (id) on delete cascade,
  tenant_id   uuid not null references public.tenants (id) on delete cascade,
  rol         public.rol_tenant not null default 'viewer',
  creado_en   timestamptz not null default now(),
  primary key (user_id, tenant_id)
);

-- El índice por tenant sirve para "quién tiene acceso a este negocio".
-- El del usuario ya lo cubre la primary key.
create index if not exists tenant_members_tenant_idx
  on public.tenant_members (tenant_id);

-- ── la bandeja: lo que le faltaba a `conversations` ─────────────────────
-- `channel` ya existía con el enum ('web','whatsapp'), así que no se toca.
create type public.estado_hilo as enum (
  'abierta',   -- el bot la está atendiendo
  'humano',    -- derivada: espera que conteste una persona
  'cerrada'
);

alter table public.conversations
  add column if not exists estado public.estado_hilo not null default 'abierta',
  -- a quién se lo asignaron. Nullable: la mayoría las atiende el bot solo.
  add column if not exists asignado_a uuid references auth.users (id) on delete set null;

-- El orden natural de la bandeja: por tenant, y el último mensaje arriba.
create index if not exists conversations_bandeja_idx
  on public.conversations (tenant_id, estado, last_message_at desc);

-- Las que esperan a una persona son las urgentes: índice propio y parcial,
-- porque son pocas filas y se consultan todo el tiempo.
create index if not exists conversations_esperando_humano_idx
  on public.conversations (tenant_id, last_message_at desc)
  where estado = 'humano';

-- ── el perfil se crea solo al registrarse ───────────────────────────────
-- Sin esto habría que acordarse de insertar en `profiles` en cada alta, y
-- el día que alguien se registre por otro camino queda sin perfil.
create or replace function public.crear_perfil()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, nombre)
  values (new.id, new.raw_user_meta_data ->> 'nombre')
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists crear_perfil_al_registrarse on auth.users;
create trigger crear_perfil_al_registrarse
  after insert on auth.users
  for each row execute function public.crear_perfil();
