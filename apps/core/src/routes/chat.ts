import { CHAT_ERRORS, chatRequestSchema, type ChatErrorBody } from '@vexteria/shared'
import { createTextStreamResponse, streamText, toTextStream } from 'ai'
import { Hono } from 'hono'
import { env } from '../env.js'
import {
  getOrCreateConversation,
  loadHistory,
  saveMessage,
} from '../lib/conversation.js'
import { chatModel, estimateCostUsd, modelChain } from '../lib/llm.js'
import { streamWithFallback } from '../lib/resilient.js'
import { buildInstructions } from '../lib/prompt.js'
import { checkRateLimit, clientIp } from '../lib/ratelimit.js'
import { findActiveTenantWithUsage, isOriginAllowed } from '../lib/tenant.js'
import { logTokenBreakdown } from '../lib/token-report.js'
import { checkBudget, recordUsage } from '../lib/usage.js'

export const chatRoute = new Hono()

/** Errores hacia afuera: código para el widget, mensaje ya redactado para la persona. */
function fail(code: ChatErrorBody['error'], message: string, status: 400 | 403 | 404 | 429 | 503) {
  return Response.json({ error: code, message } satisfies ChatErrorBody, { status })
}

chatRoute.post('/', async (c) => {
  /* 1. Validar la entrada. Viene de internet abierto: no se confía en nada. */
  const parsed = chatRequestSchema.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) {
    return fail(CHAT_ERRORS.INVALID_REQUEST, 'No pude leer tu mensaje.', 400)
  }
  const { tenant: slug, sessionId, message } = parsed.data

  /* 2. TANDA 1 — tenant+consumo (Neon) y rate limit (Upstash) EN PARALELO.
     Son servicios distintos y ninguno depende del otro: esperarlos en serie
     era regalar cientos de milisegundos en el camino crítico. */
  const [found, rl] = await Promise.all([
    findActiveTenantWithUsage(slug),
    checkRateLimit(slug, clientIp((n) => c.req.header(n))),
  ])

  if (!found) {
    return fail(CHAT_ERRORS.TENANT_NOT_FOUND, 'Este asistente no está disponible.', 404)
  }
  const { tenant, usage } = found

  /* 3. ¿Este dominio puede usar el widget de este tenant? */
  if (!isOriginAllowed(tenant, c.req.header('origin') ?? null)) {
    return fail(CHAT_ERRORS.ORIGIN_NOT_ALLOWED, 'Este asistente no está disponible acá.', 403)
  }

  /* 4. Rate limit (§5) — ya resuelto arriba, acá solo se decide */
  if (!rl.success) {
    return fail(
      CHAT_ERRORS.RATE_LIMITED,
      'Estás yendo muy rápido. Esperá un momento y seguimos.',
      429,
    )
  }

  /* 5. Circuit breaker de presupuesto (§5) — función pura, sin ir a la base */
  const budget = checkBudget(tenant, usage)
  if (!budget.allowed) {
    return fail(
      CHAT_ERRORS.BUDGET_EXCEEDED,
      'El asistente alcanzó su límite por hoy. Volvé mañana.',
      503,
    )
  }

  /* 6. TANDA 2 — conversación e historial EN PARALELO.
     `loadHistory` filtra por (tenant_id, session_id) con un JOIN, así que no
     necesita esperar el id que devuelve el upsert. */
  const [conversation, history] = await Promise.all([
    getOrCreateConversation(tenant.id, sessionId),
    loadHistory(tenant.id, sessionId),
  ])

  /* El mensaje de la persona se guarda SIN await: no bloquea el arranque del
     modelo. Si falla, se loguea — pero la conversación no se corta por eso. */
  void saveMessage({ conversationId: conversation.id, role: 'user', content: message }).catch(
    (error) => console.error('[chat] no se pudo guardar el mensaje del usuario', error),
  )

  /* El system prompt se arma una vez: es el prefijo fijo de la request y el
     candidato a context caching (§4). Se reusa en el desglose de tokens. */
  const instructions = buildInstructions(tenant)

  /* 7. Al modelo, con cadena de respaldo.
     Google devuelve 503 cuando un modelo está saturado; si el primero no
     emite nada, se intenta con el siguiente sin que la persona se entere. */
  const attempt = await streamWithFallback(modelChain(), (modelId) => {
    const result = streamText({
      model: chatModel(modelId),
      instructions,
      messages: [...history, { role: 'user', content: message }],

      // Gemini 2.5 razona antes de responder, y esos "thinking tokens" se cobran
      // como salida ($2.50/1M — el lado caro). Un bot de FAQ no los necesita:
      // la respuesta ya está en el system prompt. `thinkingBudget: 0` apaga el
      // razonamiento en 2.5-flash (el lite ya viene apagado de fábrica).
      // La key es `vertex`, no `google`: es otro provider (ver lib/llm.ts).
      providerOptions: {
        vertex: { thinkingConfig: { thinkingBudget: 0 } },
      },

      // `maxRetries: 0` a propósito: reintentar el MISMO modelo no sirve de nada
      // cuando el error es cuota agotada (429) — la cuota no se repone en 2
      // segundos. La resiliencia la da la cadena de modelos, no el reintento.
      // Con 2 reintentos por modelo, un fallo total tardaba 45s en avisar.
      timeout: { firstChunkMs: 8_000, totalMs: 30_000 },
      maxRetries: 0,

      onError({ error }) {
        console.error('[chat] error del modelo', { slug: tenant.slug, modelId, error })
      },

      // Se dispara cuando la respuesta terminó, ya con los tokens REALES.
      // Nunca estimamos el consumo: lo medimos.
      async onEnd(event) {
        const inputTokens = event.usage.inputTokens ?? 0
        const outputTokens = event.usage.outputTokens ?? 0
        const cachedInputTokens = event.usage.inputTokenDetails?.cacheReadTokens ?? 0

        // El costo se calcula con el modelo que REALMENTE respondió, no con el
        // configurado: si entró el respaldo, tiene otro precio.
        const costUsd = estimateCostUsd({
          model: modelId,
          inputTokens,
          outputTokens,
          cachedInputTokens,
        })

        // Medición para la decisión de context caching (§4). Es un log, no se
        // guarda. Sacar cuando el caching esté resuelto.
        logTokenBreakdown({
          slug: tenant.slug,
          model: modelId,
          instructions,
          history,
          message,
          inputTokens,
          outputTokens,
          cacheReadTokens: cachedInputTokens,
        })

        try {
          await saveMessage({
            conversationId: conversation.id,
            role: 'assistant',
            content: event.text,
            tokensIn: inputTokens,
            tokensOut: outputTokens,
            costUsd,
          })
          await recordUsage({
            tenant,
            isNewConversation: conversation.isNew,
            tokensIn: inputTokens,
            tokensOut: outputTokens,
            costUsd,
          })
        } catch (error) {
          // Si falla el registro, la persona ya recibió su respuesta: no se
          // rompe la conversación por un problema de contabilidad. Pero se loguea
          // fuerte, porque sin esto el circuit breaker queda ciego.
          console.error('[chat] no se pudo registrar el consumo', { slug: tenant.slug, error })
        }
      },
    })

    return toTextStream({ stream: result.stream })
  })

  if (!attempt) {
    console.error('[chat] toda la cadena de modelos falló', { slug: tenant.slug })
    return fail(
      CHAT_ERRORS.UPSTREAM_ERROR,
      'No pude responder en este momento. Probá de nuevo en un ratito.',
      503,
    )
  }

  return createTextStreamResponse({ stream: attempt.stream })
})
