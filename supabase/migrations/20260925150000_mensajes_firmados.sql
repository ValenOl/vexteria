-- ════════════════════════════════════════════════════════════════════════
-- QUIÉN ESCRIBIÓ CADA MENSAJE · paso 6 del panel
--
-- Hasta acá, `messages.role` tenía tres valores: 'user' (la persona que
-- consulta), 'assistant' (el bot) y 'tool'. Cuando alguien del equipo
-- conteste desde la bandeja, ese mensaje también es del lado del negocio...
-- pero no lo escribió el bot. Sin una forma de distinguirlos, la bandeja
-- mostraría "El bot" abajo de algo que escribió una persona, y dentro de un
-- mes nadie podría saber qué dijo la máquina y qué dijo un humano.
--
-- POR QUÉ UNA COLUMNA Y NO UN VALOR NUEVO EN EL ENUM
--
--   · dice QUIÉN contestó, no sólo que fue una persona. Con más de un
--     usuario en el panel eso pasa a ser necesario, no lindo;
--   · `alter type ... add value` no se puede usar en la misma transacción
--     que lo agrega. Una columna nueva no tiene esa restricción;
--   · el `role` sigue siendo 'assistant', así que el historial que el core
--     le manda al modelo NO cambia. Y es correcto: cuando contesta una
--     persona, el que habla sigue siendo el negocio.
--
-- NULL = lo escribió el bot. Es el caso de todas las filas que ya existen,
-- así que la columna entra nullable y sin backfill.
-- ════════════════════════════════════════════════════════════════════════

alter table public.messages
  add column if not exists autor_id uuid references auth.users (id) on delete set null;

comment on column public.messages.autor_id is
  'Quién lo escribió desde el panel. NULL = lo escribió el bot.';

-- ── que nadie pueda firmar por otro ─────────────────────────────────────
-- La política de insert ya existía, pero no decía nada de `autor_id`: un
-- agent podía insertar un mensaje firmado por un compañero, o sin firmar, y
-- que pareciera del bot. Se reemplaza para exigir la firma propia.
--
-- Esto NO afecta al core: entra con la credencial de servicio, es dueño de
-- las tablas y RLS no se le aplica. Sus mensajes siguen entrando con
-- `autor_id` en NULL, que es justamente lo que significa "lo dijo el bot".
drop policy if exists "owner y agent escriben" on public.messages;

create policy "owner y agent escriben"
  on public.messages for insert
  with check (
    conversation_id in (
      select c.id from public.conversations c
       where public.rol_en(c.tenant_id) in ('owner', 'agent')
    )
    and autor_id = (select auth.uid())
  );
