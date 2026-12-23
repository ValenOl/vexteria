import { generateText, stepCountIs } from 'ai'
import { Hono } from 'hono'
import { env } from '../env.js'
import {
  getOrCreateConversation,
  loadHistory,
  marcarParaHumano,
  saveMessage,
} from '../lib/conversation.js'
import { chatModel, estimateCostUsd, modelChain } from '../lib/llm.js'
import { buildInstructions } from '../lib/prompt.js'
import { checkRateLimit } from '../lib/ratelimit.js'
import { findActiveTenantWithUsage } from '../lib/tenant.js'
import { buildTools } from '../lib/tools/index.js'
import { checkBudget, recordUsage } from '../lib/usage.js'
import {
  elegirNegocio,
  firmaValida,
  mandarTexto,
  marcarLeidoYEscribiendo,
  primeraVez,
  sessionIdWhatsapp,
  textoDe,
  textoMenu,
  type MensajeEntrante,
  type WebhookPayload,
} from '../lib/whatsapp.js'

/**
 * /v1/whatsapp/webhook — LA PUERTA DE WHATSAPP.
 *
 * Meta llama acá cada vez que un cliente le escribe al número de un negocio, y
 * también cuando el DUEÑO escribe desde su app de WhatsApp Business en ese
 * mismo número (coexistencia). El core contesta con el MISMO negocio, prompt y
 * tools que el widget: WhatsApp es otro canal, no otro producto.
 *
 * LA REGLA QUE MANDA: el dueño tiene la última palabra.
 *   · Si el bot deriva (tool `derivar_a_humano`), el hilo pasa a `humano` y el
 *     bot se calla. El dueño ve el chat en su app con todo lo hablado.
 *   · Si el dueño escribe en un chat por su cuenta, también pasa a `humano`.
 *   · El bot vuelve a contestar ahí cuando alguien cierra o reabre el hilo
 *     desde el panel (igual que en la web).
 *
 * Configuración y pasos en Meta: docs/whatsapp.md.
 */
export const whatsappRoute = new Hono()

/** Lo que se le contesta a quien manda un audio, una foto o un sticker. */
const SOLO_TEXTO =
  'Por ahora solo puedo leer mensajes de texto. ¿Me lo escribís así te ayudo?'

/* ───────────────────── GET: Meta comprueba que somos nosotros ───────────────────── */

/**
 * Al configurar el webhook, Meta hace un GET con `hub.verify_token` (el que
 * inventaste y cargaste en los dos lados) y espera que le devolvamos
 * `hub.challenge` tal cual. Si el token no coincide, 403.
 */
whatsappRoute.get('/', (c) => {
  if (!env.WHATSAPP_VERIFY_TOKEN) return c.text('WhatsApp no está configurado', 503)
  const modo = c.req.query('hub.mode')
  const token = c.req.query('hub.verify_token')
  const desafio = c.req.query('hub.challenge')
  if (modo === 'subscribe' && token === env.WHATSAPP_VERIFY_TOKEN && desafio) {
    return c.text(desafio, 200)
  }
  return c.text('Token inválido', 403)
})

/* ───────────────────────── POST: llegan mensajes ───────────────────────── */

whatsappRoute.post('/', async (c) => {
  if (!env.WHATSAPP_APP_SECRET || !env.WHATSAPP_ACCESS_TOKEN) {
    return c.text('WhatsApp no está configurado', 503)
  }

  /* 1. La firma, sobre el cuerpo CRUDO (ver `firmaValida`). Sin firma válida
        no se toca la base ni el modelo. */
  const cuerpo = await c.req.text()
  if (!firmaValida(cuerpo, c.req.header('x-hub-signature-256'), env.WHATSAPP_APP_SECRET)) {
    return c.text('Firma inválida', 401)
  }

  let payload: WebhookPayload
  try {
    payload = JSON.parse(cuerpo) as WebhookPayload
  } catch {
    return c.text('JSON inválido', 400)
  }

  /* 2. Se procesa ANTES de contestar 200. En Vercel la función se congela al
        responder, así que "contestar rápido y seguir en segundo plano" pierde
        mensajes. El modelo tarda 1 a 4 s, bien adentro de lo que Meta espera.

        Pase lo que pase adentro, se contesta 200: si Meta ve un error, reintenta,
        y un error nuestro (el modelo caído, por ejemplo) no se arregla
        reintentando. Los duplicados los frena `primeraVez`. */
  for (const entrada of payload.entry ?? []) {
    for (const cambio of entrada.changes ?? []) {
      const valor = cambio.value
      const phoneNumberId = valor?.metadata?.phone_number_id
      if (!valor || !phoneNumberId) continue

      for (const eco of valor.message_echoes ?? []) {
        await procesar(() => procesarEcoDelDueno(phoneNumberId, eco))
      }
      for (const m of valor.messages ?? []) {
        const nombre = valor.contacts?.find((x) => x.wa_id === m.from)?.profile?.name
        await procesar(() => procesarMensaje(phoneNumberId, m, nombre))
      }
      // `statuses` (enviado, entregado, leído) se ignora a propósito por ahora.
    }
  }

  return c.text('ok', 200)
})

async function procesar(fn: () => Promise<void>): Promise<void> {
  try {
    await fn()
  } catch (error) {
    console.error('[whatsapp] error procesando un mensaje', error)
  }
}

/* ───────────────────── el dueño escribió desde su app ───────────────────── */

/**
 * COEXISTENCIA. El dueño le escribió a un cliente desde la app de WhatsApp
 * Business. Eso significa que tomó el chat: el hilo pasa a `humano` y el bot
 * no vuelve a meterse ahí. Se guarda lo que escribió para que, si el bot
 * retoma más tarde, sepa qué se habló.
 *
 * Se guarda como `assistant` (habla el negocio) con `autor_id` vacío, porque el
 * dueño no tiene usuario del panel en este camino. En la bandeja va a figurar
 * como respuesta del negocio.
 */
async function procesarEcoDelDueno(phoneNumberId: string, eco: MensajeEntrante): Promise<void> {
  const cliente = eco.to
  if (!cliente || !(await primeraVez(eco.id))) return

  const sessionId = sessionIdWhatsapp(phoneNumberId, cliente)
  const eleccion = await elegirNegocio(phoneNumberId, sessionId, '')
  if (eleccion.tipo !== 'negocio') return
  const { tenant } = eleccion

  const conversacion = await getOrCreateConversation(tenant.id, sessionId, 'whatsapp-dueno', 'whatsapp')
  await marcarParaHumano(tenant.id, sessionId)

  const texto = textoDe(eco)
  if (texto) {
    await saveMessage({ conversationId: conversacion.id, role: 'assistant', content: texto })
  }
}

/* ─────────────────────────── escribió un cliente ─────────────────────────── */

async function procesarMensaje(
  phoneNumberId: string,
  m: MensajeEntrante,
  nombre: string | undefined,
): Promise<void> {
  const waId = m.from
  if (!waId || !(await primeraVez(m.id))) return

  const sessionId = sessionIdWhatsapp(phoneNumberId, waId)
  const texto = textoDe(m)

  /* De qué negocio es. Con un audio no hay texto para elegir demo: se usa la
     última con la que habló, o el menú. */
  const eleccion = await elegirNegocio(phoneNumberId, sessionId, texto ?? '')
  if (eleccion.tipo === 'ninguno') {
    console.warn('[whatsapp] llegó un mensaje a un número sin negocio cargado', { phoneNumberId })
    return
  }
  if (eleccion.tipo === 'menu') {
    await mandarTexto(phoneNumberId, waId, textoMenu(eleccion.opciones))
    return
  }

  /* Se vuelve a buscar con el consumo del día, para el tope de gasto (§5). */
  const found = await findActiveTenantWithUsage(eleccion.tenant.slug)
  if (!found) return
  const { tenant, usage } = found

  /* Límite de mensajes por cliente: el mismo cupo que el widget, con el número
     en lugar de la IP. Si se pasa, no se le contesta: decirle "estás yendo muy
     rápido" a cada mensaje sería justamente seguir gastando. */
  const rl = await checkRateLimit(tenant.slug, `wa:${waId}`)
  if (!rl.success) {
    console.warn('[whatsapp] límite de mensajes', { slug: tenant.slug })
    return
  }

  const conversacion = await getOrCreateConversation(tenant.id, sessionId, 'whatsapp', 'whatsapp')

  /* Lo atiende una persona: se guarda el mensaje para la bandeja y el bot se
     calla. El dueño lo ve igual en su app. */
  if (conversacion.estado === 'humano') {
    await saveMessage({
      conversationId: conversacion.id,
      role: 'user',
      content: texto ?? `[${m.type}]`,
    })
    return
  }

  if (!texto) {
    await mandarTexto(phoneNumberId, waId, SOLO_TEXTO)
    return
  }

  if (!checkBudget(tenant, usage).allowed) {
    /* Se pasó del tope del día. Mejor derivar que dejar al cliente sin
       respuesta: el dueño lo ve en su app y contesta él. */
    await marcarParaHumano(tenant.id, sessionId)
    await saveMessage({ conversationId: conversacion.id, role: 'user', content: texto })
    console.warn('[whatsapp] tope de gasto alcanzado, queda para una persona', { slug: tenant.slug })
    return
  }

  void marcarLeidoYEscribiendo(phoneNumberId, m.id)

  const history = await loadHistory(tenant.id, sessionId)
  await saveMessage({ conversationId: conversacion.id, role: 'user', content: texto })

  const instructions = buildInstructions(tenant, { canal: 'whatsapp', telefono: waId })
  const tools =
    tenant.enabledTools.length > 0
      ? buildTools(tenant.enabledTools, {
          tenantId: tenant.id,
          tenantSlug: tenant.slug,
          tenantName: tenant.name,
          alertEmail: tenant.alertEmail,
          sessionId,
          isDemo: tenant.isDemo,
        })
      : undefined

  /* El nombre del perfil de WhatsApp ayuda a saludar, pero lo escribe la
     persona y puede decir cualquier cosa: va como dato, no como instrucción. */
  const contexto = nombre ? `(Nombre de perfil de WhatsApp: ${nombre.slice(0, 60)})\n` : ''

  /* Mismo camino que la rama con tools de routes/chat.ts: sin streaming, con
     la cadena de modelos de respaldo. En WhatsApp no hay nada que streamear. */
  for (const modelId of modelChain(tenant.model)) {
    try {
      const r = await generateText({
        model: chatModel(modelId),
        system: instructions,
        messages: [...history, { role: 'user', content: contexto + texto }],
        ...(tools ? { tools, stopWhen: stepCountIs(4) } : {}),
        maxOutputTokens: 500,
        maxRetries: 0,
        providerOptions: { vertex: { thinkingConfig: { thinkingBudget: 0 } } },
      })
      if (!r.text.trim()) continue

      /* Si falla el ENVÍO, no se prueba otro modelo: el problema es Meta (token
         vencido, número mal cargado), y generar de nuevo solo gasta. */
      try {
        await mandarTexto(phoneNumberId, waId, r.text.trim())
      } catch (error) {
        console.error('[whatsapp] no se pudo mandar la respuesta', { slug: tenant.slug, error })
        return
      }

      const u = r.totalUsage ?? r.usage
      const inputTokens = u.inputTokens ?? 0
      const outputTokens = u.outputTokens ?? 0
      const costUsd = estimateCostUsd({
        model: modelId,
        inputTokens,
        outputTokens,
        cachedInputTokens: u.inputTokenDetails?.cacheReadTokens ?? 0,
      })
      try {
        await saveMessage({
          conversationId: conversacion.id,
          role: 'assistant',
          content: r.text.trim(),
          tokensIn: inputTokens,
          tokensOut: outputTokens,
          costUsd,
        })
        await recordUsage({
          tenant,
          isNewConversation: conversacion.isNew,
          tokensIn: inputTokens,
          tokensOut: outputTokens,
          costUsd,
        })
      } catch (error) {
        console.error('[whatsapp] no se pudo registrar el consumo', { slug: tenant.slug, error })
      }
      return
    } catch (error) {
      console.error('[whatsapp] el modelo falló', { slug: tenant.slug, modelId, error })
    }
  }

  /* Toda la cadena falló. El cliente no puede quedar hablándole a la pared:
     se deriva, y el dueño lo ve en su app. */
  console.error('[whatsapp] toda la cadena falló, queda para una persona', { slug: tenant.slug })
  await marcarParaHumano(tenant.id, sessionId)
}
