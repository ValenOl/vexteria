import { and, eq, getDb, tenants, usageDaily, type Tenant } from '@vexteria/db'
import type { TenantPublicConfig } from '@vexteria/shared'
import { today } from './usage.js'

/** Uso acumulado del día. `null` si el tenant todavía no atendió a nadie hoy. */
export interface DailyUsage {
  conversations: number
  costUsd: string
}

export interface TenantWithUsage {
  tenant: Tenant
  usage: DailyUsage | null
}

/**
 * Trae el tenant Y su consumo de hoy en UNA sola consulta.
 *
 * Antes eran dos viajes a Neon, uno atrás del otro. Cada query de neon-http es
 * un request HTTPS completo, así que ahorrar un round trip acá se nota en el
 * tiempo hasta la primera letra que ve la persona.
 */
export async function findActiveTenantWithUsage(slug: string): Promise<TenantWithUsage | null> {
  const db = getDb()
  const rows = await db
    .select({
      tenant: tenants,
      conversations: usageDaily.conversations,
      costUsd: usageDaily.costUsd,
    })
    .from(tenants)
    .leftJoin(
      usageDaily,
      and(eq(usageDaily.tenantId, tenants.id), eq(usageDaily.day, today())),
    )
    .where(and(eq(tenants.slug, slug), eq(tenants.status, 'active')))
    .limit(1)

  const row = rows[0]
  if (!row) return null

  return {
    tenant: row.tenant,
    usage:
      row.conversations === null
        ? null
        : { conversations: row.conversations, costUsd: row.costUsd ?? '0' },
  }
}

/** Solo el tenant, para endpoints que no miran consumo (ej. /v1/config). */
export async function findActiveTenant(slug: string): Promise<Tenant | null> {
  const db = getDb()
  const rows = await db
    .select()
    .from(tenants)
    .where(and(eq(tenants.slug, slug), eq(tenants.status, 'active')))
    .limit(1)

  return rows[0] ?? null
}

/**
 * ¿Este dominio puede embeber el widget de este tenant?
 *
 * `allowedOrigins` vacío = abierto a cualquiera. Eso es intencional y SOLO
 * para las demos, que tienen que poder abrirse desde donde sea. Un cliente que
 * paga siempre tiene su lista cargada: si no, cualquiera le usa el bot que él
 * está pagando.
 */
export function isOriginAllowed(tenant: Tenant, origin: string | null): boolean {
  if (tenant.allowedOrigins.length === 0) return true
  if (!origin) return false
  return tenant.allowedOrigins.includes(origin)
}

/** Proyección pública: lo que el widget necesita. Nada sensible sale de acá. */
export function toPublicConfig(tenant: Tenant): TenantPublicConfig {
  return {
    slug: tenant.slug,
    name: tenant.name,
    greeting: tenant.greeting,
    suggestions: tenant.suggestions,
    accentColor: tenant.accentColor,
    isDemo: tenant.isDemo,
  }
}
