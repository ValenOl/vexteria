-- ════════════════════════════════════════════════════════════════════════
-- INVITACIONES POR MAIL, Y AUDITABLES · paso 7 del panel
--
-- Sigue a `20260928120000_invitaciones.sql`. Dos cambios:
--
-- 1. AUDITORÍA. Antes, al aceptar una invitación el trigger la BORRABA y con
--    ella se perdía quién invitó a quién y cuándo. Ahora esos dos datos pasan a
--    la membresía (`tenant_members.invitada_por` y `aceptada_en`), que es el
--    registro permanente.
--
-- 2. LA PRIMERA ENTRADA ES POR LINK. El panel ya no usa /registro: al invitar
--    le manda a la persona un link de acceso (signInWithOtp), y al hacer clic
--    entra y pone su nombre y su contraseña en /bienvenida.
--
-- ⚠️ EL AGUJERO QUE CIERRA ESTA MIGRACIÓN
-- La API pública de registro (`/auth/v1/signup`) sigue existiendo. Sin esto,
-- alguien podía crear la cuenta de un mail invitado CON SU PROPIA CONTRASEÑA
-- antes de que el invitado hiciera clic; la cuenta queda sin confirmar, pero
-- cuando el invitado real confirma con el link, la contraseña del intruso
-- seguía valiendo. Por eso, al confirmar un mail, la contraseña SE BORRA: la
-- pone siempre el dueño del mail, en /bienvenida.
-- ════════════════════════════════════════════════════════════════════════

-- ── quién invitó y cuándo entró ─────────────────────────────────────────
alter table public.tenant_members
  add column if not exists invitada_por uuid references auth.users (id) on delete set null,
  add column if not exists aceptada_en  timestamptz;

comment on column public.tenant_members.invitada_por is
  'Quién la invitó. Lo copia el trigger al aceptar la invitación. NULL en las membresías anteriores al 2026-09-28 o creadas a mano.';
comment on column public.tenant_members.aceptada_en is
  'Cuándo entró al negocio. Lo pone el trigger al aceptar la invitación.';

-- Que la auditoría no se pueda reescribir desde el panel: el dueño cambia el
-- ROL y nada más. Mismo candado que `profiles.nombre`: privilegios de columna,
-- que se verifican antes que RLS. El panel no inserta en `tenant_members`
-- (lo hacen los triggers), pero la política "el owner invita" lo permitía:
-- queda limitado a las tres columnas de siempre.
revoke insert, update on public.tenant_members from anon, authenticated;
grant insert (user_id, tenant_id, rol) on public.tenant_members to authenticated;
grant update (rol) on public.tenant_members to authenticated;

-- ── aceptar: ahora deja constancia ──────────────────────────────────────
create or replace function public.aceptar_invitaciones()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.tenant_members (user_id, tenant_id, rol, invitada_por, aceptada_en)
  select new.id, i.tenant_id, i.rol, i.invitada_por, now()
    from public.invitaciones i
   where i.email = lower(btrim(new.email))
     and i.vence_en > now()
  on conflict (user_id, tenant_id) do nothing;

  delete from public.invitaciones where email = lower(btrim(new.email));
  return new;
end;
$$;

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
    insert into public.tenant_members (user_id, tenant_id, rol, invitada_por, aceptada_en)
    values (v_user, new.tenant_id, new.rol, new.invitada_por, now())
    on conflict (user_id, tenant_id) do nothing;

    delete from public.invitaciones where id = new.id;
  end if;
  return null;
end;
$$;

-- ── al confirmar el mail: sin contraseña heredada, y a /bienvenida ──────
-- BEFORE, para modificar la fila que GoTrue está escribiendo. Sólo en la
-- confirmación (email_confirmed_at pasa de NULL a un valor) y sólo cuando la
-- hace Supabase Auth: un update desde el SQL Editor no pasa por acá.
--
-- `pendiente_bienvenida` va en la metadata del usuario porque viaja en el JWT
-- (claim `user_metadata`): el proxy del panel lo lee sin consultar la base y
-- manda a /bienvenida hasta que la persona ponga nombre y contraseña. NO es un
-- control de seguridad (el usuario puede escribir su propia metadata); lo que
-- protege es el borrado de la contraseña.
create or replace function public.preparar_primera_entrada()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.encrypted_password := '';
  new.raw_user_meta_data := coalesce(new.raw_user_meta_data, '{}'::jsonb)
                            || jsonb_build_object('pendiente_bienvenida', true);
  return new;
end;
$$;

drop trigger if exists preparar_primera_entrada on auth.users;
create trigger preparar_primera_entrada
  before update of email_confirmed_at on auth.users
  for each row
  when (old.email_confirmed_at is null
        and new.email_confirmed_at is not null
        and current_user = 'supabase_auth_admin')
  execute function public.preparar_primera_entrada();
