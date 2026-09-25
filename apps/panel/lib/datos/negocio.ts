import { clienteDeServidor } from '@/lib/supabase/servidor'

/**
 * LOS NÚMEROS DE UN NEGOCIO: la mitad de `/admin` que le faltaba al panel.
 *
 * `/admin` (`apps/core/src/routes/admin.ts`) es la herramienta interna de
 * Valentín y mira TODOS los tenants juntos, sin RLS, con la clave de servicio.
 * Esto es lo mismo pero recortado a UN negocio, y con RLS de verdad: quien lo
 * mira sólo ve el suyo. Es el paso 8 del panel — retirar `/admin` recién cuando
 * el panel haga todo lo que hace hoy (`odd/tasks/panel-central.md`).
 *
 * ⚠️ LO QUE A PROPÓSITO NO SE PORTA: costo, margen y la comparación con lo que
 * paga el cliente. `usage_daily.cost_usd` es visible por RLS a cualquiera con
 * acceso al tenant — no hay restricción de columna como la de `profiles` — así
 * que si esto se mostrara acá, un DUEÑO DE UN NEGOCIO CLIENTE vería cuánto le
 * cuesta a Vexter atenderlo y cuál es el margen. Eso es información de Valentín,
 * no del negocio. Se queda en `/admin` hasta que haya una decisión explícita de
 * mostrarlo (y ahí habría que armar una vista sólo-staff, no ésta).
 *
 * TODO PASA POR RLS, igual que `bandeja.ts`. `tenant_id = ...` de acá es de
 * INTERFAZ (ya estás mirando ese negocio), no de seguridad.
 */

export type Negocio = { id: string; slug: string; name: string }

/** El negocio por su slug. `null` si no existe o RLS no te deja verlo — las
    dos cosas tienen que verse IGUAL desde afuera (mismo argumento que
    `traerHilo`: un id ajeno no puede distinguirse de uno inexistente). */
export async function traerNegocio(slug: string): Promise<Negocio | null> {
  const supabase = await clienteDeServidor()
  const { data } = await supabase
    .from('tenants')
    .select('id, slug, name')
    .eq('slug', slug)
    .maybeSingle()

  if (!data) return null
  return { id: data.id as string, slug: data.slug as string, name: data.name as string }
}

const DIAS_GRAFICO = 14
const DIAS_VENTANA = 30
/** Techo de filas por consulta: una ventana de 30 días con más movimiento que
    esto es un caso que no existe todavía, y evita pedir sin límite. */
const TOPE_FILAS = 1000

export type Temperatura = { caliente: number; tibio: number; frio: number }

export type Numeros = {
  /** Un punto por día, los últimos `DIAS_GRAFICO`, con los días sin charlas en
      cero (no ausentes): así el gráfico no tiene huecos que parezcan un bug. */
  charlasPorDia: { dia: string; charlas: number }[]
  /** Por dónde llegaron, últimos `DIAS_VENTANA` días. `sin dato` son charlas
      anteriores a que existiera la columna `origen`. */
  porOrigen: { origen: string; charlas: number; leads: number }[]
  temperatura: Temperatura
  charlas30d: number
  leads30d: number
  pedidos30d: number
}

/**
 * Todo lo de la sección "Números", para un negocio.
 *
 * TRES CONSULTAS EN PARALELO, no cuatro: el conteo de pedidos usa `head: true`
 * (Postgres cuenta sin traer filas) y no compite por trabajo con las otras dos.
 *
 * POR QUÉ SE CRUZA charla↔lead EN JAVASCRIPT Y NO CON UN JOIN. Mismo motivo que
 * en `bandeja.ts`: no hay foreign key entre `conversations` y `leads`, se
 * cruzan por `session_id`, y ahí `conversations.session_id` es uuid contra el
 * `text` de `leads`. Se comparan como string de los dos lados.
 */
export async function traerNumeros(tenantId: string): Promise<Numeros> {
  const supabase = await clienteDeServidor()
  const desdeVentana = new Date(Date.now() - DIAS_VENTANA * 86400_000).toISOString()

  const [{ data: conversaciones }, { data: leads }, { count: pedidos30d }] = await Promise.all([
    supabase
      .from('conversations')
      .select('session_id, origen, started_at')
      .eq('tenant_id', tenantId)
      .gte('started_at', desdeVentana)
      .limit(TOPE_FILAS),
    supabase
      .from('leads')
      .select('session_id, scoring')
      .eq('tenant_id', tenantId)
      .gte('created_at', desdeVentana)
      .limit(TOPE_FILAS),
    supabase
      .from('pedidos')
      .select('id', { count: 'exact', head: true })
      .eq('tenant_id', tenantId)
      .gte('created_at', desdeVentana),
  ])

  const filas = conversaciones ?? []
  const sesionesConLead = new Set((leads ?? []).map((l) => l.session_id as string))

  /* Charlas por día: los últimos DIAS_GRAFICO, con ceros donde no hubo nada. */
  const desdeGrafico = diaISO(DIAS_GRAFICO - 1)
  const porDia = new Map<string, number>()
  for (const c of filas) {
    const dia = String(c.started_at).slice(0, 10)
    if (dia < desdeGrafico) continue
    porDia.set(dia, (porDia.get(dia) ?? 0) + 1)
  }
  const charlasPorDia = Array.from({ length: DIAS_GRAFICO }, (_, i) => {
    const dia = diaISO(DIAS_GRAFICO - 1 - i)
    return { dia, charlas: porDia.get(dia) ?? 0 }
  })

  /* Por origen, con cuántas de cada uno dejaron un lead. */
  const origenes = new Map<string, { charlas: number; leads: number }>()
  for (const c of filas) {
    const origen = (c.origen as string | null) ?? 'sin dato'
    const actual = origenes.get(origen) ?? { charlas: 0, leads: 0 }
    actual.charlas += 1
    if (sesionesConLead.has(c.session_id as string)) actual.leads += 1
    origenes.set(origen, actual)
  }
  const porOrigen = Array.from(origenes, ([origen, v]) => ({ origen, ...v })).sort(
    (a, b) => b.charlas - a.charlas,
  )

  const temperatura: Temperatura = { caliente: 0, tibio: 0, frio: 0 }
  for (const l of leads ?? []) {
    const s = l.scoring as string
    if (s === 'caliente' || s === 'tibio' || s === 'frio') temperatura[s] += 1
  }

  return {
    charlasPorDia,
    porOrigen,
    temperatura,
    charlas30d: filas.length,
    leads30d: (leads ?? []).length,
    pedidos30d: pedidos30d ?? 0,
  }
}

/** El día, en UTC, hace `haceCuantos` días atrás. YYYY-MM-DD, para comparar
    contra `started_at` recortado sin líos de huso horario del navegador. */
function diaISO(haceCuantos: number): string {
  return new Date(Date.now() - haceCuantos * 86400_000).toISOString().slice(0, 10)
}
