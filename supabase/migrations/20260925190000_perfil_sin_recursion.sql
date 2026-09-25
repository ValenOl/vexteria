-- ════════════════════════════════════════════════════════════════════════
-- ARREGLO: "infinite recursion detected in policy for relation profiles"
--
-- EL SÍNTOMA. Guardar el nombre desde el panel fallaba con el código 42P17.
-- El `select` de `profiles` andaba bien; el que recursaba era el `update`.
--
-- LA CADENA. La política "edito mi perfil" hacía un SELECT SOBRE PROFILES
-- adentro de su propio `with check`, para verificar que `es_staff` quedara
-- igual:
--
--     and es_staff = (select p.es_staff from public.profiles p
--                      where p.id = (select auth.uid()))
--
-- Ese select dispara las políticas de SELECT de `profiles`, y desde que se
-- agregó "veo los perfiles de la gente de mis negocios" una de ellas llama a
-- `tenants_visibles()`, que a su vez LEE `profiles` para saber si sos staff.
-- Ciclo. La política vieja ya era frágil (se consultaba a sí misma) y la
-- nueva la hizo tropezar.
--
-- EL ARREGLO, Y POR QUÉ ES MEJOR QUE PARCHEAR LA POLÍTICA NUEVA.
-- No hace falta PREGUNTARLE a la base si sos staff para impedir que te hagas
-- staff: alcanza con no darte permiso de escritura sobre esa columna. Los
-- privilegios de columna se verifican ANTES que RLS y no se pueden esquivar
-- con una expresión ingeniosa. Es más simple y es más fuerte.
--
-- Queda dicho de forma explícita: desde el panel sólo se edita `nombre`.
-- `email` lo mantienen los triggers, `es_staff` se cambia desde el SQL
-- Editor, e `id` y `creado_en` no se tocan nunca.
-- ════════════════════════════════════════════════════════════════════════

-- ── la política, ahora sin consultarse a sí misma ───────────────────────
drop policy if exists "edito mi perfil" on public.profiles;

create policy "edito mi perfil"
  on public.profiles for update
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- ── y el candado de verdad: qué columnas puede escribir un usuario ──────
-- `service_role` no se toca: es la credencial de servicio y no pasa por acá.
revoke update on public.profiles from anon, authenticated;
grant update (nombre) on public.profiles to authenticated;

comment on policy "edito mi perfil" on public.profiles is
  'Sólo tu propia fila. QUÉ columnas podés escribir NO lo decide esta política sino el grant de abajo: únicamente `nombre`. Antes esto se hacía con un subselect sobre profiles y causaba recursión infinita (42P17).';
