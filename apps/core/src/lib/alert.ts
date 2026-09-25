import type { Tenant } from '@vexteria/db'
import { env } from '../env.js'

/**
 * Aviso por mail cuando el circuit breaker corta a un tenant (§5 de AGENTS.md).
 *
 * El circuit breaker ya cortaba el gasto; esto es la otra mitad de la guarda:
 * que Valentín se ENTERE el mismo día, no cuando abre el panel una semana
 * después y ve que la demo estuvo muerta durante una campaña.
 *
 * Se manda por Resend con un `fetch` directo, sin SDK: es una sola llamada y
 * el SDK solo suma peso al bundle. Si falta configuración, se saltea con un
 * warn en vez de romper: una alerta que no se puede mandar no debe tumbar la
 * respuesta al usuario.
 *
 * El "una sola vez por día" NO se decide acá: lo garantiza el UPDATE atómico
 * sobre `usage_daily.cap_alerted_at` en usage.ts. Acá solo se arma y se manda.
 */

interface BudgetAlert {
  tenant: Pick<Tenant, 'slug' | 'name' | 'dailyConversationCap' | 'dailyCostCapUsd'>
  /** Qué techo se tocó. */
  reason: 'conversations' | 'cost'
  /** Totales del día al momento del corte. */
  conversations: number
  costUsd: number
}

/**
 * Manda un mail interno por Resend. Único lugar del core que habla con Resend.
 *
 * Nunca tira: un aviso que no se puede mandar no debe tumbar la respuesta al
 * usuario. Si falta config, avisa por log y se va. `contexto` es solo para que
 * el log diga de dónde venía el intento.
 */
export async function sendMail(m: {
  subject: string
  text: string
  contexto: Record<string, unknown>
  /** A quién va. Sin esto, a la casilla interna (`ALERT_EMAIL_TO`). */
  to?: string | null
}): Promise<void> {
  const destino = m.to ?? env.ALERT_EMAIL_TO

  if (!env.RESEND_API_KEY || !env.ALERT_EMAIL_FROM || !destino) {
    console.warn(
      '[alert] hay un mail para mandar pero falta config (RESEND_API_KEY / ALERT_EMAIL_FROM / destinatario)',
      { subject: m.subject, ...m.contexto },
    )
    return
  }

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: env.ALERT_EMAIL_FROM,
        to: destino,
        subject: m.subject,
        text: m.text,
      }),
    })
    if (!res.ok) {
      console.error('[alert] Resend rechazó el mail', {
        subject: m.subject,
        status: res.status,
        body: await res.text().catch(() => ''),
        ...m.contexto,
      })
    }
  } catch (error) {
    console.error('[alert] no se pudo mandar el mail', {
      subject: m.subject,
      error,
      ...m.contexto,
    })
  }
}

export async function sendBudgetAlert(a: BudgetAlert): Promise<void> {
  const techo =
    a.reason === 'conversations'
      ? `${a.conversations} conversaciones (tope ${a.tenant.dailyConversationCap})`
      : `USD ${a.costUsd.toFixed(2)} de gasto (tope USD ${Number(a.tenant.dailyCostCapUsd).toFixed(2)})`

  const subject = `⚠️ Vexter: "${a.tenant.name}" tocó su tope diario`
  const text = [
    `El asistente de "${a.tenant.name}" (${a.tenant.slug}) alcanzó su límite de hoy y dejó de responder.`,
    '',
    `Motivo: ${techo}.`,
    `Consumo del día: ${a.conversations} conversaciones, USD ${a.costUsd.toFixed(4)}.`,
    '',
    'Vuelve a responder solo a las 00:00 UTC. Si esto fue tráfico legítimo,',
    'subí el tope del tenant (dailyConversationCap / dailyCostCapUsd). Si fue abuso,',
    'revisá el rate limiting y de dónde viene.',
  ].join('\n')

  await sendMail({ subject, text, contexto: { slug: a.tenant.slug, reason: a.reason } })
}

/**
 * Aviso de lead nuevo capturado por el bot calificador de vexteria.com.
 *
 * Sale UNA sola vez por conversación: quien decide eso es el upsert de
 * `saveLead`, que solo pide el mail cuando la fila se insertó de verdad.
 */
export async function sendLeadAlert(l: {
  rubro: string
  volumenConsultas: string
  tieneWeb: boolean
  nombre: string
  contacto: string
  notas?: string | null
  scoring: string
}): Promise<void> {
  const subject = `🔥 Lead ${l.scoring}: ${l.nombre} (${l.rubro})`
  const text = [
    `${l.nombre} dejó sus datos en vexter.com.ar.`,
    '',
    `Rubro: ${l.rubro}`,
    `Volumen de consultas: ${l.volumenConsultas}`,
    `¿Ya tiene web?: ${l.tieneWeb ? 'sí' : 'no'}`,
    `Contacto: ${l.contacto}`,
    l.notas ? `Notas: ${l.notas}` : '',
    `Scoring: ${l.scoring}`,
    '',
    'Le compartimos el link de Cal.com y el de WhatsApp, para que elija.',
    'Si no aparece por ninguno en un par de días, escribile vos: el dato ya lo tenés.',
  ]
    .filter(Boolean)
    .join('\n')

  await sendMail({ subject, text, contexto: { lead: l.nombre, scoring: l.scoring } })
}

/**
 * Aviso de pedido de turno nuevo, para el dueño del negocio.
 *
 * POR QUÉ EXISTE: el dato no sirve esperando en un panel. Un consultorio no
 * abre paneles — abre el mail y el WhatsApp. Si el pedido entra un martes a las
 * 22 y nadie se entera hasta el jueves, la persona ya sacó turno en otro lado.
 *
 * Va al `alertEmail` del tenant si lo tiene (el aviso de un turno del
 * consultorio es del consultorio); si no, a la casilla interna, que es lo que
 * pasa con las 3 demos.
 *
 * El asunto dice "PEDIDO", no "turno confirmado", y el cuerpo lo repite: quien
 * confirma es el negocio. El bot solo tomó el dato.
 *
 * Sale UNA sola vez por conversación: lo decide el upsert de `savePedido`, que
 * solo pide el aviso cuando la fila se insertó de verdad.
 */
export async function sendPedidoAlert(p: {
  tenant: Pick<Tenant, 'slug' | 'name' | 'alertEmail'>
  nombre: string
  contacto: string
  servicio: string
  preferencia: string
  notas?: string | null
}): Promise<void> {
  const subject = `📅 Pedido de turno: ${p.nombre} (${p.servicio})`
  const text = [
    `${p.nombre} pidió un turno en "${p.tenant.name}" a través del asistente.`,
    '',
    `Qué pidió: ${p.servicio}`,
    `Cuándo le viene bien: ${p.preferencia}`,
    `Contacto: ${p.contacto}`,
    p.notas ? `Notas: ${p.notas}` : '',
    '',
    'ESTE TURNO NO ESTÁ CONFIRMADO. El asistente tomó el pedido y le avisó a la',
    'persona que ustedes la contactan para confirmarlo. Llamala o escribile para',
    'cerrar el día y la hora.',
  ]
    .filter(Boolean)
    .join('\n')

  await sendMail({
    subject,
    text,
    to: p.tenant.alertEmail,
    contexto: { slug: p.tenant.slug, pedido: p.nombre },
  })
}

/**
 * EL AVISO DE QUE ALGUIEN ESTÁ ESPERANDO A UNA PERSONA.
 *
 * ⚠️ ESTE MAIL ES LO QUE HACE QUE LA DERIVACIÓN SIRVA. Sin él, el hilo pasa a
 * `humano`, el bot se calla, y el visitante queda esperando a alguien que no se
 * enteró de nada. Es la diferencia entre derivar y abandonar.
 *
 * Por eso el asunto dice que hay alguien esperando AHORA, y no describe el tema:
 * lo que tiene que provocar es que abran el panel, no que crean que ya leyeron
 * lo importante.
 */
export async function sendDerivacionAlert(d: {
  tenant: Pick<Tenant, 'slug' | 'name' | 'alertEmail'>
  motivo: string
  nombre?: string | null
  contacto?: string | null
}): Promise<void> {
  const quien = d.nombre ?? 'Alguien'
  const subject = `🙋 ${quien} está esperando que le contesten (${d.tenant.name})`

  const text = [
    `${quien} pidió hablar con una persona en "${d.tenant.name}".`,
    '',
    `Por qué: ${d.motivo}`,
    d.contacto ? `Contacto: ${d.contacto}` : 'No dejó contacto.',
    '',
    'EL ASISTENTE YA DEJÓ DE CONTESTAR EN ESA CONVERSACIÓN, así que si nadie',
    'entra al panel, esa persona no recibe respuesta de nadie.',
    '',
    'Entrá al panel, buscala en "Esperan persona" y contestale ahí. Le aparece',
    'en el chat si todavía lo tiene abierto.',
    d.contacto ? '' : 'Ojo: sin contacto, el chat es la ÚNICA forma de llegarle.',
  ]
    .filter(Boolean)
    .join('\n')

  await sendMail({
    subject,
    text,
    to: d.tenant.alertEmail,
    contexto: { slug: d.tenant.slug, derivacion: d.motivo.slice(0, 40) },
  })
}
