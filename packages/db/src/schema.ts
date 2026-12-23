import {
  bigint,
  boolean,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  vector,
} from 'drizzle-orm/pg-core'

/**
 * Esquema multi-tenant de Vexter IA.
 *
 * REGLA DE ORO (AGENTS.md §3): toda query sobre datos de negocio filtra por
 * `tenant_id`. Olvidarlo no es un bug de UX — es filtrar los datos de un
 * cliente a otro. Todas las FK van con onDelete: 'cascade' para que dar de
 * baja un tenant no deje huérfanos dando vueltas.
 *
 * ════════════════════════════════════════════════════════════════════════
 * ⚠️ LAS MIGRACIONES LAS MANDA `supabase/migrations`, NO DRIZZLE
 * (decisión del 2026-09-25)
 *
 * Este archivo ya NO genera migraciones. Es la declaración de tipos con la
 * que el core consulta, y nada más. **NO corras `pnpm db:generate` ni
 * `pnpm db:migrate`.**
 *
 * POR QUÉ. Conviven dos sistemas apuntando a la MISMA base: las 5
 * migraciones de `packages/db/migrations` y las de `supabase/migrations`.
 * Desde que empezó el panel, todo el DDL nuevo (`profiles`,
 * `tenant_members`, `estado`, `asignado_a`, RLS, `autor_id`) lo creó
 * Supabase, porque es el único de los dos que sabe expresar row level
 * security y referenciar `auth.users`. Drizzle nunca se enteró.
 *
 * Si alguien corre `db:generate` ahora, Drizzle compara este archivo contra
 * SU propio snapshot (que no tiene nada de eso) y emite un ALTER TABLE para
 * crear columnas QUE YA EXISTEN. Aplicarlo rompe la base.
 *
 * LA REGLA, entonces:
 *   · DDL nuevo → un archivo en `supabase/migrations`, se aplica con
 *     `pnpm sb:push`;
 *   · después se declara ACÁ a mano, para que el core tenga los tipos.
 *
 * Las columnas declaradas a mano van SIN `.references()` cuando apuntan a
 * `auth.users`: la foreign key existe en la base, pero Drizzle no conoce el
 * esquema `auth` y trataría de crearla.
 * ════════════════════════════════════════════════════════════════════════
 */

export const planEnum = pgEnum('plan', ['starter', 'pro', 'business'])
export const tenantStatusEnum = pgEnum('tenant_status', ['active', 'disabled'])
export const messageRoleEnum = pgEnum('message_role', ['user', 'assistant', 'tool'])
export const channelEnum = pgEnum('channel', ['web', 'whatsapp'])
/** El estado del hilo en la bandeja. Lo creó `supabase/migrations`, no Drizzle. */
export const estadoHiloEnum = pgEnum('estado_hilo', ['abierta', 'humano', 'cerrada'])

/* ─────────────────────────────── tenants ─────────────────────────────── */

export const tenants = pgTable(
  'tenants',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    /** Identificador público, ej. "demo-odonto-delvalle". Viaja en cada request. */
    slug: text('slug').notNull(),
    name: text('name').notNull(),
    plan: planEnum('plan').notNull().default('starter'),
    status: tenantStatusEnum('status').notNull().default('active'),

    /** Dominios autorizados a embeber el widget. Array vacío = cualquiera (solo demos). */
    allowedOrigins: text('allowed_origins').array().notNull().default([]),

    /** Instrucciones del asistente. Blindado por rubro (§5): responde solo de este negocio. */
    systemPrompt: text('system_prompt').notNull(),

    /**
     * Tools que este tenant puede usar, por nombre. Vacío = bot informativo
     * (nivel 1), que es lo que son las 3 demos. Con algo adentro, el core toma
     * la rama de tool calling.
     */
    enabledTools: text('enabled_tools').array().notNull().default([]),

    /**
     * Modelo para ESTE tenant. `null` = se usa `VEXTER_MODEL` del entorno.
     *
     * Existe por una razón medida, no por gusto: `gemini-2.5-flash-lite` NO
     * llama las tools de forma confiable (en el banco de pruebas alucinaba el
     * link en vez de invocar `agendar_llamada`). Y la cadena de respaldo no
     * salva eso, porque el lite no falla: contesta igual, solo que mal. El
     * tenant que usa tools necesita poder pedir `gemini-2.5-flash`.
     */
    model: text('model'),

    /* Config visible del widget (TenantPublicConfig en @vexteria/shared) */
    greeting: text('greeting').notNull(),
    suggestions: jsonb('suggestions').$type<string[]>().notNull().default([]),
    accentColor: text('accent_color').notNull().default('#4f46e5'),
    /** true → el widget muestra el cartel "Demo". Regla de honestidad, §7. */
    isDemo: boolean('is_demo').notNull().default(false),

    /**
     * A qué mail se le avisa cuando entra un pedido de turno de ESTE tenant.
     *
     * Existe porque un pedido de turno es del negocio, no de Vexter: el aviso
     * de un turno del Consultorio Del Valle tiene que llegarle al consultorio.
     * `null` = se usa `ALERT_EMAIL_TO` del entorno, que es la casilla interna.
     * Las 3 demos quedan en `null` a propósito: son negocios inventados y no
     * hay a quién avisarle, así que el pedido cae en la casilla de Valentín y
     * ahí se ve que la demo funcionó de punta a punta.
     */
    alertEmail: text('alert_email'),

    /**
     * El número de WhatsApp por el que atiende este negocio: el
     * `phone_number_id` que da Meta (NO el número de teléfono). Lo usa la
     * ruta `/v1/whatsapp/webhook` para saber de quién es cada mensaje.
     * `null` = este negocio no atiende por WhatsApp.
     *
     * NO es único a propósito: el número de demos de Vexter atiende varias
     * demos a la vez, y se elige cuál con `whatsappKeyword`.
     */
    whatsappPhoneNumberId: text('whatsapp_phone_number_id'),
    /**
     * Sólo cuando varios negocios comparten número (las demos). La palabra que
     * elige este negocio, ej. "cabañas". Se compara sin tildes ni mayúsculas.
     */
    whatsappKeyword: text('whatsapp_keyword'),

    /* Circuit breaker de presupuesto (§5). Se evalúa contra usageDaily. */
    dailyConversationCap: integer('daily_conversation_cap').notNull().default(300),
    dailyCostCapUsd: numeric('daily_cost_cap_usd', { precision: 10, scale: 4 })
      .notNull()
      .default('1.0000'),

    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('tenants_slug_idx').on(t.slug)],
)

/* ──────────────────────────── knowledge_docs ─────────────────────────── */

/**
 * Base de conocimiento para RAG (nivel 2 del producto, §4).
 * 768 dimensiones = text-embedding-004 de Google.
 */
export const knowledgeDocs = pgTable(
  'knowledge_docs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    content: text('content').notNull(),
    embedding: vector('embedding', { dimensions: 768 }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('knowledge_docs_tenant_idx').on(t.tenantId),
    // HNSW + cosine: el índice que hace que la búsqueda vectorial no escanee toda la tabla.
    index('knowledge_docs_embedding_idx').using(
      'hnsw',
      t.embedding.op('vector_cosine_ops'),
    ),
  ],
)

/* ───────────────────────────── conversations ─────────────────────────── */

export const conversations = pgTable(
  'conversations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    /** Generado por el widget y guardado en localStorage: sobrevive al refresh. */
    sessionId: uuid('session_id').notNull(),
    channel: channelEnum('channel').notNull().default('web'),
    /**
     * El estado en la bandeja. Lo mira el core ANTES de contestar: si está en
     * `humano`, el bot se calla y deja que conteste una persona.
     */
    estado: estadoHiloEnum('estado').notNull().default('abierta'),
    /**
     * A quién se le asignó el hilo. Apunta a `auth.users`, que es de Supabase y
     * Drizzle no conoce, así que va SIN `.references()` a propósito: la foreign
     * key existe en la base, declarada por `supabase/migrations`.
     */
    asignadoA: uuid('asignado_a'),
    /**
     * De dónde llegó la persona: `utm_source` del link si viene, si no el
     * dominio que la mandó, si no `directo`.
     *
     * Se escribe SOLO al crear la conversación y nunca se pisa: el upsert de
     * `getOrCreateConversation` toca `last_message_at` y nada más. Interesa el
     * primer origen, el que la trajo, no por dónde volvió después.
     *
     * Nullable a propósito: las conversaciones anteriores a este campo no lo
     * tienen y no hay forma de inventarlo.
     */
    origen: text('origen'),
    startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
    lastMessageAt: timestamp('last_message_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    // Una conversación por sesión y por tenant. El mismo sessionId en dos
    // tenants distintos son dos conversaciones distintas — nunca se mezclan.
    uniqueIndex('conversations_tenant_session_idx').on(t.tenantId, t.sessionId),
  ],
)

/* ─────────────────────────────── messages ────────────────────────────── */

export const messages = pgTable(
  'messages',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    conversationId: uuid('conversation_id')
      .notNull()
      .references(() => conversations.id, { onDelete: 'cascade' }),
    role: messageRoleEnum('role').notNull(),
    content: text('content').notNull(),
    /**
     * Quién lo escribió desde el panel. **NULL = lo escribió el bot**, que es el
     * caso de todo lo que guarda el core.
     *
     * Existe porque un mensaje que contesta una persona también es `role:
     * 'assistant'` (el que habla es el negocio), y sin esto la bandeja mostraría
     * "El bot" abajo de algo que escribió un humano.
     *
     * Sin `.references()` por lo mismo que `conversations.asignadoA`.
     */
    autorId: uuid('autor_id'),
    tokensIn: integer('tokens_in').notNull().default(0),
    tokensOut: integer('tokens_out').notNull().default(0),
    /** 6 decimales: una conversación cuesta ~0.004400 USD. Con menos, redondeás a cero. */
    costUsd: numeric('cost_usd', { precision: 12, scale: 6 }).notNull().default('0'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('messages_conversation_idx').on(t.conversationId, t.createdAt)],
)

/* ────────────────────────────── usage_daily ──────────────────────────── */

/**
 * La tabla de doble propósito (AGENTS.md §3):
 *   1. Es el circuit breaker de §5 — corta al tenant que se pasó de la cuota.
 *   2. Es el panel de métricas del plan Pro — "tu bot atendió 340 consultas".
 *
 * Se actualiza con UPSERT (ON CONFLICT DO UPDATE) después de cada respuesta.
 */
export const usageDaily = pgTable(
  'usage_daily',
  {
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    day: date('day').notNull(),
    conversations: integer('conversations').notNull().default(0),
    messages: integer('messages').notNull().default(0),
    tokensIn: bigint('tokens_in', { mode: 'number' }).notNull().default(0),
    tokensOut: bigint('tokens_out', { mode: 'number' }).notNull().default(0),
    costUsd: numeric('cost_usd', { precision: 12, scale: 6 }).notNull().default('0'),
    /* Cuándo se avisó por mail que este tenant tocó el techo hoy (§5).
       NULL = todavía no se avisó. Se reclama con un UPDATE atómico para que
       el aviso salga UNA sola vez por día por más requests que lleguen. */
    capAlertedAt: timestamp('cap_alerted_at', { withTimezone: true }),
  },
  (t) => [primaryKey({ columns: [t.tenantId, t.day] })],
)

/* ─────────────────────────────── leads ──────────────────────────────── */

/**
 * Leads que capturó el bot calificador de vexteria.com (§"Fase 3").
 *
 * La tool `agendar_llamada` escribe acá ANTES de devolverle el link de reserva
 * al modelo. Así el lead queda guardado aunque la persona nunca reserve, que es
 * la mitad de los casos y la mitad que más duele perder.
 *
 * El unique (tenant_id, session_id) hace el upsert idempotente: si la misma
 * conversación llama la tool dos veces, se actualizan los datos pero NO sale un
 * segundo mail.
 */
export const leads = pgTable(
  'leads',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    /** El mismo sessionId del widget, para poder cruzarlo con la conversación. */
    sessionId: text('session_id').notNull(),

    rubro: text('rubro').notNull(),
    volumenConsultas: text('volumen_consultas').notNull(),
    tieneWeb: boolean('tiene_web').notNull(),
    nombre: text('nombre').notNull(),
    contacto: text('contacto').notNull(),
    notas: text('notas'),

    /** caliente | tibio | frio. Lo calcula `scoreLead`, es orientativo. */
    scoring: text('scoring').notNull(),

    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('leads_tenant_session_idx').on(t.tenantId, t.sessionId)],
)

/* ────────────────────────────── pedidos ─────────────────────────────── */

/**
 * Pedidos de turno que toma el asistente de un tenant.
 *
 * POR QUÉ UNA TABLA APARTE Y NO `leads`. Son dos hechos de negocio distintos,
 * y se nota en las columnas: `leads` guarda `rubro`, `volumen_consultas`,
 * `tiene_web` y `scoring`, todos NOT NULL y todos preguntas del bot calificador
 * de Vexter ("¿de qué es tu negocio?"). Un paciente que pide una limpieza no
 * tiene rubro ni volumen de consultas, y meterlo ahí obligaría a inventar
 * valores de relleno o a aflojar cuatro NOT NULL que hoy protegen datos reales.
 * Un pedido, en cambio, necesita lo que `leads` no tiene: qué servicio quiere y
 * para cuándo. Compartir tabla sería compartir la forma equivocada.
 *
 * REGLA DEL PRODUCTO: acá NO hay turno confirmado. Esto es el pedido; el
 * negocio confirma después. Por eso no hay columna de fecha ni de estado
 * "agendado": `preferencia` es texto libre porque es lo que la persona dijo
 * ("el martes a la mañana"), no un slot de una agenda que no tenemos.
 *
 * El unique (tenant_id, session_id) hace el upsert idempotente, igual que en
 * `leads`: si la conversación llama la tool dos veces, se corrigen los datos
 * pero NO sale un segundo aviso.
 */
export const pedidos = pgTable(
  'pedidos',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    /** El mismo sessionId del widget, para cruzarlo con la conversación. */
    sessionId: text('session_id').notNull(),

    nombre: text('nombre').notNull(),
    /** Teléfono o mail, tal cual lo escribió. El negocio llama por acá. */
    contacto: text('contacto').notNull(),
    /** Qué pidió: "limpieza", "clase de prueba de funcional", "ver el NOR-133". */
    servicio: text('servicio').notNull(),
    /** Cuándo le viene bien, en sus palabras: "el martes a la mañana". */
    preferencia: text('preferencia').notNull(),
    notas: text('notas'),

    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('pedidos_tenant_session_idx').on(t.tenantId, t.sessionId)],
)

export type Tenant = typeof tenants.$inferSelect
export type Lead = typeof leads.$inferSelect
export type Pedido = typeof pedidos.$inferSelect
export type Conversation = typeof conversations.$inferSelect
export type Message = typeof messages.$inferSelect
export type KnowledgeDoc = typeof knowledgeDocs.$inferSelect
