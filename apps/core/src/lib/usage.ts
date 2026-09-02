import { getDb, sql, usageDaily, type Tenant } from '@vexteria/db'
import type { DailyUsage } from './tenant.js'

/**
 * Circuit breaker de presupuesto + métricas (AGENTS.md §5 y §3).
 *
 * Una sola tabla, dos funciones críticas:
 *   1. Corta al tenant que se pasó de la cuota diaria.
 *   2. Alimenta el panel de métricas del plan Pro.
 *
 * El día se calcula en UTC a propósito: es predecible y no depende del huso
 * horario del servidor. Si algún día importa el corte a medianoche local,
 * se cambia acá y en ningún otro lado.
 */

export function today(): string {
  return new Date().toISOString().slice(0, 10)
}

export interface BudgetVerdict {
  allowed: boolean
  reason?: 'conversations' | 'cost'
}

/**
 * ¿El tenant todavía tiene cuota hoy?
 *
 * Es una función PURA: el consumo ya viene leído junto con el tenant, en la
 * misma consulta. Antes esto hacía su propio viaje a la base — un round trip
 * de más en el camino crítico de cada mensaje.
 */
export function checkBudget(tenant: Tenant, usage: DailyUsage | null): BudgetVerdict {
  if (!usage) return { allowed: true } // primer mensaje del día

  if (usage.conversations >= tenant.dailyConversationCap) {
    return { allowed: false, reason: 'conversations' }
  }
  if (Number(usage.costUsd) >= Number(tenant.dailyCostCapUsd)) {
    return { allowed: false, reason: 'cost' }
  }
  return { allowed: true }
}

/**
 * Acumula el consumo del día. UPSERT: la primera vez inserta, después suma.
 *
 * Se llama DESPUÉS de responder, ya con los tokens reales del modelo —
 * nunca con una estimación.
 */
export async function recordUsage(params: {
  tenantId: string
  isNewConversation: boolean
  tokensIn: number
  tokensOut: number
  costUsd: number
}): Promise<void> {
  const db = getDb()
  const day = today()
  const newConv = params.isNewConversation ? 1 : 0

  await db
    .insert(usageDaily)
    .values({
      tenantId: params.tenantId,
      day,
      conversations: newConv,
      messages: 1,
      tokensIn: params.tokensIn,
      tokensOut: params.tokensOut,
      costUsd: params.costUsd.toFixed(6),
    })
    .onConflictDoUpdate({
      target: [usageDaily.tenantId, usageDaily.day],
      set: {
        conversations: sql`${usageDaily.conversations} + ${newConv}`,
        messages: sql`${usageDaily.messages} + 1`,
        tokensIn: sql`${usageDaily.tokensIn} + ${params.tokensIn}`,
        tokensOut: sql`${usageDaily.tokensOut} + ${params.tokensOut}`,
        costUsd: sql`${usageDaily.costUsd} + ${params.costUsd.toFixed(6)}`,
      },
    })
}
