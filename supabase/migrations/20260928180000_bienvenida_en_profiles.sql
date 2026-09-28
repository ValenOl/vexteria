-- ════════════════════════════════════════════════════════════════════════
-- ARREGLO: la marca de "falta la bienvenida" se perdía
--
-- EL SÍNTOMA (2026-09-28, primera invitación real). La persona confirmó el
-- mail, vio /bienvenida una vez, y al rato la marca `pendiente_bienvenida` ya
-- no estaba en su metadata.
--
-- LA CAUSA. `20260928160000_invitaciones_por_mail.sql` la guardaba en
-- `auth.users.raw_user_meta_data`. GoTrue confirma el mail en un UPDATE (ahí
-- corría el trigger) y enseguida hace OTRO update que REESCRIBE la metadata
-- entera con los datos de identidad (`sub`, `email`, `email_verified`,
-- `phone_verified`). Medido en la base: `updated_at` quedó 136 ms después de
-- `email_confirmed_at`, y la metadata sin la marca.
--
-- LA LECCIÓN. `user_metadata` es de GoTrue, no nuestra: no sirve para guardar
-- estado propio. La marca pasa a `profiles`, que GoTrue no toca.
--
-- El borrado de la contraseña NO cambia: esa segunda escritura es sólo de
-- metadata y no vuelve a disparar el trigger (que mira `email_confirmed_at`).
-- ════════════════════════════════════════════════════════════════════════

alter table public.profiles
  add column if not exists bienvenida_pendiente boolean not null default false;

comment on column public.profiles.bienvenida_pendiente is
  'La persona confirmó su mail por una invitación y todavía no puso nombre ni contraseña. La prende el trigger preparar_primera_entrada; la apaga /bienvenida. NO es un control de seguridad: lo que protege es el borrado de la contraseña al confirmar.';

create or replace function public.preparar_primera_entrada()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.encrypted_password := '';
  -- El perfil ya existe: lo crea `crear_perfil` en el INSERT del usuario.
  update public.profiles set bienvenida_pendiente = true where id = new.id;
  return new;
end;
$$;

-- La persona la apaga al completar /bienvenida. La política "edito mi perfil"
-- sólo deja tocar la fila propia; que alguien la apague sin pasar por la
-- bienvenida sólo lo deja sin contraseña, no le da acceso a nada.
grant update (nombre, bienvenida_pendiente) on public.profiles to authenticated;
