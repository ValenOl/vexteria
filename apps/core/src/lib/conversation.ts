import { and, asc, conversations, eq, getDb, isNotNull, messages, sql } from '@vexteria/db'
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
  /* Por dónde escribe. El widget no lo manda y queda en 'web', como siempre. */
  channel: 'web' | 'whatsapp' = 'web',
): Promise<ResolvedConversation> {
  const db = getDb()

  // El origen entra solo en el INSERT. El DO UPDATE toca last_message_at y
  // nada mas, asi que el primer origen queda grabado para siempre: interesa
  // que la trajo, no por donde volvio en el mensaje numero doce.
  const result = await db.execute<{ id: string; estado: EstadoHilo; inserted: boolean }>(sql`
    INSERT INTO ${conversations} (tenant_id, session_id, channel, origen)
    VALUES (${tenantId}, ${sessionId}, CAST(${channel} AS public.channel), ${origen ?? null})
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

/** Un mensaje escrito por una persona desde el panel. */
export interface MensajeDeHumano {
  id: string
  content: string
  creado: string
}

/**
 * LOS MENSAJES QUE ESCRIBIÓ UNA PERSONA DESPUÉS DE CIERTO MOMENTO.
 *
 * Es la mitad de servidor de la entrega: el widget pregunta cada pocos segundos
 * si alguien del negocio le contestó, y esto es lo que le responde.
 *
 * POR QUÉ SÓLO LOS DE `autor_id IS NOT NULL`. Los del bot el widget YA los
 * pintó: los recibió como respuesta a su propio mensaje. Si se devolvieran
 * también, la persona vería cada respuesta del bot DOS veces. Lo único que le
 * falta al widget es lo que escribió un humano, que llegó por otro camino.
 *
 * `desde` es exclusivo (`>`): el widget guarda la marca del último que vio y la
 * manda de vuelta, así nunca repite ni se saltea uno.
 *
 * El `limit` es un techo, no una ventana: si alguien escribió 30 mensajes de
 * corrido, se traen 20 y el resto viene en la próxima vuelta, porque `desde`
 * avanza. Está para que una consulta no pueda devolver una conversación entera.
 */
export async function mensajesDeHumanoDesde(
  tenantId: string,
  sessionId: string,
  /* ISO 8601, NO un `Date`. Drizzle no sabe mapear un Date dentro de un
     template `sql` y revienta con «The "string" argument must be of type
     string ... Received an instance of Date». Con el ISO y un cast explícito
     a timestamptz, Postgres hace la conversión y no hay ambigüedad. */
  desdeIso: string,
): Promise<MensajeDeHumano[]> {
  const db = getDb()
  const rows = await db
    .select({
      id: messages.id,
      content: messages.content,
      /* LA MARCA LA ARMA LA BASE, RECORTADA A MILISEGUNDOS, y no es un capricho
         de formato: es el arreglo de un bug real.

         Postgres guarda `created_at` con MICROsegundos (.580123) y un `Date`
         de JavaScript solo llega a MILIsegundos (.580). Devolviendo el Date, el
         widget mandaba .580 de vuelta y la base comparaba `.580123 > .580`, que
         es verdadero: **el mismo mensaje salia en cada vuelta, para siempre**.
         En el chat se veia la misma respuesta repitiendose cada 6 segundos.

         Recortando acá y comparando abajo contra lo mismo, los dos lados hablan
         la misma precisión y un mensaje entregado no vuelve nunca. */
      creado: sql<string>`to_char(date_trunc('milliseconds', ${messages.createdAt}) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`,
    })
    .from(messages)
    .innerJoin(conversations, eq(conversations.id, messages.conversationId))
    /* CON OPERADORES DE DRIZZLE Y NO CON UN TEMPLATE `sql`, a diferencia de
       `loadHistory` de arriba. No es estilo: un `Date` metido en un template
       de Drizzle revienta con «The "string" argument must be of type string
       ... Received an instance of Date», porque no lo mapea al tipo de la
       columna. Los operadores sí saben que `created_at` es timestamptz.
       (Ojo: el mismo Date en un template crudo de postgres-js anda bien. Es
       la capa de Drizzle la que no convierte.) */
    .where(
      and(
        eq(conversations.tenantId, tenantId),
        eq(conversations.sessionId, sessionId),
        isNotNull(messages.autorId),
        /* Contra el valor RECORTADO, igual que el que se devuelve arriba. Si
           acá se comparara `created_at` crudo, los microsegundos harían que el
           último mensaje entregado vuelva a entrar en la próxima vuelta. */
        sql`date_trunc('milliseconds', ${messages.createdAt}) > ${desdeIso}::timestamptz`,
      ),
    )
    .orderBy(asc(messages.createdAt))
    .limit(20)

  return rows
}

/**
 * MARCA LA CONVERSACIÓN PARA QUE LA ATIENDA UNA PERSONA.
 *
 * Es lo único que hace falta para que el bot se calle: el paso 6b de
 * `routes/chat.ts` mira `estado` antes de generar. De acá en adelante, en ESTA
 * conversación, el bot no vuelve a contestar hasta que alguien la cierre o la
 * reabra desde el panel.
 *
 * `asignado_a` queda en NULL a propósito: el hilo está esperando, pero todavía
 * no lo tomó nadie. Se asigna solo cuando una persona contesta.
 *
 * DEVUELVE SI YA ESTABA DERIVADA, y eso importa: el `where` excluye las que ya
 * están en `humano`, así que si no toca ninguna fila es porque ya lo estaba. Sin
 * esto, una persona insistiendo generaría un mail de aviso por cada mensaje.
 */
export async function marcarParaHumano(
  tenantId: string,
  sessionId: string,
): Promise<{ yaEstaba: boolean }> {
  const db = getDb()
  const filas = await db.execute<{ id: string }>(sql`
    UPDATE ${conversations}
       SET estado = 'humano'
     WHERE tenant_id = ${tenantId}
       AND session_id = ${sessionId}
       AND estado <> 'humano'
    RETURNING id
  `)
  return { yaEstaba: filas.length === 0 }
}
