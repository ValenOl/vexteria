-- ════════════════════════════════════════════════════════════════════════
-- PODER VER QUIÉN ES QUIÉN · paso 7 del panel
--
-- EL PROBLEMA. `tenant_members` dice que el usuario X es 'agent' del negocio
-- Y, pero desde el panel no había forma de saber QUIÉN es X:
--
--   · `profiles` no guarda el mail. El trigger `crear_perfil` sólo copiaba
--     `nombre`, que además viene de la metadata y casi siempre está vacío;
--   · `auth.users` no se puede consultar por PostgREST: el esquema `auth` no
--     está expuesto, y está bien que no lo esté;
--   · la única política de `profiles` era "veo mi perfil" (id = auth.uid()),
--     así que ni el nombre de un compañero de equipo se podía leer.
--
-- Resultado: la pantalla de usuarios mostraría una lista de UUIDs. Esto lo
-- arregla con lo mínimo, sin exponer el esquema `auth`.
-- ════════════════════════════════════════════════════════════════════════

-- ── el mail, copiado en profiles ────────────────────────────────────────
-- Está desnormalizado a propósito: es el único dato de `auth.users` que el
-- panel necesita mostrar, y copiarlo evita exponer todo el esquema `auth`
-- sólo para leer una columna. Los triggers de abajo lo mantienen al día.
alter table public.profiles
  add column if not exists email text;

comment on column public.profiles.email is
  'Copia del mail de auth.users, para poder mostrar quién es quién sin exponer el esquema auth. Lo mantienen los triggers sincronizar_email_*.';

-- Los que ya existen: se llenan una vez.
update public.profiles p
   set email = u.email
  from auth.users u
 where u.id = p.id and p.email is distinct from u.email;

-- ── que se mantenga solo ────────────────────────────────────────────────
-- `crear_perfil` se reemplaza para que además copie el mail en el alta.
create or replace function public.crear_perfil()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, nombre, email)
  values (new.id, new.raw_user_meta_data ->> 'nombre', new.email)
  on conflict (id) do nothing;
  return new;
end;
$$;

-- Y uno nuevo para cuando alguien cambia su mail: sin esto la copia queda
-- vieja y el panel muestra un mail que ya no existe, que es peor que nada.
create or replace function public.sincronizar_email()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.profiles set email = new.email where id = new.id;
  return new;
end;
$$;

drop trigger if exists sincronizar_email_al_cambiarlo on auth.users;
create trigger sincronizar_email_al_cambiarlo
  after update of email on auth.users
  for each row execute function public.sincronizar_email();

-- ── ver a la gente con la que compartís un negocio ──────────────────────
-- Se AGREGA una política, no se reemplaza "veo mi perfil": las políticas de
-- select se suman con OR, así que cada una dice un caso y se leen de a una.
--
-- El alcance es el mismo que el del resto del panel: `tenants_visibles()`.
-- Si compartís un negocio con alguien, ves su nombre y su mail. Si no,
-- no existe para vos. El staff de Vexter ve a todos, igual que ve todos los
-- negocios.
drop policy if exists "veo los perfiles de la gente de mis negocios" on public.profiles;

create policy "veo los perfiles de la gente de mis negocios"
  on public.profiles for select
  using (
    exists (
      select 1 from public.tenant_members tm
       where tm.user_id = profiles.id
         and tm.tenant_id in (select public.tenants_visibles())
    )
  );
