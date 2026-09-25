import { asc, conversations, eq, getDb, messages, sql } from '@vexteria/db'
import type { ModelMessage } from 'ai'

/** Cuántos mensajes previos se le mandan al modelo como contexto. */
const HISTORY_LIMIT = 20

export type EstadoHilo = 'abierta' | 'humano' | 'cerrada'

export interface ResolvedConversation {
  id: string
  isNew: boolean
  /** Si es `humano`, el bot NO tiene que contestar: hay alguien atendiendo. */
  estado: EstadoHilo
}

/**
 * Busca la conversación de esta sesión, o la crea. En UNA sola consulta.
 *
 * `xmax = 0` es el truco de Postgres para distinguir un INSERT real de un
 * UPDATE en un upsert: en una fila recién insertada, xmax vale 0. Sin esto
 * harían falta dos viajes (SELECT y después INSERT o UPDATE).
 *
 * El upsert va contra (tenant_id, session_id), nunca contra session_id solo:
 * el mismo sessionId en dos tenants son dos conversaciones distintas y no se
 * pueden mezclar jamás (AGENTS.md §3).
 *
 * Devuelve también el `estado`, y sale del MISMO `RETURNING`: saber si el hilo
 * lo está atendiendo una persona no cuesta ni una consulta extra ni un
 * milisegundo del camino crítico.
 */
export async function getOrCreateConversation(
  tenantId: string,
  sessionId: string,
  origen?: string,
): Promise<ResolvedConversation> {
  const db = getDb()

  // El origen entra solo en el INSERT. El DO UPDATE toca last_message_at y
  // nada mas, asi que el primer origen queda grabado para siempre: interesa
  // que la trajo, no por donde volvio en el mensaje numero doce.
  const result = await db.execute<{ id: string; estado: EstadoHilo; inserted: boolean }>(sql`
    INSERT INTO ${conversations} (tenant_id, session_id, channel, origen)
    VALUES (${tenantId}, ${sessionId}, 'web', ${origen ?? null})
    ON CONFLICT (tenant_id, session_id)
      DO UPDATE SET
        last_message_at = now(),
        -- Si el hilo estaba cerrado y la persona vuelve a escribir, se
        -- reabre. Sin esto el mensaje entra a un hilo cerrado, la bandeja no
        -- lo muestra entre los abiertos y nadie se entera de que volvió.
        -- Un hilo en 'humano' NO se toca: ya hay alguien atendiéndolo.
        estado = CASE
          WHEN conversations.estado = 'cerrada' THEN 'abierta'::public.estado_hilo
          ELSE conversations.estado
        END
    RETURNING id, estado, (xmax = 0) AS inserted
  `)

  /* postgres-js devuelve el array directo; neon-http devolvía { rows }.
     Ver `packages/db/src/index.ts` (decisión O, 2026-09-21). */
  const row = result[0]
  if (!row) throw new Error('No se pudo crear la conversación')
  return { id: row.id, isNew: row.inserted, estado: row.estado }
}

/**
 * Historial de la sesión, en el formato que espera el AI SDK.
 *
 * Filtra por (tenant_id, session_id) haciendo el JOIN, así que NO necesita el
 * id de la conversación. Eso permite pedir el historial en paralelo con el
 * upsert de arriba en vez de esperarlo.
 */
export async function loadHistory(
  tenantId: string,
  sessionId: string,
): Promise<ModelMessage[]> {
  const db = getDb()
  const rows = await db
    .select({ role: messages.role, content: messages.content })
    .from(messages)
    .innerJoin(conversations, eq(conversations.id, messages.conversationId))
    .where(
      sql`${conversations.tenantId} = ${tenantId} AND ${conversations.sessionId} = ${sessionId}`,
    )
    .orderBy(asc(messages.createdAt))
    .limit(HISTORY_LIMIT)

  return rows
    .filter((r) => r.role === 'user' || r.role === 'assistant')
    .map((r) => ({ role: r.role as 'user' | 'assistant', content: r.content }))
}

export async function saveMessage(params: {
  conversationId: string
  role: 'user' | 'assistant'
  content: string
  tokensIn?: number
  tokensOut?: number
  costUsd?: number
}): Promise<void> {
  const db = getDb()
  await db.insert(messages).values({
    conversationId: params.conversationId,
    role: params.role,
    content: params.content,
    tokensIn: params.tokensIn ?? 0,
    tokensOut: params.tokensOut ?? 0,
    costUsd: (params.costUsd ?? 0).toFixed(6),
  })
}
