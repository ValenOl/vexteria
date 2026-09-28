-- ════════════════════════════════════════════════════════════════════════
-- INVITAR A ALGUIEN QUE NO TIENE CUENTA · paso 7 del panel (opción A)
--
-- EL PROBLEMA. `tenant_members.user_id` apunta a `auth.users`, así que sólo se
-- podía agregar a quien YA existía, y crear un usuario necesita la clave de
-- servicio, que el panel deliberadamente NO tiene. La opción B (guardar esa
-- clave en una app web) saltea RLS entero; esta es la A: cero credenciales
-- nuevas.
--
-- CÓMO FUNCIONA
--
--   1. El dueño anota una INVITACIÓN (un mail y un rol) en `invitaciones`.
--      RLS deja hacerlo sólo a un dueño de ese negocio.
--   2. La persona se registra sola en /registro con ESE mail. Si no hay una
--      invitación vigente para ese mail, la base rechaza el alta.
--   3. Cuando la persona CONFIRMA su mail, un trigger convierte la invitación
--      en membresía y la consume.
--
-- ⚠️ POR QUÉ LA MEMBRESÍA SE CREA AL CONFIRMAR Y NO AL REGISTRARSE
-- Con `enable_confirmations = false` (como estaba) cualquiera puede escribir
-- `gerente@gimnasio.com` en el formulario sin ser esa persona. Si la invitación
-- se cobrara al registrarse, esa cuenta entraría al negocio sin haber probado
-- que el mail es suyo. Confirmar el mail es lo que demuestra que sos vos; por
-- eso esta migración sólo tiene sentido con las confirmaciones PRENDIDAS.
-- ════════════════════════════════════════════════════════════════════════

-- ── la tabla ────────────────────────────────────────────────────────────
create table if not exists public.invitaciones (
  id           uuid primary key default gen_random_uuid(),
  tenant_id    uuid not null references public.tenants (id) on delete cascade,
  -- Siempre en minúsculas y sin espacios: se compara con el mail de
  -- `auth.users`, que Supabase Auth también guarda en minúsculas. El check lo
  -- impone la base para que ningún camino se olvide de normalizar.
  email        text not null
               check (email = lower(btrim(email)) and email like '_%@_%'),
  rol          public.rol_tenant not null default 'agent',
  invitada_por uuid references auth.users (id) on delete set null,
  creada_en    timestamptz not null default now(),
  vence_en     timestamptz not null default now() + interval '7 days'
);

-- Una sola invitación pendiente por persona y negocio.
create unique index if not exists invitaciones_tenant_email_idx
  on public.invitaciones (tenant_id, email);

-- El trigger de registro busca por mail, sin saber de qué negocio.
create index if not exists invitaciones_email_idx
  on public.invitaciones (email);

comment on table public.invitaciones is
  'Invitaciones pendientes al panel. Se consumen solas cuando la persona confirma su mail (trigger aceptar_invitaciones). Vencen a los 7 días.';

-- ── RLS: sólo el dueño de ese negocio las ve y las maneja ───────────────
-- `rol_en()` devuelve 'owner' para el staff de Vexter en todos los negocios,
-- así que el staff también puede invitar. Es la misma regla de `tenant_members`.
alter table public.invitaciones enable row level security;

create policy "el owner ve las invitaciones de su negocio"
  on public.invitaciones for select
  using (public.rol_en(tenant_id) = 'owner');

create policy "el owner invita"
  on public.invitaciones for insert
  with check (
    public.rol_en(tenant_id) = 'owner'
    -- Firmada: nadie puede anotar una invitación a nombre de otro.
    and invitada_por = (select auth.uid())
  );

create policy "el owner cancela invitaciones"
  on public.invitaciones for delete
  using (public.rol_en(tenant_id) = 'owner');

-- Igual que con `profiles.nombre`: el candado de verdad son los privilegios de
-- COLUMNA, que se verifican antes que RLS. Desde el panel sólo se escriben
-- estas cuatro; `vence_en` queda siempre en el default de 7 días y no hay
-- update, así que una invitación no se puede alargar.
revoke all on public.invitaciones from anon, authenticated;
grant select, delete on public.invitaciones to authenticated;
grant insert (tenant_id, email, rol, invitada_por) on public.invitaciones to authenticated;

-- ── el registro: sólo con invitación ────────────────────────────────────
-- Se dispara ANTES de crear el usuario. Si lo rechaza, no se crea la cuenta y
-- tampoco sale ningún mail: la persona no invitada no puede usar el formulario
-- para que mandemos correo desde vexter.com.ar a una casilla cualquiera.
--
-- `when (current_user = 'supabase_auth_admin')`: sólo se aplica a las altas que
-- vienen de Supabase Auth (registro público y API de admin). Un `insert` desde
-- el SQL Editor o desde un script de mantenimiento no pasa por acá. El WHEN se
-- evalúa como quien dispara el trigger; dentro de la función `current_user` ya
-- sería el dueño, por ser security definer, y no serviría para esto.
--
-- Consecuencia a propósito: crear un usuario a mano desde "Add user" del
-- dashboard también necesita una invitación previa. Se acabó la puerta lateral.
create or replace function public.exigir_invitacion()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1 from public.invitaciones i
     where i.email = lower(btrim(new.email))
       and i.vence_en > now()
  ) then
    raise exception 'El registro es sólo por invitación.';
  end if;
  return new;
end;
$$;

drop trigger if exists exigir_invitacion_al_registrarse on auth.users;
create trigger exigir_invitacion_al_registrarse
  before insert on auth.users
  for each row
  when (current_user = 'supabase_auth_admin')
  execute function public.exigir_invitacion();

-- ── al confirmar el mail, la invitación se vuelve membresía ─────────────
-- Es una función de trigger y NO una función común a propósito: una función
-- común en `public` queda expuesta como RPC, y ésta recibe un mail y un id. Con
-- un id inventado y el mail de otra persona sería una escalada de privilegios.
-- Una función que devuelve `trigger` no se puede llamar desde la API.
--
-- `on conflict do nothing`: si la persona ya era miembro, se respeta el rol que
-- tiene. Subir de rol se hace desde el panel, no con una invitación.
-- Se borran TAMBIÉN las vencidas de ese mail, para no dejar basura.
create or replace function public.aceptar_invitaciones()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.tenant_members (user_id, tenant_id, rol)
  select new.id, i.tenant_id, i.rol
    from public.invitaciones i
   where i.email = lower(btrim(new.email))
     and i.vence_en > now()
  on conflict (user_id, tenant_id) do nothing;

  delete from public.invitaciones where email = lower(btrim(new.email));
  return new;
end;
$$;

-- El caso normal: la persona se registró y ahora confirma el mail.
drop trigger if exists aceptar_invitaciones_al_confirmar on auth.users;
create trigger aceptar_invitaciones_al_confirmar
  after update of email_confirmed_at on auth.users
  for each row
  when (old.email_confirmed_at is null and new.email_confirmed_at is not null)
  execute function public.aceptar_invitaciones();

-- El caso de una cuenta que nace ya confirmada (alta desde un script o desde
-- el SQL Editor): no habrá un update posterior que dispare el de arriba.
drop trigger if exists aceptar_invitaciones_al_crear on auth.users;
create trigger aceptar_invitaciones_al_crear
  after insert on auth.users
  for each row
  when (new.email_confirmed_at is not null)
  execute function public.aceptar_invitaciones();

-- ── invitar a alguien que YA tiene cuenta ───────────────────────────────
-- Sin esto, invitar a un mail que ya existe dejaba una invitación muerta: el
-- trigger de arriba sólo se dispara al confirmar el mail, y esa persona ya lo
-- confirmó hace tiempo. Acá se resuelve en el momento: se la suma directo y la
-- invitación se consume.
--
-- Sólo cuentas con el mail YA CONFIRMADO, por la misma razón de arriba.
--
-- Efecto lateral que queda dicho: quien invita puede notar si el mail tenía
-- cuenta (la persona aparece en la lista en vez de quedar "pendiente"). Ya lo
-- sabe, porque acaba de escribir ese mail; no se le revela nada nuevo sobre la
-- cuenta.
create or replace function public.invitar_a_cuenta_existente()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid;
begin
  select u.id into v_user
    from auth.users u
   where lower(u.email) = new.email
     and u.email_confirmed_at is not null
   limit 1;

  if v_user is not null then
    insert into public.tenant_members (user_id, tenant_id, rol)
    values (v_user, new.tenant_id, new.rol)
    on conflict (user_id, tenant_id) do nothing;

    delete from public.invitaciones where id = new.id;
  end if;
  return null;
end;
$$;

drop trigger if exists invitar_a_cuenta_existente on public.invitaciones;
create trigger invitar_a_cuenta_existente
  after insert on public.invitaciones
  for each row execute function public.invitar_a_cuenta_existente();
