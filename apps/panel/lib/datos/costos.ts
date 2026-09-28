import { clienteDeServidor } from '@/lib/supabase/servidor'

/**
 * LOS COSTOS DE UN NEGOCIO, SÓLO PARA EL STAFF DE VEXTER.
 *
 * Lo que `/admin` mostraba en "Costos y margen", recortado a un negocio. Los
 * números salen de `costos_del_negocio()`, una función de la base que PRIMERO
 * comprueba que quien pide es staff: `authenticated` ya no puede leer costos
 * ni tokens directo (ver `20260928220000_cerrar_costos_y_config.sql`). Así que
 * esconder la sección en la pantalla es cosmética; lo que protege es la base.
 *
 * El cálculo del margen es el mismo de `/admin`.
 */

/** Lo que paga un cliente por mes, en USD. El mismo número que `/admin`. */
const PRECIO_MENSUAL = 39
/** La parte fija de infraestructura que le toca a cada cliente (Vercel ÷ 3). */
const FIJO_POR_CLIENTE = 20 / 3
/** El plan de referencia para proyectar: 500 charlas por mes. */
const CHARLAS_POR_MES = 500

export type Costos = {
  dias: number
  costoUsd: number
  conversaciones: number
  mensajes: number
  porCharla: number
  mensajesPorCharla: number
  /** Lo que costaría atender a un cliente de `CHARLAS_POR_MES` charlas. */
  costoCliente: number
  precio: number
  /** Entre 0 y 1. Negativo si se pierde plata. */
  margen: number
  topeDiarioUsd: number | null
  modelo: string | null
}

/** `null` si la base dice que no sos staff (o no se pudo consultar). */
export async function traerCostos(tenantId: string): Promise<Costos | null> {
  const supabase = await clienteDeServidor()
  const { data, error } = await supabase.rpc('costos_del_negocio', { p_tenant: tenantId, p_dias: 30 })
  if (error || !data) {
    if (error && error.code !== '42501') console.error('[costos] no se pudo consultar', error.message)
    return null
  }

  const d = data as Record<string, unknown>
  const costoUsd = Number(d.costo_usd ?? 0)
  const conversaciones = Number(d.conversaciones ?? 0)
  const mensajes = Number(d.mensajes ?? 0)
  const porCharla = conversaciones ? costoUsd / conversaciones : 0
  const costoCliente = porCharla * CHARLAS_POR_MES + FIJO_POR_CLIENTE

  return {
    dias: Number(d.dias ?? 30),
    costoUsd,
    conversaciones,
    mensajes,
    porCharla,
    mensajesPorCharla: conversaciones ? mensajes / conversaciones : 0,
    costoCliente,
    precio: PRECIO_MENSUAL,
    margen: (PRECIO_MENSUAL - costoCliente) / PRECIO_MENSUAL,
    topeDiarioUsd: d.tope_diario_usd == null ? null : Number(d.tope_diario_usd),
    modelo: (d.modelo as string | null) ?? null,
  }
}

/** Dos decimales alcanzan para totales, pero el costo por charla vive en el
    cuarto decimal (≈0,0013): con dos se vería "USD 0.00". Igual que `/admin`. */
export function usd(v: number): string {
  return `USD ${v.toFixed(v !== 0 && Math.abs(v) < 0.01 ? 4 : 2)}`
}
