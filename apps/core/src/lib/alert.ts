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

export async function sendBudgetAlert(a: BudgetAlert): Promise<void> {
  if (!env.RESEND_API_KEY || !env.ALERT_EMAIL_FROM || !env.ALERT_EMAIL_TO) {
    console.warn(
      '[alert] circuit breaker disparado pero falta config de mail (RESEND_API_KEY / ALERT_EMAIL_FROM / ALERT_EMAIL_TO)',
      { slug: a.tenant.slug, reason: a.reason },
    )
    return
  }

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

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: env.ALERT_EMAIL_FROM,
        to: env.ALERT_EMAIL_TO,
        subject,
        text,
      }),
    })
    if (!res.ok) {
      console.error('[alert] Resend rechazó el mail', {
        slug: a.tenant.slug,
        status: res.status,
        body: await res.text().catch(() => ''),
      })
    }
  } catch (error) {
    console.error('[alert] no se pudo mandar el mail del circuit breaker', {
      slug: a.tenant.slug,
      error,
    })
  }
}
