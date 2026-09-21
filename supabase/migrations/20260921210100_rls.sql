-- ════════════════════════════════════════════════════════════════════════
-- ROW LEVEL SECURITY · el aislamiento por tenant, en la base
-- Decisión O · A9 (AGENTS.md §2)
--
-- ⚠️ LO QUE HAY QUE ENTENDER ANTES DE LEER ESTO
--
-- RLS protege SÓLO a quien se conecta como el usuario autenticado:
--
--   · el PANEL se conecta con el JWT del usuario  → RLS lo protege
--   · el CORE se conecta con clave de servicio    → RLS NO APLICA, la saltea
--
-- O sea que el aislamiento del core sigue siendo responsabilidad de SU
-- código, con `tenant_id` en cada query, exactamente igual que hoy. Nada
-- cambia ahí.
--
-- Esto es a propósito y no es un agujero: el core atiende al widget de un
-- visitante anónimo, que no tiene usuario ni sesión. No hay `auth.uid()` que
-- consultar.
--
-- **Una RLS a medias da seguridad falsa**, porque uno deja de revisar las
-- queries creyendo que la base lo cubre. Por eso queda escrito acá arriba y
-- en A9.
-- ════════════════════════════════════════════════════════════════════════

-- ── la función que decide todo ──────────────────────────────────────────
-- Devuelve los tenants que puede ver el usuario de la sesión. Si es staff de
-- Vexter, TODOS; si es cliente, sólo los suyos.
--
-- `security definer` porque tiene que leer `tenant_members` y `profiles` sin
-- que sus propias políticas la bloqueen (si no, recursión infinita).
-- `stable` para que Postgres la evalúe una vez por consulta y no por fila.
create or replace function public.tenants_visibles()
returns setof uuid
language sql
stable
security definer
set search_path = public
as $$
  select t.id
    from public.tenants t
   where exists (
           select 1 from public.profiles p
            where p.id = (select auth.uid()) and p.es_staff
         )
  union
  select tm.tenant_id
    from public.tenant_members tm
   where tm.user_id = (select auth.uid());
$$;

comment on function public.tenants_visibles is
  'Los tenants que ve el usuario de la sesión. Staff de Vexter ve todos. Es la función que usan TODAS las políticas: si hay que cambiar quién ve qué, se cambia acá y en un solo lugar.';

-- El rol dentro de un tenant, para las políticas de escritura.
create or replace function public.rol_en(p_tenant uuid)
returns public.rol_tenant
language sql
stable
security definer
set search_path = public
as $$
  select case
           when exists (
             select 1 from public.profiles p
              where p.id = (select auth.uid()) and p.es_staff
           ) then 'owner'::public.rol_tenant
           else (
             select tm.rol from public.tenant_members tm
              where tm.user_id = (select auth.uid()) and tm.tenant_id = p_tenant
           )
         end;
$$;

-- ════════════════════════════════════════════════════════════════════════
-- Se prende RLS en TODAS las tablas del negocio.
--
-- Prenderla sin políticas deja la tabla cerrada para los clientes (deniega
-- todo), que es el default correcto: primero se cierra, después se abre lo
-- justo. El core no se ve afectado porque usa clave de servicio.
-- ════════════════════════════════════════════════════════════════════════

alter table public.tenants        enable row level security;
alter table public.conversations  enable row level security;
alter table public.messages       enable row level security;
alter table public.leads          enable row level security;
alter table public.pedidos        enable row level security;
alter table public.usage_daily    enable row level security;
alter table public.knowledge_docs enable row level security;
alter table public.profiles       enable row level security;
alter table public.tenant_members enable row level security;

-- ── profiles: cada uno ve y edita el suyo ───────────────────────────────
create policy "veo mi perfil"
  on public.profiles for select
  using (id = (select auth.uid()));

create policy "edito mi perfil"
  on public.profiles for update
  using (id = (select auth.uid()))
  -- Nadie se hace staff a sí mismo: el valor tiene que quedar como estaba.
  with check (
    id = (select auth.uid())
    and es_staff = (select p.es_staff from public.profiles p where p.id = (select auth.uid()))
  );

-- ── tenant_members: veo con quién comparto negocio; invita el owner ─────
create policy "veo los miembros de mis negocios"
  on public.tenant_members for select
  using (tenant_id in (select public.tenants_visibles()));

create policy "el owner invita"
  on public.tenant_members for insert
  with check (public.rol_en(tenant_id) = 'owner');

create policy "el owner cambia roles"
  on public.tenant_members for update
  using (public.rol_en(tenant_id) = 'owner')
  with check (public.rol_en(tenant_id) = 'owner');

create policy "el owner saca gente"
  on public.tenant_members for delete
  using (public.rol_en(tenant_id) = 'owner');

-- ── tenants: veo los míos, y sólo el owner los edita ────────────────────
create policy "veo mis negocios"
  on public.tenants for select
  using (id in (select public.tenants_visibles()));

create policy "el owner edita su negocio"
  on public.tenants for update
  using (public.rol_en(id) = 'owner')
  with check (public.rol_en(id) = 'owner');

-- ── conversations: la bandeja ───────────────────────────────────────────
create policy "veo los hilos de mis negocios"
  on public.conversations for select
  using (tenant_id in (select public.tenants_visibles()));

-- Cerrar un hilo, asignarlo o pasarlo a humano: el que contesta y el dueño.
-- El `viewer` no toca nada, para eso es viewer.
create policy "owner y agent mueven los hilos"
  on public.conversations for update
  using (public.rol_en(tenant_id) in ('owner', 'agent'))
  with check (public.rol_en(tenant_id) in ('owner', 'agent'));

-- ── messages: cuelgan de la conversación, no tienen tenant_id ───────────
-- Por eso la política pasa por `conversations`, que ya está filtrada.
create policy "veo los mensajes de mis hilos"
  on public.messages for select
  using (
    conversation_id in (
      select c.id from public.conversations c
       where c.tenant_id in (select public.tenants_visibles())
    )
  );

-- Responder desde la bandeja: el que contesta y el dueño.
create policy "owner y agent escriben"
  on public.messages for insert
  with check (
    conversation_id in (
      select c.id from public.conversations c
       where public.rol_en(c.tenant_id) in ('owner', 'agent')
    )
  );

-- ── leads y pedidos: son datos de personas reales ───────────────────────
create policy "veo los leads de mis negocios"
  on public.leads for select
  using (tenant_id in (select public.tenants_visibles()));

create policy "owner y agent trabajan los leads"
  on public.leads for update
  using (public.rol_en(tenant_id) in ('owner', 'agent'))
  with check (public.rol_en(tenant_id) in ('owner', 'agent'));

create policy "veo los pedidos de mis negocios"
  on public.pedidos for select
  using (tenant_id in (select public.tenants_visibles()));

create policy "owner y agent trabajan los pedidos"
  on public.pedidos for update
  using (public.rol_en(tenant_id) in ('owner', 'agent'))
  with check (public.rol_en(tenant_id) in ('owner', 'agent'));

-- ── métricas y base de conocimiento: sólo lectura desde el panel ────────
-- `usage_daily` la escribe el core con clave de servicio después de cada
-- respuesta (§5, el circuit breaker). Desde el panel nadie la toca.
create policy "veo las métricas de mis negocios"
  on public.usage_daily for select
  using (tenant_id in (select public.tenants_visibles()));

create policy "veo la base de conocimiento de mis negocios"
  on public.knowledge_docs for select
  using (tenant_id in (select public.tenants_visibles()));

create policy "el owner edita su base de conocimiento"
  on public.knowledge_docs for all
  using (public.rol_en(tenant_id) = 'owner')
  with check (public.rol_en(tenant_id) = 'owner');

-- ════════════════════════════════════════════════════════════════════════
-- CÓMO SE PRUEBA QUE ESTO FUNCIONA
--
-- No alcanza con que las políticas existan: hay que ver que DENIEGUEN. La
-- prueba mínima, antes de la primera pantalla del panel:
--
--   1. crear dos usuarios de prueba, cada uno miembro de un tenant distinto;
--   2. con la sesión del primero, pedir `select * from conversations`;
--   3. **tienen que venir SÓLO las suyas.** Si vienen las dos, la política
--      no está aplicando y el panel no se construye hasta arreglarlo.
--
-- Y la contraprueba, que es la que más se olvida: con clave de servicio
-- tienen que venir TODAS. Si con clave de servicio también filtra, algo se
-- configuró de más y el core va a empezar a fallar en producción.
-- ════════════════════════════════════════════════════════════════════════
