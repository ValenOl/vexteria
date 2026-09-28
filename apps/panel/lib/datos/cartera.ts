import { clienteDeServidor } from '@/lib/supabase/servidor'
import type { Rol } from './roles'

/**
 * LA CARTERA DE UN NEGOCIO: sus leads y sus pedidos EN LISTA.
 *
 * Es la otra mitad de `/admin` que le faltaba al panel (paso 8). La bandeja
 * sirve para atender UNA charla; esto sirve para trabajar la cartera: ver a
 * quién falta escribirle y marcarlo cuando se hizo.
 *
 * TODO PASA POR RLS, igual que `negocio.ts`: `tenant_id = ...` es de interfaz.
 *
 * El tilde de "ya lo contacté" vive en la base (`contactado_en`,
 * `contactado_por`) y lo ve todo el equipo: en `/admin` vivía en el navegador
 * y alcanzaba porque lo usaba una sola persona.
 */

/** Techo de filas, el mismo que `/admin`. */
const TOPE = 200

type Comun = {
  id: string
  nombre: string
  contacto: string
  notas: string | null
  /** Ya formateada en el servidor, por la hidratación (ver `roles.ts`). */
  creado: string
  /** El id de la charla en la bandeja, para "Ver la charla". */
  conversacionId: string | null
  /** Null si falta contactar. */
  contactado: { cuando: string; quien: string } | null
  /** Para el buscador: todo lo que se puede buscar, en minúsculas. */
  buscable: string
}

export type LeadEnCartera = Comun & {
  rubro: string
  volumen: string
  tieneWeb: boolean
  scoring: string
}

export type PedidoEnCartera = Comun & {
  servicio: string
  preferencia: string
}

/** Una charla que no dejó ni lead ni pedido: alguien preguntó y se fue. */
export type CharlaSinDatos = {
  conversacionId: string
  /** Ya formateada en el servidor, por la hidratación. */
  ultimo: string
  mensajes: number
  /** Lo primero que escribió la persona: dice de un vistazo qué buscaba. */
  pregunta: string | null
  origen: string | null
  buscable: string
}

export type Cartera = {
  leads: LeadEnCartera[]
  pedidos: PedidoEnCartera[]
  sinDatos: CharlaSinDatos[]
  /** Si puede marcar: dueño o agente. El que "sólo mira" ve pero no marca, y
      RLS se lo impediría igual. */
  puedoMarcar: boolean
}

/** `conversations.session_id` es uuid y el de leads/pedidos es text: un valor
    que no tenga forma de uuid haría fallar la consulta ENTERA de conversaciones,
    así que se filtra antes. */
const FORMA_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function traerCartera(tenantId: string, miId: string, esStaff: boolean): Promise<Cartera> {
  const supabase = await clienteDeServidor()

  const [{ data: leads }, { data: pedidos }, { data: yo }, sinDatos] = await Promise.all([
    supabase
      .from('leads')
      .select(
        'id, session_id, nombre, contacto, notas, rubro, volumen_consultas, tiene_web, scoring, created_at, contactado_en, contactado_por',
      )
      .eq('tenant_id', tenantId)
      .order('created_at', { ascending: false })
      .limit(TOPE),
    supabase
      .from('pedidos')
      .select(
        'id, session_id, nombre, contacto, notas, servicio, preferencia, created_at, contactado_en, contactado_por',
      )
      .eq('tenant_id', tenantId)
      .order('created_at', { ascending: false })
      .limit(TOPE),
    supabase
      .from('tenant_members')
      .select('rol')
      .eq('tenant_id', tenantId)
      .eq('user_id', miId)
      .maybeSingle(),
    traerSinDatos(tenantId),
  ])

  const filas = [...(leads ?? []), ...(pedidos ?? [])]

  /* Las charlas y los nombres de quién marcó, en UNA consulta cada una. */
  const sesiones = [
    ...new Set(filas.map((f) => f.session_id as string).filter((s) => FORMA_UUID.test(s))),
  ]
  const marcadores = [
    ...new Set(filas.map((f) => f.contactado_por as string | null).filter((x): x is string => Boolean(x))),
  ]
  const [{ data: charlas }, { data: perfiles }] = await Promise.all([
    sesiones.length
      ? supabase.from('conversations').select('id, session_id').eq('tenant_id', tenantId).in('session_id', sesiones)
      : Promise.resolve({ data: [] as { id: string; session_id: string }[] }),
    marcadores.length
      ? supabase.from('profiles').select('id, nombre, email').in('id', marcadores)
      : Promise.resolve({ data: [] as { id: string; nombre: string | null; email: string | null }[] }),
  ])

  const charlaPorSesion = new Map((charlas ?? []).map((c) => [String(c.session_id), c.id as string]))
  const nombrePorId = new Map(
    (perfiles ?? []).map((p) => [p.id as string, (p.nombre as string | null) ?? (p.email as string | null) ?? '']),
  )

  const fecha = new Intl.DateTimeFormat('es-AR', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Argentina/Buenos_Aires',
  })

  const comun = (f: (typeof filas)[number]): Comun => ({
    id: f.id as string,
    nombre: f.nombre as string,
    contacto: f.contacto as string,
    notas: (f.notas as string | null) ?? null,
    creado: fecha.format(new Date(f.created_at as string)),
    conversacionId: charlaPorSesion.get(String(f.session_id)) ?? null,
    contactado: f.contactado_en
      ? {
          cuando: fecha.format(new Date(f.contactado_en as string)),
          quien:
            f.contactado_por === miId
              ? 'vos'
              : (nombrePorId.get(f.contactado_por as string) || 'alguien del equipo'),
        }
      : null,
    buscable: '',
  })

  /* Pendientes primero: es una lista de trabajo, lo que falta hacer va arriba.
     Adentro de cada grupo, el orden de la consulta (el más nuevo arriba). */
  const pendientesPrimero = <T extends Comun>(a: T, b: T) =>
    Number(Boolean(a.contactado)) - Number(Boolean(b.contactado))

  return {
    leads: (leads ?? [])
      .map((l) => {
        const base = comun(l)
        return {
          ...base,
          rubro: l.rubro as string,
          volumen: l.volumen_consultas as string,
          tieneWeb: Boolean(l.tiene_web),
          scoring: l.scoring as string,
          buscable: `${base.nombre} ${l.rubro} ${base.contacto} ${base.notas ?? ''}`.toLowerCase(),
        }
      })
      .sort(pendientesPrimero),
    pedidos: (pedidos ?? [])
      .map((p) => {
        const base = comun(p)
        return {
          ...base,
          servicio: p.servicio as string,
          preferencia: p.preferencia as string,
          buscable: `${base.nombre} ${p.servicio} ${p.preferencia} ${base.contacto} ${base.notas ?? ''}`.toLowerCase(),
        }
      })
      .sort(pendientesPrimero),
    sinDatos,
    puedoMarcar: esStaff || ['owner', 'agent'].includes((yo?.rol as Rol | undefined) ?? ''),
  }
}

/**
 * Las charlas "sin datos": las últimas `TOPE` del negocio que tienen mensajes
 * pero no dejaron ni lead ni pedido. Misma definición que `/admin` (una charla
 * que terminó en pedido NO está sin datos, aunque no haya lead).
 *
 * DOS CONSULTAS Y NO UNA POR CHARLA:
 *   1. las charlas, cada una con su cantidad de mensajes (`messages(count)`) y
 *      el primer mensaje de la persona, embebidos por PostgREST;
 *   2. qué sesiones de ESAS charlas tienen lead o pedido. Se pregunta por esas
 *      sesiones y no por "los últimos 200 leads": si no, una charla reciente
 *      con un lead viejo se contaría como sin datos.
 */
async function traerSinDatos(tenantId: string): Promise<CharlaSinDatos[]> {
  const supabase = await clienteDeServidor()

  const { data: charlas } = await supabase
    .from('conversations')
    .select(
      'id, session_id, last_message_at, origen, mensajes:messages(count), primero:messages(content, role, created_at)',
    )
    .eq('tenant_id', tenantId)
    .eq('primero.role', 'user')
    .order('last_message_at', { ascending: false })
    .order('created_at', { referencedTable: 'primero', ascending: true })
    .limit(1, { referencedTable: 'primero' })
    .limit(TOPE)

  const filas = (charlas ?? []) as unknown as {
    id: string
    session_id: string
    last_message_at: string
    origen: string | null
    mensajes: { count: number }[]
    primero: { content: string }[]
  }[]
  if (!filas.length) return []

  const sesiones = filas.map((c) => String(c.session_id))
  const [{ data: conLead }, { data: conPedido }] = await Promise.all([
    supabase.from('leads').select('session_id').eq('tenant_id', tenantId).in('session_id', sesiones),
    supabase.from('pedidos').select('session_id').eq('tenant_id', tenantId).in('session_id', sesiones),
  ])
  const conDatos = new Set([...(conLead ?? []), ...(conPedido ?? [])].map((x) => String(x.session_id)))

  const fecha = new Intl.DateTimeFormat('es-AR', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Argentina/Buenos_Aires',
  })

  return filas
    .filter((c) => !conDatos.has(String(c.session_id)) && (c.mensajes[0]?.count ?? 0) > 0)
    .map((c) => {
      const pregunta = c.primero[0]?.content ?? null
      return {
        conversacionId: c.id,
        ultimo: fecha.format(new Date(c.last_message_at)),
        mensajes: c.mensajes[0]?.count ?? 0,
        pregunta,
        origen: c.origen,
        buscable: `${pregunta ?? ''} ${c.origen ?? ''}`.toLowerCase(),
      }
    })
}
