-- ════════════════════════════════════════════════════════════════════════
-- "YA LO CONTACTÉ", COMPARTIDO Y AUDITABLE · paso 8 del panel
--
-- En `/admin` del core el tilde de "contactado" vivía en el localStorage del
-- navegador: alcanzaba porque lo usaba una sola persona. En el panel entra el
-- equipo de cada negocio, y un tilde que sólo ve quien lo puso es el camino
-- directo a que dos personas le escriban al mismo cliente. Pasa a la base.
--
-- Una sola forma para leads y pedidos (en un pedido "contactado" quiere decir
-- "ya lo llamé para confirmar el turno"), así la pantalla y la prueba no se
-- bifurcan.
--
-- QUIÉN Y CUÁNDO LOS PONE LA BASE, NO EL PANEL. El panel sólo manda "marcado"
-- o "no marcado" escribiendo `contactado_en`; el trigger de abajo reemplaza el
-- valor por `now()` y completa `contactado_por` con `auth.uid()`. Así nadie
-- puede marcar a nombre de otro ni inventar una fecha.
--
-- El core no se ve afectado: su upsert (`saveLead`, `savePedido`) nombra sus
-- columnas en el `DO UPDATE SET` y no toca éstas.
-- ════════════════════════════════════════════════════════════════════════

alter table public.leads
  add column if not exists contactado_en  timestamptz,
  add column if not exists contactado_por uuid references auth.users (id) on delete set null;

alter table public.pedidos
  add column if not exists contactado_en  timestamptz,
  add column if not exists contactado_por uuid references auth.users (id) on delete set null;

comment on column public.leads.contactado_en is
  'Cuándo alguien del negocio marcó que ya lo contactó. NULL = pendiente. Lo pone el trigger sellar_contactado.';
comment on column public.pedidos.contactado_en is
  'Cuándo alguien del negocio marcó que ya llamó para confirmar. NULL = pendiente. Lo pone el trigger sellar_contactado.';

-- ── el sello ────────────────────────────────────────────────────────────
-- Sólo actúa si `contactado_en` cambió de pendiente a marcado o al revés;
-- cualquier otro update (el del core) pasa sin tocarse.
create or replace function public.sellar_contactado()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.contactado_en is not null and old.contactado_en is null then
    new.contactado_en  := now();
    new.contactado_por := (select auth.uid());
  elsif new.contactado_en is null then
    new.contactado_por := null;
  else
    -- Ya estaba marcado y sigue marcado: el sello original no se reescribe.
    new.contactado_en  := old.contactado_en;
    new.contactado_por := old.contactado_por;
  end if;
  return new;
end;
$$;

drop trigger if exists sellar_contactado on public.leads;
create trigger sellar_contactado
  before update of contactado_en, contactado_por on public.leads
  for each row execute function public.sellar_contactado();

drop trigger if exists sellar_contactado on public.pedidos;
create trigger sellar_contactado
  before update of contactado_en, contactado_por on public.pedidos
  for each row execute function public.sellar_contactado();

-- ── qué puede escribir el panel ─────────────────────────────────────────
-- Las políticas "owner y agent trabajan los leads/pedidos" ya dejan hacer
-- UPDATE a dueño y agente, pero sobre CUALQUIER columna: un agente podía
-- cambiarle el contacto o el nombre a un lead. Se cierra con privilegios de
-- columna, igual que `profiles.nombre`: desde el panel sólo se escribe el
-- tilde. El core usa la clave de servicio y no pasa por acá.
revoke insert, update, delete on public.leads   from anon, authenticated;
revoke insert, update, delete on public.pedidos from anon, authenticated;
grant update (contactado_en) on public.leads   to authenticated;
grant update (contactado_en) on public.pedidos to authenticated;
