-- ════════════════════════════════════════════════════════════════════════
-- AISLAMIENTO ENTRE NEGOCIOS
--
-- Dos negocios (A y B) con datos en todas las tablas, y una persona por
-- cada papel. Cada test se hace pasar por una de ellas, exactamente como lo
-- hace PostgREST: rol `authenticated` y el JWT en `request.jwt.claims`.
--
-- La regla que defiende este archivo: NADIE ve ni toca lo de un negocio
-- que no es suyo. Un cliente viendo las charlas de otro es el error que
-- mata a Vexter antes de arrancar.
--
-- Todo corre dentro de una transacción que se deshace al final.
-- ════════════════════════════════════════════════════════════════════════

begin;
create extension if not exists pgtap with schema extensions;
select plan(48);

-- ── las personas ────────────────────────────────────────────────────────
-- Se insertan como `postgres`, así que el trigger que exige invitación (que
-- sólo mira a `supabase_auth_admin`) no corre. `crear_perfil` sí.
insert into auth.users (id, email) values
  ('a0000000-0000-0000-0000-00000000000a', 'owner-a@test.com'),
  ('a0000000-0000-0000-0000-0000000000a1', 'agent-a@test.com'),
  ('a0000000-0000-0000-0000-0000000000a2', 'viewer-a@test.com'),
  ('b0000000-0000-0000-0000-00000000000b', 'owner-b@test.com'),
  ('c0000000-0000-0000-0000-00000000000c', 'nadie@test.com'),
  ('d0000000-0000-0000-0000-00000000000d', 'staff@vexter.com');

update public.profiles set es_staff = true
 where id = 'd0000000-0000-0000-0000-00000000000d';

-- ── los negocios, con algo en cada tabla ────────────────────────────────
insert into public.tenants (id, slug, name, system_prompt, greeting) values
  ('aaaaaaaa-0000-0000-0000-000000000000', 'negocio-a', 'Negocio A', 'prompt secreto A', 'hola A'),
  ('bbbbbbbb-0000-0000-0000-000000000000', 'negocio-b', 'Negocio B', 'prompt secreto B', 'hola B');

insert into public.tenant_members (user_id, tenant_id, rol) values
  ('a0000000-0000-0000-0000-00000000000a', 'aaaaaaaa-0000-0000-0000-000000000000', 'owner'),
  ('a0000000-0000-0000-0000-0000000000a1', 'aaaaaaaa-0000-0000-0000-000000000000', 'agent'),
  ('a0000000-0000-0000-0000-0000000000a2', 'aaaaaaaa-0000-0000-0000-000000000000', 'viewer'),
  ('b0000000-0000-0000-0000-00000000000b', 'bbbbbbbb-0000-0000-0000-000000000000', 'owner');

insert into public.conversations (id, tenant_id, session_id) values
  ('aaaaaaaa-0000-0000-0000-00000000c0c0', 'aaaaaaaa-0000-0000-0000-000000000000', gen_random_uuid()),
  ('bbbbbbbb-0000-0000-0000-00000000c0c0', 'bbbbbbbb-0000-0000-0000-000000000000', gen_random_uuid());

insert into public.messages (conversation_id, role, content) values
  ('aaaaaaaa-0000-0000-0000-00000000c0c0', 'user', 'consulta en A'),
  ('bbbbbbbb-0000-0000-0000-00000000c0c0', 'user', 'consulta en B');

insert into public.leads (id, tenant_id, session_id, rubro, volumen_consultas, tiene_web, nombre, contacto, scoring) values
  ('aaaaaaaa-0000-0000-0000-000000001ead', 'aaaaaaaa-0000-0000-0000-000000000000', 's-a', 'odonto', 'alto', true, 'Lead A', '351-A', 'caliente'),
  ('bbbbbbbb-0000-0000-0000-000000001ead', 'bbbbbbbb-0000-0000-0000-000000000000', 's-b', 'gym', 'bajo', false, 'Lead B', '351-B', 'frio');

insert into public.pedidos (id, tenant_id, session_id, nombre, contacto, servicio, preferencia) values
  ('aaaaaaaa-0000-0000-0000-0000000000ed', 'aaaaaaaa-0000-0000-0000-000000000000', 's-a', 'Pedido A', '351-A', 'limpieza', 'martes'),
  ('bbbbbbbb-0000-0000-0000-0000000000ed', 'bbbbbbbb-0000-0000-0000-000000000000', 's-b', 'Pedido B', '351-B', 'clase', 'jueves');

insert into public.knowledge_docs (tenant_id, title, content) values
  ('aaaaaaaa-0000-0000-0000-000000000000', 'precios A', 'lista A'),
  ('bbbbbbbb-0000-0000-0000-000000000000', 'precios B', 'lista B');

insert into public.usage_daily (tenant_id, day, cost_usd) values
  ('aaaaaaaa-0000-0000-0000-000000000000', current_date, 0.5),
  ('bbbbbbbb-0000-0000-0000-000000000000', current_date, 0.7);

insert into public.invitaciones (tenant_id, email, rol) values
  ('bbbbbbbb-0000-0000-0000-000000000000', 'invitado-b@test.com', 'agent');

insert into public.ingresos (user_id, user_agent) values
  ('a0000000-0000-0000-0000-0000000000a1', 'navegador del agente A'),
  ('b0000000-0000-0000-0000-00000000000b', 'navegador del owner B');


-- ════════════════════════════════════════════════════════════════════════
-- 1 · ALGUIEN DE AFUERA (anon, sin sesión)
-- ════════════════════════════════════════════════════════════════════════
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);

select is((select count(*) from public.conversations), 0::bigint, 'anon: no ve charlas');
select is((select count(*) from public.knowledge_docs), 0::bigint, 'anon: no ve la base de conocimiento');
select is((select count(*) from public.profiles), 0::bigint, 'anon: no ve perfiles');
select is((select count(*) from public.tenant_members), 0::bigint, 'anon: no ve quién es de qué negocio');
select is((select count(*) from public.leads), 0::bigint, 'anon: no ve leads');

with u as (update public.conversations set estado = 'cerrada' returning 1)
select is(count(*), 0::bigint, 'anon: no puede cerrar charlas') from u;

select throws_ok(
  $$ insert into public.profiles (id, es_staff) values ('c0000000-0000-0000-0000-00000000000c', true) $$,
  '42501', null, 'anon: no puede crearse un perfil de staff');

reset role;


-- ════════════════════════════════════════════════════════════════════════
-- 2 · UN USUARIO QUE NO ES DE NINGÚN NEGOCIO
-- ════════════════════════════════════════════════════════════════════════
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"c0000000-0000-0000-0000-00000000000c","role":"authenticated"}', true);

select is((select count(*) from public.tenants), 0::bigint, 'sin negocio: no ve negocios');
select is((select count(*) from public.conversations), 0::bigint, 'sin negocio: no ve charlas');
select is((select count(*) from public.messages), 0::bigint, 'sin negocio: no ve mensajes');
select is((select count(*) from public.pedidos), 0::bigint, 'sin negocio: no ve pedidos');
select is((select count(*) from public.profiles), 1::bigint, 'sin negocio: ve sólo su propio perfil');

select throws_ok(
  $$ insert into public.tenant_members (user_id, tenant_id, rol)
     values ('c0000000-0000-0000-0000-00000000000c', 'aaaaaaaa-0000-0000-0000-000000000000', 'owner') $$,
  '42501', null, 'sin negocio: no puede meterse como owner en un negocio ajeno');

select throws_ok(
  $$ insert into public.profiles (id, es_staff) values ('c0000000-0000-0000-0000-00000000000c', true) $$,
  '42501', null, 'sin negocio: no puede hacerse staff insertando su perfil');

reset role;


-- ════════════════════════════════════════════════════════════════════════
-- 3 · EL DUEÑO DE A, MIRANDO Y TOCANDO LO DE B
-- ════════════════════════════════════════════════════════════════════════
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);

-- lo suyo lo ve
select results_eq('select name from public.tenants', $$ values ('Negocio A') $$,
  'owner A: ve sólo su negocio');
select results_eq('select id from public.conversations', $$ values ('aaaaaaaa-0000-0000-0000-00000000c0c0'::uuid) $$,
  'owner A: ve sólo las charlas de A');
select results_eq('select content from public.messages', $$ values ('consulta en A') $$,
  'owner A: ve sólo los mensajes de A');
select results_eq('select nombre from public.leads', $$ values ('Lead A') $$,
  'owner A: ve sólo los leads de A');
select results_eq('select nombre from public.pedidos', $$ values ('Pedido A') $$,
  'owner A: ve sólo los pedidos de A');
select results_eq('select title from public.knowledge_docs', $$ values ('precios A') $$,
  'owner A: ve sólo la base de conocimiento de A');
select is((select count(*) from public.tenant_members), 3::bigint,
  'owner A: ve a los 3 miembros de A y a nadie de B');
select is((select count(*) from public.profiles where email = 'owner-b@test.com'), 0::bigint,
  'owner A: no ve el perfil del dueño de B');
select is((select count(*) from public.invitaciones), 0::bigint,
  'owner A: no ve las invitaciones de B');

-- los ingresos: los de su gente sí, los de B no
select results_eq('select user_agent from public.ingresos', $$ values ('navegador del agente A') $$,
  'owner A: ve los ingresos de su equipo y no los de B');

-- lo de B no lo toca: RLS filtra la fila, así que el UPDATE no encuentra nada
with u as (update public.conversations set estado = 'cerrada'
            where id = 'bbbbbbbb-0000-0000-0000-00000000c0c0' returning 1)
select is(count(*), 0::bigint, 'owner A: no puede cerrar una charla de B') from u;

with u as (update public.leads set contactado_en = now()
            where id = 'bbbbbbbb-0000-0000-0000-000000001ead' returning 1)
select is(count(*), 0::bigint, 'owner A: no puede tildar un lead de B') from u;

with u as (update public.pedidos set contactado_en = now()
            where id = 'bbbbbbbb-0000-0000-0000-0000000000ed' returning 1)
select is(count(*), 0::bigint, 'owner A: no puede tildar un pedido de B') from u;

with u as (delete from public.tenant_members
            where user_id = 'b0000000-0000-0000-0000-00000000000b' returning 1)
select is(count(*), 0::bigint, 'owner A: no puede sacar al dueño de B de su negocio') from u;

with u as (delete from public.invitaciones returning 1)
select is(count(*), 0::bigint, 'owner A: no puede cancelar invitaciones de B') from u;

select throws_ok(
  $$ insert into public.messages (conversation_id, role, content)
     values ('bbbbbbbb-0000-0000-0000-00000000c0c0', 'assistant', 'me meto en B') $$,
  '42501', null, 'owner A: no puede escribir en una charla de B');

select throws_ok(
  $$ insert into public.tenant_members (user_id, tenant_id, rol)
     values ('a0000000-0000-0000-0000-00000000000a', 'bbbbbbbb-0000-0000-0000-000000000000', 'owner') $$,
  '42501', null, 'owner A: no puede sumarse como owner de B');

select throws_ok(
  $$ insert into public.invitaciones (tenant_id, email, rol, invitada_por)
     values ('bbbbbbbb-0000-0000-0000-000000000000', 'socio@test.com', 'owner',
             'a0000000-0000-0000-0000-00000000000a') $$,
  '42501', null, 'owner A: no puede invitar gente a B');

select throws_ok(
  $$ update public.conversations set tenant_id = 'bbbbbbbb-0000-0000-0000-000000000000'
      where id = 'aaaaaaaa-0000-0000-0000-00000000c0c0' $$,
  '42501', null, 'owner A: no puede mudar una charla suya a B');

-- los costos son de staff, aunque sean de su propio negocio
select throws_ok(
  $$ select public.costos_del_negocio('aaaaaaaa-0000-0000-0000-000000000000', 30) $$,
  '42501', null, 'owner A: no ve costos, ni siquiera los de A');

-- una invitación firmada por otro no pasa
select throws_ok(
  $$ insert into public.invitaciones (tenant_id, email, rol, invitada_por)
     values ('aaaaaaaa-0000-0000-0000-000000000000', 'nuevo@test.com', 'agent',
             'b0000000-0000-0000-0000-00000000000b') $$,
  '42501', null, 'owner A: no puede invitar poniendo a otro como el que invitó');

-- y lo que sí puede, lo puede (si esto falla, los tests de arriba mienten)
select lives_ok(
  $$ insert into public.invitaciones (tenant_id, email, rol, invitada_por)
     values ('aaaaaaaa-0000-0000-0000-000000000000', 'nuevo@test.com', 'agent',
             'a0000000-0000-0000-0000-00000000000a') $$,
  'owner A: sí puede invitar gente a A');

reset role;


-- ════════════════════════════════════════════════════════════════════════
-- 4 · LOS ROLES DENTRO DE A
-- ════════════════════════════════════════════════════════════════════════

-- el agente trabaja la bandeja
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);

with u as (update public.conversations set estado = 'humano'
            where id = 'aaaaaaaa-0000-0000-0000-00000000c0c0' returning 1)
select is(count(*), 1::bigint, 'agent A: toma una charla de A') from u;

select lives_ok(
  $$ insert into public.messages (conversation_id, role, content, autor_id)
     values ('aaaaaaaa-0000-0000-0000-00000000c0c0', 'assistant', 'hola, te atiendo yo',
             'a0000000-0000-0000-0000-0000000000a1') $$,
  'agent A: contesta en una charla de A');

with u as (update public.tenant_members set rol = 'owner'
            where user_id = 'a0000000-0000-0000-0000-0000000000a1' returning 1)
select is(count(*), 0::bigint, 'agent A: no puede ascenderse a owner') from u;

select throws_ok(
  $$ insert into public.invitaciones (tenant_id, email, rol, invitada_por)
     values ('aaaaaaaa-0000-0000-0000-000000000000', 'amigo@test.com', 'owner',
             'a0000000-0000-0000-0000-0000000000a1') $$,
  '42501', null, 'agent A: no puede invitar gente');

select is((select count(*) from public.ingresos
            where user_id <> 'a0000000-0000-0000-0000-0000000000a1'), 0::bigint,
  'agent A: ve sólo sus propios ingresos');

reset role;

-- el que sólo mira, sólo mira
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);

select is((select count(*) from public.conversations), 1::bigint, 'viewer A: ve la charla de A');

with u as (update public.conversations set estado = 'cerrada' returning 1)
select is(count(*), 0::bigint, 'viewer A: no puede cerrar charlas') from u;

with u as (update public.leads set contactado_en = now() returning 1)
select is(count(*), 0::bigint, 'viewer A: no puede tildar leads') from u;

select throws_ok(
  $$ insert into public.messages (conversation_id, role, content)
     values ('aaaaaaaa-0000-0000-0000-00000000c0c0', 'assistant', 'contesto igual') $$,
  '42501', null, 'viewer A: no puede contestar');

reset role;


-- ════════════════════════════════════════════════════════════════════════
-- 5 · EL STAFF DE VEXTER VE TODO
-- ════════════════════════════════════════════════════════════════════════
-- Si esto deja de andar, el panel de Vexter queda ciego (y los tests de
-- arriba podrían estar pasando porque nadie ve nada, no porque se aísle).
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"d0000000-0000-0000-0000-00000000000d","role":"authenticated"}', true);

select is((select count(*) from public.tenants), 2::bigint, 'staff: ve los dos negocios');
select is((select count(*) from public.conversations), 2::bigint, 'staff: ve las charlas de los dos');
select is(
  (select (public.costos_del_negocio('bbbbbbbb-0000-0000-0000-000000000000', 30) ->> 'costo_usd')::numeric),
  0.7::numeric,
  'staff: ve los costos de B');

reset role;

select * from finish();
rollback;
