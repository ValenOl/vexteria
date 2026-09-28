-- ════════════════════════════════════════════════════════════════════════
-- CERRAR COSTOS Y CONFIGURACIÓN A LOS CLIENTES · paso 8 del panel
--
-- DOS FUGAS, verificadas el 2026-09-28 simulando al dueño de un negocio
-- cliente (no staff), en transacciones que se deshicieron:
--
-- 1. LEÍA LOS COSTOS. `usage_daily.cost_usd` y `messages.cost_usd` (más los
--    tokens) eran visibles por RLS a cualquiera con acceso al negocio. Con eso
--    se calcula el margen de Vexter. Que el panel no los muestre no alcanzaba:
--    se piden directo a la API con la sesión del usuario.
--
-- 2. EDITABA SU PROPIA CONFIGURACIÓN. La política "el owner edita su negocio"
--    (20260921210100_rls.sql) dejaba hacer UPDATE sobre CUALQUIER columna de
--    `tenants`: el dueño se subió el tope de gasto diario de 3 a 9999 USD y se
--    cambió el modelo. También leía el `system_prompt` entero.
--
-- EL ARREGLO es el mismo candado que ya usamos en `profiles` y `leads`:
-- privilegios de COLUMNA, que se verifican antes que RLS. Las políticas no se
-- tocan; lo que cambia es QUÉ columnas le llegan a `authenticated`. El panel
-- sólo pide las columnas que siguen permitidas (revisado consulta por
-- consulta). El core usa la clave de servicio y no pasa por acá.
--
-- Y para que el STAFF siga viendo los costos: una función que primero
-- comprueba que quien pide es staff y recién ahí devuelve los números.
-- ════════════════════════════════════════════════════════════════════════

-- ── tenants: sólo nombre y slug, y nada se escribe desde el panel ───────
-- El panel lee `id, slug, name` y no escribe nunca. El prompt, el modelo, los
-- topes, las tools, los orígenes permitidos y el plan quedan fuera.
revoke select, insert, update, delete on public.tenants from anon, authenticated;
grant select (id, slug, name) on public.tenants to authenticated;

-- ── messages: sin costo ni tokens ───────────────────────────────────────
-- Lectura: lo que usa la bandeja. Escritura: lo que manda la caja de
-- respuesta; sin esto un usuario además podía INVENTAR costos al insertar.
revoke select, insert, update, delete on public.messages from anon, authenticated;
grant select (id, conversation_id, role, content, created_at, autor_id)
  on public.messages to authenticated;
grant insert (conversation_id, role, content, autor_id)
  on public.messages to authenticated;

-- ── usage_daily: el panel no la lee ─────────────────────────────────────
-- Todo lo que tiene es costo, tokens o topes. Los números del panel salen de
-- `conversations` y `leads`; lo de staff sale de la función de abajo.
revoke select, insert, update, delete on public.usage_daily from anon, authenticated;

-- ── los costos, sólo para el staff ──────────────────────────────────────
-- `security definer` para poder leer lo que `authenticated` ya no ve; por eso
-- lo PRIMERO es comprobar que quien pide es staff. Si no, 42501 y nada más:
-- un cliente que la llame a mano recibe lo mismo que si no existiera permiso.
create or replace function public.costos_del_negocio(p_tenant uuid, p_dias int default 30)
returns json
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1 from public.profiles p
     where p.id = (select auth.uid()) and p.es_staff
  ) then
    raise exception 'Sólo el staff de Vexter ve los costos.' using errcode = '42501';
  end if;

  return (
    select json_build_object(
      'dias',          p_dias,
      'costo_usd',     coalesce(sum(u.cost_usd), 0),
      'conversaciones', coalesce(sum(u.conversations), 0),
      'mensajes',      coalesce(sum(u.messages), 0),
      'tokens_in',     coalesce(sum(u.tokens_in), 0),
      'tokens_out',    coalesce(sum(u.tokens_out), 0),
      'tope_diario_usd', (select t.daily_cost_cap_usd from public.tenants t where t.id = p_tenant),
      'modelo',        (select t.model from public.tenants t where t.id = p_tenant),
      'plan',          (select t.plan from public.tenants t where t.id = p_tenant)
    )
    from public.usage_daily u
    where u.tenant_id = p_tenant
      and u.day >= current_date - p_dias
  );
end;
$$;

revoke all on function public.costos_del_negocio(uuid, int) from public, anon;
grant execute on function public.costos_del_negocio(uuid, int) to authenticated;

comment on function public.costos_del_negocio is
  'Costo, tokens y configuración de gasto de un negocio en los últimos N días. SÓLO staff de Vexter: cualquier otro recibe 42501.';
