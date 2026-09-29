-- ════════════════════════════════════════════════════════════════════════
-- DATOS DE FONDO · para correr las pruebas `probar-*.ts` en el CI
--
-- Las pruebas de `packages/db/src/probar-*.ts` se escribieron para correr
-- contra producción, que está viva: tiene negocios, charlas y leads reales.
-- Varias comprobaciones sólo significan algo con esa gente alrededor:
--
--   · probar-rls:     "el staff ve MÁS que su propio negocio" y "la clave de
--                     servicio ve los negocios reales además de los de prueba".
--                     En una base vacía no hay "más" que ver.
--   · probar-borrado: "mismas charlas reales que antes". Con la base vacía
--                     compara 0 con 0 y no prueba nada; con esto, si el
--                     borrado se llevara algo reciente, lo caza.
--
-- Así que el CI, antes de correrlas, carga esto: dos negocios con actividad
-- de la última semana, que imitan a los reales. Sólo lo usa el CI; nunca se
-- carga en producción.
-- ════════════════════════════════════════════════════════════════════════

insert into public.tenants (id, slug, name, system_prompt, greeting) values
  ('f0000000-0000-0000-0000-000000000001', 'fondo-odonto', 'Consultorio de fondo', 'prompt', 'hola'),
  ('f0000000-0000-0000-0000-000000000002', 'fondo-gym',    'Gimnasio de fondo',    'prompt', 'hola');

insert into public.conversations (id, tenant_id, session_id, started_at, last_message_at) values
  ('f0000000-0000-0000-0000-0000000000c1', 'f0000000-0000-0000-0000-000000000001', gen_random_uuid(), now() - interval '3 days', now() - interval '3 days'),
  ('f0000000-0000-0000-0000-0000000000c2', 'f0000000-0000-0000-0000-000000000002', gen_random_uuid(), now() - interval '1 day',  now() - interval '1 day');

insert into public.messages (conversation_id, role, content, created_at) values
  ('f0000000-0000-0000-0000-0000000000c1', 'user',      '¿cuánto sale una limpieza?', now() - interval '3 days'),
  ('f0000000-0000-0000-0000-0000000000c1', 'assistant', 'La limpieza sale...',        now() - interval '3 days'),
  ('f0000000-0000-0000-0000-0000000000c2', 'user',      '¿tienen clase de prueba?',   now() - interval '1 day');

insert into public.leads (tenant_id, session_id, rubro, volumen_consultas, tiene_web, nombre, contacto, scoring, created_at) values
  ('f0000000-0000-0000-0000-000000000001', 'fondo-1', 'odonto', 'medio', true, 'Lead de fondo', '351-000', 'tibio', now() - interval '3 days');

insert into public.pedidos (tenant_id, session_id, nombre, contacto, servicio, preferencia, created_at) values
  ('f0000000-0000-0000-0000-000000000002', 'fondo-2', 'Pedido de fondo', '351-001', 'clase de prueba', 'lunes', now() - interval '1 day');
