import { clienteDeServidor } from '@/lib/supabase/servidor'

/**
 * Las consultas de la bandeja.
 *
 * TODO PASA POR RLS. Acá NO hay un solo `where tenant_id = ...` de seguridad, y
 * es a propósito: el JWT del usuario viaja en cada consulta y las políticas de
 * la base filtran por `tenants_visibles()` (decisión Y). Si alguna vez una
 * consulta de acá trajera datos de otro cliente, el bug está en la política, no
 * en este archivo. El filtro por tenant que sí existe abajo es de INTERFAZ, para
 * que el usuario elija qué negocio mirar, no de seguridad.
 *
 * POR QUÉ VARIAS CONSULTAS Y NO UN JOIN. `conversations` no tiene foreign key a
 * `leads` ni a `pedidos`: se cruzan por (tenant_id, session_id). Y hay una
 * trampa de tipos: `conversations.session_id` es **uuid** y los de `leads` y
 * `pedidos` son **text**, así que un join en SQL necesita cast. Se traen las
 * fichas de los hilos listados en UNA consulta por tabla y se cruzan en
 * JavaScript: son 3 consultas fijas, no una por hilo.
 */

const CUANTOS_HILOS = 100

/**
 * El estado del hilo, de `public.estado_hilo`.
 *
 * ⚠️ ESTA COLUMNA EXISTE EN LA BASE PERO NO EN `packages/db/src/schema.ts`.
 * La agregó `supabase/migrations/20260921210000_panel_usuarios_y_membresia.sql`
 * junto con `asignado_a`, y el esquema de Drizzle quedó sin enterarse. El panel
 * no usa Drizzle (decisión Y) así que acá no molesta, pero quien lea `schema.ts`
 * va a creer que la columna no existe.
 */
export type Estado = 'abierta' | 'humano' | 'cerrada'

export const ESTADOS: { valor: Estado; etiqueta: string }[] = [
  { valor: 'humano', etiqueta: 'Esperan persona' },
  { valor: 'abierta', etiqueta: 'Abiertas' },
  { valor: 'cerrada', etiqueta: 'Cerradas' },
]

/** Un estado que viene de la URL se usa SÓLO si es uno del enum. Cualquier otra
    cosa se ignora, en vez de mandarle a la base un valor que no existe. */
export function leerEstado(v: unknown): Estado | undefined {
  return ESTADOS.some((e) => e.valor === v) ? (v as Estado) : undefined
}

export type Tenant = { id: string; slug: string; name: string }

export type Hilo = {
  id: string
  tenantId: string
  tenantNombre: string
  sessionId: string
  canal: 'web' | 'whatsapp'
  estado: Estado
  origen: string | null
  ultimoMensaje: string
  /** Del lead o del pedido. `null` si la persona nunca dejó sus datos. */
  nombre: string | null
}

export type Ficha = {
  nombre: string | null
  contacto: string | null
  /** caliente | tibio | frio, si el bot calificador lo scoreó. */
  scoring: string | null
  rubro: string | null
  notas: string | null
  pedidos: { servicio: string; preferencia: string; creado: string }[]
  primeraVez: string
}

export type Mensaje = {
  id: string
  role: 'user' | 'assistant' | 'tool'
  content: string
  creado: string
}

/** Los negocios que el usuario puede mirar. Para el filtro de la izquierda. */
export async function traerTenants(): Promise<Tenant[]> {
  const supabase = await clienteDeServidor()
  const { data } = await supabase.from('tenants').select('id, slug, name').order('name')
  return data ?? []
}

/** La columna izquierda: los hilos, más nuevos arriba. */
export async function traerHilos(tenantId?: string, estado?: Estado): Promise<Hilo[]> {
  const supabase = await clienteDeServidor()

  let consulta = supabase
    .from('conversations')
    .select('id, tenant_id, session_id, channel, estado, origen, last_message_at')
    .order('last_message_at', { ascending: false })
    .limit(CUANTOS_HILOS)

  /* El índice `conversations_bandeja_idx` es (tenant_id, estado,
     last_message_at desc), así que filtrar por los dos lo aprovecha entero. */
  if (tenantId) consulta = consulta.eq('tenant_id', tenantId)
  if (estado) consulta = consulta.eq('estado', estado)

  const { data: hilos } = await consulta
  if (!hilos?.length) return []

  /* Los nombres, en dos consultas y no en una por hilo. `session_id` de
     conversations es uuid y el de leads/pedidos es text, así que se pasan como
     string, que es lo que PostgREST manda igual. */
  const sesiones = hilos.map((h) => h.session_id as string)

  const [{ data: leads }, { data: pedidos }, { data: tenants }] = await Promise.all([
    supabase.from('leads').select('session_id, nombre').in('session_id', sesiones),
    supabase.from('pedidos').select('session_id, nombre').in('session_id', sesiones),
    supabase.from('tenants').select('id, name'),
  ])

  const nombrePorSesion = new Map<string, string>()
  /* Los pedidos primero y los leads después: si la persona hizo las dos cosas,
     el nombre del lead es el que dio en la calificación, que es el más completo. */
  for (const p of pedidos ?? []) nombrePorSesion.set(p.session_id as string, p.nombre as string)
  for (const l of leads ?? []) nombrePorSesion.set(l.session_id as string, l.nombre as string)

  const nombreDeTenant = new Map<string, string>(
    (tenants ?? []).map((t) => [t.id as string, t.name as string]),
  )

  return hilos.map((h) => ({
    id: h.id as string,
    tenantId: h.tenant_id as string,
    tenantNombre: nombreDeTenant.get(h.tenant_id as string) ?? '—',
    sessionId: h.session_id as string,
    canal: h.channel as 'web' | 'whatsapp',
    estado: h.estado as Estado,
    origen: (h.origen as string | null) ?? null,
    ultimoMensaje: h.last_message_at as string,
    nombre: nombrePorSesion.get(h.session_id as string) ?? null,
  }))
}

/** La columna del medio: la conversación. */
export async function traerMensajes(conversacionId: string): Promise<Mensaje[]> {
  const supabase = await clienteDeServidor()

  const { data } = await supabase
    .from('messages')
    .select('id, role, content, created_at')
    .eq('conversation_id', conversacionId)
    .order('created_at', { ascending: true })

  return (data ?? []).map((m) => ({
    id: m.id as string,
    role: m.role as Mensaje['role'],
    content: m.content as string,
    creado: m.created_at as string,
  }))
}

/** El encabezado del hilo elegido. `null` si RLS no lo deja ver, que es lo
    correcto cuando el id es de otro cliente. */
export async function traerHilo(conversacionId: string) {
  const supabase = await clienteDeServidor()

  const { data } = await supabase
    .from('conversations')
    .select('id, tenant_id, session_id, channel, estado, origen, started_at, last_message_at')
    .eq('id', conversacionId)
    .maybeSingle()

  if (!data) return null

  const { data: tenant } = await supabase
    .from('tenants')
    .select('name, slug')
    .eq('id', data.tenant_id as string)
    .maybeSingle()

  return {
    id: data.id as string,
    tenantId: data.tenant_id as string,
    tenantNombre: (tenant?.name as string) ?? '—',
    sessionId: data.session_id as string,
    canal: data.channel as 'web' | 'whatsapp',
    estado: data.estado as Estado,
    origen: (data.origen as string | null) ?? null,
    empezo: data.started_at as string,
    ultimoMensaje: data.last_message_at as string,
  }
}

/**
 * La columna derecha: la ficha del contacto. **ESTE ES EL CRM**, y no es una
 * tabla nueva: sale de `leads` y `pedidos`, que ya existen.
 */
export async function traerFicha(sessionId: string, empezo: string): Promise<Ficha> {
  const supabase = await clienteDeServidor()

  const [{ data: lead }, { data: pedidos }] = await Promise.all([
    supabase
      .from('leads')
      .select('nombre, contacto, scoring, rubro, notas')
      .eq('session_id', sessionId)
      .maybeSingle(),
    supabase
      .from('pedidos')
      .select('nombre, contacto, servicio, preferencia, created_at')
      .eq('session_id', sessionId)
      .order('created_at', { ascending: false }),
  ])

  const primerPedido = pedidos?.[0]

  return {
    nombre: (lead?.nombre as string) ?? (primerPedido?.nombre as string) ?? null,
    contacto: (lead?.contacto as string) ?? (primerPedido?.contacto as string) ?? null,
    scoring: (lead?.scoring as string) ?? null,
    rubro: (lead?.rubro as string) ?? null,
    notas: (lead?.notas as string) ?? null,
    pedidos: (pedidos ?? []).map((p) => ({
      servicio: p.servicio as string,
      preferencia: p.preferencia as string,
      creado: p.created_at as string,
    })),
    primeraVez: empezo,
  }
}
