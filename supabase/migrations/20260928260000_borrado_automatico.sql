-- ════════════════════════════════════════════════════════════════════════
-- BORRADO AUTOMÁTICO A LOS 12 MESES · lo que promete la política de privacidad
--
-- `docs/legal/politica-de-privacidad.md` (punto 8) dice que las charlas y los
-- datos de contacto se guardan 12 meses desde la última actividad, y el
-- historial de ingresos 12 meses. Esto lo hace cumplir, todos los días, desde
-- la base misma: no depende de ningún servidor ni de que alguien se acuerde.
--
-- LA UNIDAD ES LA SESIÓN. Una charla, el lead y el pedido que dejó la misma
-- persona (mismo `tenant_id` + `session_id`) se borran JUNTOS, y la "última
-- actividad" es la más reciente de las tres: el último mensaje, la última vez
-- que se actualizó el lead o el pedido, y el tilde de "contactado". Si el
-- negocio contactó a alguien hace 2 meses, ese contacto NO se borra aunque la
-- charla tenga 13: el negocio lo está trabajando. Leads y pedidos no tienen
-- clave foránea a `conversations` (se cruzan por sesión), por eso se buscan a
-- mano. Los mensajes caen solos: `messages` borra en cascada.
--
-- NO SE BORRA `usage_daily`: son números agregados por día (charlas, tokens,
-- costo), sin datos de ninguna persona.
--
-- Cada corrida deja una fila en `borrados` con cuánto borró, sin datos de
-- nadie: es la prueba de que el borrado corre y de qué hizo.
-- ════════════════════════════════════════════════════════════════════════

create table if not exists public.borrados (
  id           bigint generated always as identity primary key,
  corrio_en    timestamptz not null default now(),
  corte        timestamptz not null,
  charlas      int not null,
  mensajes     int not null,
  leads        int not null,
  pedidos      int not null,
  ingresos     int not null,
  invitaciones int not null
);

comment on table public.borrados is
  'Registro de cada corrida del borrado automático (borrar_datos_vencidos). Sólo cantidades, ningún dato personal.';

-- Nadie la ve desde el panel: es para soporte, desde SQL.
alter table public.borrados enable row level security;
revoke all on public.borrados from anon, authenticated;

create or replace function public.borrar_datos_vencidos(p_meses int default 12)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_corte        timestamptz := now() - make_interval(months => p_meses);
  v_charlas      int := 0;
  v_mensajes     int := 0;
  v_leads        int := 0;
  v_pedidos      int := 0;
  v_ingresos     int := 0;
  v_invitaciones int := 0;
begin
  if p_meses < 1 then
    raise exception 'p_meses tiene que ser al menos 1' using errcode = '22023';
  end if;

  -- ── las sesiones vencidas ──
  -- Todas las sesiones que tienen charla, lead o pedido, con su última
  -- actividad. Una sesión vence sólo si NINGUNA de sus tres partes se movió
  -- desde el corte. El `drop` previo es por si se llama dos veces en la misma
  -- transacción (la prueba lo hace): sin él, la segunda llamada falla.
  drop table if exists sesiones_vencidas;
  create temporary table sesiones_vencidas on commit drop as
  with actividad as (
    select tenant_id, session_id::text as sesion, last_message_at as cuando from conversations
    union all
    select tenant_id, session_id, greatest(updated_at, coalesce(contactado_en, updated_at)) from leads
    union all
    select tenant_id, session_id, greatest(updated_at, coalesce(contactado_en, updated_at)) from pedidos
  )
  select tenant_id, sesion
    from actividad
   group by tenant_id, sesion
  having max(cuando) < v_corte;

  select count(*) into v_mensajes
    from messages m
    join conversations c on c.id = m.conversation_id
    join sesiones_vencidas s on s.tenant_id = c.tenant_id and s.sesion = c.session_id::text;

  delete from conversations c
   using sesiones_vencidas s
   where s.tenant_id = c.tenant_id and s.sesion = c.session_id::text;
  get diagnostics v_charlas = row_count;

  delete from leads l
   using sesiones_vencidas s
   where s.tenant_id = l.tenant_id and s.sesion = l.session_id;
  get diagnostics v_leads = row_count;

  delete from pedidos p
   using sesiones_vencidas s
   where s.tenant_id = p.tenant_id and s.sesion = p.session_id;
  get diagnostics v_pedidos = row_count;

  -- ── el historial de ingresos al panel ──
  delete from ingresos where creado_en < v_corte;
  get diagnostics v_ingresos = row_count;

  -- ── invitaciones vencidas hace más de 30 días ──
  -- Guardan un mail, y una invitación vencida ya no sirve para nada.
  delete from invitaciones where vence_en < now() - interval '30 days';
  get diagnostics v_invitaciones = row_count;

  insert into borrados (corte, charlas, mensajes, leads, pedidos, ingresos, invitaciones)
  values (v_corte, v_charlas, v_mensajes, v_leads, v_pedidos, v_ingresos, v_invitaciones);

  return json_build_object(
    'corte', v_corte, 'charlas', v_charlas, 'mensajes', v_mensajes, 'leads', v_leads,
    'pedidos', v_pedidos, 'ingresos', v_ingresos, 'invitaciones', v_invitaciones
  );
end;
$$;

-- Borrar datos de todos los clientes no es algo que pueda disparar un usuario.
revoke all on function public.borrar_datos_vencidos(int) from public, anon, authenticated;

comment on function public.borrar_datos_vencidos is
  'Borra charlas, leads y pedidos sin actividad en N meses (12 por defecto, lo que dice la política de privacidad), el historial de ingresos de más de N meses y las invitaciones vencidas hace más de 30 días. La corre pg_cron todos los días.';

-- ── todos los días a las 3 de la mañana de Argentina (06:00 UTC) ──
create extension if not exists pg_cron;

-- `cron.schedule` con el mismo nombre reemplaza el trabajo: reaplicar esta
-- migración no lo duplica.
select cron.schedule(
  'borrar-datos-vencidos',
  '0 6 * * *',
  $$select public.borrar_datos_vencidos(12)$$
);
