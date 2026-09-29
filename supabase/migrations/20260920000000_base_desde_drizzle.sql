-- ════════════════════════════════════════════════════════════════════════
-- LA BASE · las tablas que venían de drizzle
--
-- EL PROBLEMA QUE RESUELVE
-- ------------------------
-- Las tablas del core (tenants, conversations, messages, usage_daily,
-- knowledge_docs, leads, pedidos) nacieron en Neon con las migraciones de
-- drizzle (`packages/db/migrations/0000` a `0004`). Cuando la base se mudó
-- a Supabase, llegaron ya hechas, y `supabase/migrations` arrancó el
-- 2026-09-21 dando por sentado que existían: la primera migración ya hace
-- `references public.tenants`.
--
-- Resultado: el repo NO podía reconstruir la base desde cero. Ni el CI, ni
-- un Supabase local, ni una recuperación si se pierde el proyecto.
--
-- Esta migración es ese piso que faltaba: el SQL de drizzle 0000 a 0004, tal
-- cual, más pgvector (que el runner de drizzle creaba aparte, en
-- `packages/db/src/migrate.ts`). En producción NO se ejecuta: se marcó como
-- aplicada con `supabase migration repair --status applied 20260920000000`,
-- porque esas tablas ya estaban.
--
-- DESDE ACÁ, el dueño del esquema es `supabase/migrations`. Drizzle sigue
-- sirviendo para consultar y para los tipos, pero no genera migraciones.
-- ════════════════════════════════════════════════════════════════════════

-- En producción vive en `public` (ahí la dejó drizzle); se fija el esquema
-- para que una base nueva quede igual.
create extension if not exists vector with schema public;

-- ── 0000 · el core ──────────────────────────────────────────────────────
create type public.channel as enum ('web', 'whatsapp');
create type public.message_role as enum ('user', 'assistant', 'tool');
create type public.plan as enum ('starter', 'pro', 'business');
create type public.tenant_status as enum ('active', 'disabled');

create table public.tenants (
  id                      uuid primary key default gen_random_uuid() not null,
  slug                    text not null,
  name                    text not null,
  plan                    public.plan default 'starter' not null,
  status                  public.tenant_status default 'active' not null,
  allowed_origins         text[] default '{}' not null,
  system_prompt           text not null,
  greeting                text not null,
  suggestions             jsonb default '[]'::jsonb not null,
  accent_color            text default '#4f46e5' not null,
  is_demo                 boolean default false not null,
  daily_conversation_cap  integer default 300 not null,
  daily_cost_cap_usd      numeric(10, 4) default '1.0000' not null,
  created_at              timestamp with time zone default now() not null,
  updated_at              timestamp with time zone default now() not null
);

create table public.conversations (
  id               uuid primary key default gen_random_uuid() not null,
  tenant_id        uuid not null,
  session_id       uuid not null,
  channel          public.channel default 'web' not null,
  started_at       timestamp with time zone default now() not null,
  last_message_at  timestamp with time zone default now() not null
);

create table public.knowledge_docs (
  id          uuid primary key default gen_random_uuid() not null,
  tenant_id   uuid not null,
  title       text not null,
  content     text not null,
  embedding   vector(768),
  created_at  timestamp with time zone default now() not null
);

create table public.messages (
  id               uuid primary key default gen_random_uuid() not null,
  conversation_id  uuid not null,
  role             public.message_role not null,
  content          text not null,
  tokens_in        integer default 0 not null,
  tokens_out       integer default 0 not null,
  cost_usd         numeric(12, 6) default '0' not null,
  created_at       timestamp with time zone default now() not null
);

create table public.usage_daily (
  tenant_id      uuid not null,
  day            date not null,
  conversations  integer default 0 not null,
  messages       integer default 0 not null,
  tokens_in      bigint default 0 not null,
  tokens_out     bigint default 0 not null,
  cost_usd       numeric(12, 6) default '0' not null,
  constraint usage_daily_tenant_id_day_pk primary key (tenant_id, day)
);

alter table public.conversations add constraint conversations_tenant_id_tenants_id_fk
  foreign key (tenant_id) references public.tenants (id) on delete cascade on update no action;
alter table public.knowledge_docs add constraint knowledge_docs_tenant_id_tenants_id_fk
  foreign key (tenant_id) references public.tenants (id) on delete cascade on update no action;
alter table public.messages add constraint messages_conversation_id_conversations_id_fk
  foreign key (conversation_id) references public.conversations (id) on delete cascade on update no action;
alter table public.usage_daily add constraint usage_daily_tenant_id_tenants_id_fk
  foreign key (tenant_id) references public.tenants (id) on delete cascade on update no action;

create unique index conversations_tenant_session_idx on public.conversations using btree (tenant_id, session_id);
create index knowledge_docs_tenant_idx on public.knowledge_docs using btree (tenant_id);
create index knowledge_docs_embedding_idx on public.knowledge_docs using hnsw (embedding vector_cosine_ops);
create index messages_conversation_idx on public.messages using btree (conversation_id, created_at);
create unique index tenants_slug_idx on public.tenants using btree (slug);

-- ── 0001 · cuándo se avisó que se pasó el tope del día ──────────────────
alter table public.usage_daily add column cap_alerted_at timestamp with time zone;

-- ── 0002 · leads del sitio, y las tools por tenant ──────────────────────
create table public.leads (
  id                 uuid primary key default gen_random_uuid() not null,
  tenant_id          uuid not null,
  session_id         text not null,
  rubro              text not null,
  volumen_consultas  text not null,
  tiene_web          boolean not null,
  nombre             text not null,
  contacto           text not null,
  notas              text,
  scoring            text not null,
  created_at         timestamp with time zone default now() not null,
  updated_at         timestamp with time zone default now() not null
);

alter table public.tenants add column enabled_tools text[] default '{}' not null;
alter table public.tenants add column model text;
alter table public.leads add constraint leads_tenant_id_tenants_id_fk
  foreign key (tenant_id) references public.tenants (id) on delete cascade on update no action;
create unique index leads_tenant_session_idx on public.leads using btree (tenant_id, session_id);

-- ── 0003 · de qué página vino la charla ─────────────────────────────────
alter table public.conversations add column origen text;

-- ── 0004 · pedidos de turno, y el mail de alerta ────────────────────────
create table public.pedidos (
  id           uuid primary key default gen_random_uuid() not null,
  tenant_id    uuid not null,
  session_id   text not null,
  nombre       text not null,
  contacto     text not null,
  servicio     text not null,
  preferencia  text not null,
  notas        text,
  created_at   timestamp with time zone default now() not null,
  updated_at   timestamp with time zone default now() not null
);

alter table public.tenants add column alert_email text;
alter table public.pedidos add constraint pedidos_tenant_id_tenants_id_fk
  foreign key (tenant_id) references public.tenants (id) on delete cascade on update no action;
create unique index pedidos_tenant_session_idx on public.pedidos using btree (tenant_id, session_id);

-- ── RLS automático en tablas nuevas ─────────────────────────────────────
-- En producción esto NO vino de una migración: es la opción del panel de
-- Supabase que prende RLS sola en cada tabla nueva de `public`. Se escribe
-- acá para que una base armada desde cero tenga la misma red de seguridad.
-- Es el cuerpo exacto que instaló Supabase (sacado de producción).
create or replace function public.rls_auto_enable()
returns event_trigger
language plpgsql
security definer
set search_path to 'pg_catalog'
as $function$
DECLARE
  cmd record;
BEGIN
  FOR cmd IN
    SELECT *
    FROM pg_event_trigger_ddl_commands()
    WHERE command_tag IN ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
      AND object_type IN ('table','partitioned table')
  LOOP
     IF cmd.schema_name IS NOT NULL AND cmd.schema_name IN ('public') AND cmd.schema_name NOT IN ('pg_catalog','information_schema') AND cmd.schema_name NOT LIKE 'pg_toast%' AND cmd.schema_name NOT LIKE 'pg_temp%' THEN
      BEGIN
        EXECUTE format('alter table if exists %s enable row level security', cmd.object_identity);
        RAISE LOG 'rls_auto_enable: enabled RLS on %', cmd.object_identity;
      EXCEPTION
        WHEN OTHERS THEN
          RAISE LOG 'rls_auto_enable: failed to enable RLS on %', cmd.object_identity;
      END;
     ELSE
        RAISE LOG 'rls_auto_enable: skip % (either system schema or not in enforced list: %.)', cmd.object_identity, cmd.schema_name;
     END IF;
  END LOOP;
END;
$function$;

do $$
begin
  if not exists (select 1 from pg_event_trigger where evtname = 'ensure_rls') then
    create event trigger ensure_rls on ddl_command_end
      execute function public.rls_auto_enable();
  end if;
end;
$$;
