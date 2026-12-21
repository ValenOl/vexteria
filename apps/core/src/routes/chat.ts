import { CHAT_ERRORS, chatRequestSchema, type ChatErrorBody } from '@vexteria/shared'
import { createTextStreamResponse, generateText, stepCountIs, streamText, toTextStream } from 'ai'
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
import { buildTools } from '../lib/tools/index.js'
import { checkBudget, recordUsage } from '../lib/usage.js'

export const chatRoute = new Hono()

/**
 * Lo que se le contesta a alguien cuyo hilo ya está en manos de una persona.
 *
 * AHORA SÍ PUEDE PROMETER QUE LLEGA POR ACÁ, y no es un detalle de redacción:
 * quien lee esto ACABA de escribir, así que tiene el chat abierto, y desde la
 * decisión Z el widget pregunta cada pocos segundos si alguien le contestó. La
 * respuesta le va a aparecer en esta misma ventana.
 *
 * Decir dónde esperar es lo que evita que se vaya. Un "te responden" a secas
 * deja a la persona sin saber si mirar el mail, el teléfono o la pantalla.
 */
const EN_MANOS_DE_UNA_PERSONA =
  'Tu mensaje ya está con una persona del equipo. Te responde acá mismo, en un rato.'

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
  const { tenant: slug, sessionId, message, origen } = parsed.data

  /* 2. TANDA 1 — tenant+consumo (Supabase) y rate limit (Upstash) EN PARALELO.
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
    getOrCreateConversation(tenant.id, sessionId, origen),
    loadHistory(tenant.id, sessionId),
  ])

  /* 6b. ¿LO ESTÁ ATENDIENDO UNA PERSONA? Entonces el bot se calla.
     ────────────────────────────────────────────────────────────────────────
     Si `estado` es 'humano', alguien del equipo tomó el hilo desde la bandeja.
     Que el bot siga contestando ahí es hablarle arriba a la persona que está
     atendiendo, y confunde al cliente: dos voces distintas en el mismo hilo.

     Acá SÍ se espera el guardado, al revés que abajo. El camino normal deja el
     stream abierto y eso mantiene viva la función, pero acá se devuelve al
     toque: si no se espera, la función puede terminar antes de que el INSERT
     llegue a la base y el mensaje se pierde. Y perderlo es lo peor que puede
     pasar, porque es justo el que la persona necesita leer en la bandeja.

     El aviso NO se guarda como mensaje: no lo dijo nadie, es un acuse. Si se
     guardara, el hilo se llenaría de ruido del bot justo en el momento en que
     alguien lo está leyendo para contestar. */
  if (conversation.estado === 'humano') {
    try {
      await saveMessage({ conversationId: conversation.id, role: 'user', content: message })
    } catch (error) {
      console.error('[chat] no se pudo guardar el mensaje para el humano', {
        slug: tenant.slug,
        error,
      })
    }

    return new Response(EN_MANOS_DE_UNA_PERSONA, {
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    })
  }

  /* El mensaje de la persona se guarda SIN await: no bloquea el arranque del
     modelo. Si falla, se loguea — pero la conversación no se corta por eso. */
  void saveMessage({ conversationId: conversation.id, role: 'user', content: message }).catch(
    (error) => console.error('[chat] no se pudo guardar el mensaje del usuario', error),
  )

  /* El system prompt se arma una vez: es el prefijo fijo de la request y el
     candidato a context caching (§4). Se reusa en el desglose de tokens. */
  const instructions = buildInstructions(tenant)

  /* La cadena arranca con el modelo del tenant si tiene uno propio. */
  const chain = modelChain(tenant.model)

  /* 7a. Tenants CON tools (nivel 3, ej. el bot de vexter.com.ar).
     Camino aparte a propósito. `streamWithFallback` detecta un modelo caído
     mirando el primer fragmento de TEXTO, y acá el primer output puede ser una
     llamada a función: forzarlo ahí regresionaría a los 3 tenants que hoy
     dependen de esa lógica en producción. Se paga con no streamear: el
     calificador responde 2 a 4 oraciones, esperar ~1s no se nota. */
  if (tenant.enabledTools.length > 0) {
    const tools = buildTools(tenant.enabledTools, {
      tenantId: tenant.id,
      tenantSlug: tenant.slug,
      tenantName: tenant.name,
      alertEmail: tenant.alertEmail,
      sessionId,
      isDemo: tenant.isDemo,
    })

    for (const modelId of chain) {
      try {
        const r = await generateText({
          model: chatModel(modelId),
          system: instructions,
          messages: [...history, { role: 'user', content: message }],
          tools,
          // Pasos: el modelo llama la tool, lee el resultado y recién ahí
          // redacta. Con menos de 3 se corta antes de contestar.
          stopWhen: stepCountIs(4),
          maxOutputTokens: 500,
          maxRetries: 0,
          providerOptions: { vertex: { thinkingConfig: { thinkingBudget: 0 } } },
        })

        // Un modelo que no emitió texto es un modelo caído, igual que en
        // `streamWithFallback`. Se prueba el siguiente de la cadena.
        if (!r.text.trim()) {
          console.warn('[chat] el modelo con tools no devolvió texto', {
            slug: tenant.slug,
            modelId,
          })
          continue
        }

        const usage = r.totalUsage ?? r.usage
        const inputTokens = usage.inputTokens ?? 0
        const outputTokens = usage.outputTokens ?? 0
        const cachedInputTokens = usage.inputTokenDetails?.cacheReadTokens ?? 0
        const costUsd = estimateCostUsd({
          model: modelId,
          inputTokens,
          outputTokens,
          cachedInputTokens,
        })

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
            content: r.text,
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
          console.error('[chat] no se pudo registrar el consumo', { slug: tenant.slug, error })
        }

        // Texto plano de una sola parte: el widget lee el body igual que un
        // stream, así que no hay que tocarlo.
        return new Response(r.text, {
          headers: { 'Content-Type': 'text/plain; charset=utf-8' },
        })
      } catch (error) {
        console.error('[chat] el modelo con tools falló', { slug: tenant.slug, modelId, error })
      }
    }

    console.error('[chat] toda la cadena falló en el camino con tools', { slug: tenant.slug })
    return fail(
      CHAT_ERRORS.UPSTREAM_ERROR,
      'No pude responder en este momento. Probá de nuevo en un ratito.',
      503,
    )
  }

  /* 7b. Tenants SIN tools: el camino de siempre, con cadena de respaldo.
     Google devuelve 503 cuando un modelo está saturado; si el primero no
     emite nada, se intenta con el siguiente sin que la persona se entere. */
  const attempt = await streamWithFallback(chain, (modelId) => {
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
