-- ════════════════════════════════════════════════════════════════════════
-- WHATSAPP · el número por el que atiende cada negocio
--
-- El core recibe los mensajes de WhatsApp en /v1/whatsapp/webhook. Meta manda
-- el `phone_number_id` del número que recibió el mensaje, y con eso se busca
-- de qué negocio es.
--
-- NO es único: el número de demos de Vexter atiende varias demos a la vez, y
-- `whatsapp_keyword` elige cuál ("cabañas", "consultorio", ...).
--
-- No toca datos: dos columnas nuevas, vacías. Ningún negocio cambia hasta que
-- se le cargue un número.
-- ════════════════════════════════════════════════════════════════════════

alter table public.tenants
  add column if not exists whatsapp_phone_number_id text,
  add column if not exists whatsapp_keyword         text;

create index if not exists tenants_whatsapp_phone_idx
  on public.tenants (whatsapp_phone_number_id)
  where whatsapp_phone_number_id is not null;

comment on column public.tenants.whatsapp_phone_number_id is
  'phone_number_id de Meta (no el teléfono). NULL = no atiende por WhatsApp.';
comment on column public.tenants.whatsapp_keyword is
  'Palabra que elige este negocio cuando varios comparten número (demos).';
