import { clienteDeServidor } from '@/lib/supabase/servidor'
import { jwksDelProyecto } from '@/lib/supabase/claves'

/**
 * Los datos de la pantalla de Perfil: quién sos vos, y quién trabaja en tus
 * negocios.
 *
 * TODO PASA POR RLS, igual que la bandeja. Acá no hay un solo filtro de
 * seguridad escrito a mano: `profiles` deja ver el tuyo y el de la gente con la
 * que compartís un negocio, y `tenant_members` filtra por `tenants_visibles()`.
 * Si alguna vez esto trajera gente de otro cliente, el bug está en la política.
 *
 * POR QUÉ SE CRUZAN LOS PERFILES EN JAVASCRIPT Y NO CON UN EMBED.
 * `tenant_members.user_id` apunta a `auth.users`, no a `profiles`, así que no
 * hay foreign key que PostgREST pueda seguir. Se traen los perfiles de los
 * miembros listados en UNA consulta y se cruzan acá: es el mismo patrón que
 * usan los nombres en `traerHilos`.
 */

/* Los roles y el tipo `Miembro` viven en `roles.ts`, que NO importa nada de
   servidor: los usan componentes cliente. Se reexportan por comodidad. */
export { ROLES, etiquetaDeRol } from './roles'
export type { Invitacion, Miembro, Rol } from './roles'

import type { Invitacion, Miembro, Rol } from './roles'
import { dispositivo } from './dispositivo'

export type Yo = {
  id: string
  email: string
  nombre: string | null
  esStaff: boolean
}

export type NegocioConGente = {
  tenantId: string
  /** Para linkear a la ficha del negocio (`/negocio/[slug]`). */
  slug: string
  nombre: string
  /** Tu rol ahí. `owner` es el único que puede tocar a los demás. */
  miRol: Rol | null
  miembros: Miembro[]
  /** Pendientes de aceptar. Vacío para quien no es dueño: RLS no se las deja ver. */
  invitaciones: Invitacion[]
}

/** Quién sos. El id y el mail salen del JWT, que se verifica localmente y no
    sale a la red; el nombre y si sos staff salen de `profiles`. */
export async function traerYo(): Promise<Yo | null> {
  const supabase = await clienteDeServidor()

  const { data: claims } = await supabase.auth.getClaims(undefined, {
    jwks: (await jwksDelProyecto()) ?? undefined,
  })
  const id = typeof claims?.claims?.sub === 'string' ? claims.claims.sub : null
  if (!id) return null

  const { data: perfil } = await supabase
    .from('profiles')
    .select('nombre, email, es_staff')
    .eq('id', id)
    .maybeSingle()

  return {
    id,
    /* El del JWT manda: viaja firmado. El de `profiles` es una copia que
       mantienen los triggers, y sirve para mostrar a los DEMÁS. */
    email:
      typeof claims?.claims?.email === 'string'
        ? claims.claims.email
        : ((perfil?.email as string) ?? ''),
    nombre: (perfil?.nombre as string | null) ?? null,
    esStaff: Boolean(perfil?.es_staff),
  }
}

/** Los negocios que ves, con la gente que trabaja en cada uno. */
export async function traerGenteDeMisNegocios(miId: string): Promise<NegocioConGente[]> {
  const supabase = await clienteDeServidor()

  /* No dependen entre sí: arrancan juntas. */
  const [{ data: negocios }, { data: membresias }, { data: pendientes }] = await Promise.all([
    supabase.from('tenants').select('id, slug, name').order('name'),
    supabase.from('tenant_members').select('user_id, tenant_id, rol, invitada_por, aceptada_en'),
    supabase
      .from('invitaciones')
      .select('id, tenant_id, email, rol, vence_en')
      .order('creada_en', { ascending: false }),
  ])

  if (!negocios?.length) return []

  /* Los perfiles de toda la gente listada, en UNA consulta y no una por
     persona. Si no hay miembros no se pide nada. */
  const ids = [
    ...new Set(
      (membresias ?? []).flatMap((m) =>
        /* también quien invitó, para mostrar su nombre en la auditoría */
        [m.user_id as string, m.invitada_por as string | null].filter((x): x is string => Boolean(x)),
      ),
    ),
  ]
  /* Los perfiles y los ingresos de toda esa gente, en paralelo. Los ingresos
     los filtra RLS (`puedo_ver_ingresos_de`): el dueño ve los de su equipo,
     el staff los de todos, los demás sólo los propios. Un techo de filas en
     vez de uno por persona: son pocos miembros y pocos ingresos por día. */
  const miembrosIds = [...new Set((membresias ?? []).map((m) => m.user_id as string))]
  const [{ data: perfiles }, { data: registros }] = await Promise.all([
    ids.length
      ? supabase.from('profiles').select('id, nombre, email').in('id', ids)
      : Promise.resolve({ data: [] as { id: string; nombre: string | null; email: string | null }[] }),
    miembrosIds.length
      ? supabase
          .from('ingresos')
          .select('user_id, creado_en, user_agent')
          .in('user_id', miembrosIds)
          .order('creado_en', { ascending: false })
          .limit(500)
      : Promise.resolve({ data: [] as { user_id: string; creado_en: string; user_agent: string | null }[] }),
  ])

  const fechaYHora = new Intl.DateTimeFormat('es-AR', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Argentina/Buenos_Aires',
  })
  /** Los últimos `POR_PERSONA` de cada uno. Ya vienen del más nuevo al más viejo. */
  const POR_PERSONA = 10
  const ingresosPorId = new Map<string, { cuando: string; dispositivo: string }[]>()
  for (const r of registros ?? []) {
    const lista = ingresosPorId.get(r.user_id as string) ?? []
    if (lista.length >= POR_PERSONA) continue
    lista.push({
      cuando: fechaYHora.format(new Date(r.creado_en as string)),
      dispositivo: dispositivo(r.user_agent as string | null),
    })
    ingresosPorId.set(r.user_id as string, lista)
  }

  const porId = new Map(
    (perfiles ?? []).map((p) => [
      p.id as string,
      { nombre: (p.nombre as string | null) ?? null, email: (p.email as string | null) ?? null },
    ]),
  )

  const ahora = Date.now()
  const diaYMes = new Intl.DateTimeFormat('es-AR', {
    day: 'numeric',
    month: 'short',
    timeZone: 'America/Argentina/Buenos_Aires',
  })

  return negocios.map((t) => {
    const suyos = (membresias ?? []).filter((m) => m.tenant_id === t.id)
    return {
      tenantId: t.id as string,
      slug: t.slug as string,
      nombre: t.name as string,
      miRol: (suyos.find((m) => m.user_id === miId)?.rol as Rol) ?? null,
      invitaciones: (pendientes ?? [])
        .filter((i) => i.tenant_id === t.id)
        .map((i) => {
          const vence = new Date(i.vence_en as string)
          return {
            id: i.id as string,
            email: i.email as string,
            rol: i.rol as Rol,
            vence: diaYMes.format(vence),
            vencida: vence.getTime() <= ahora,
          }
        }),
      miembros: suyos
        .map((m) => ({
          userId: m.user_id as string,
          nombre: porId.get(m.user_id as string)?.nombre ?? null,
          email: porId.get(m.user_id as string)?.email ?? null,
          rol: m.rol as Rol,
          soyYo: m.user_id === miId,
          invitadoPor: m.invitada_por
            ? m.invitada_por === miId
              ? 'vos'
              : (porId.get(m.invitada_por as string)?.nombre ??
                porId.get(m.invitada_por as string)?.email ??
                'alguien que ya no está')
            : null,
          entro: m.aceptada_en ? diaYMes.format(new Date(m.aceptada_en as string)) : null,
          ingresos: ingresosPorId.get(m.user_id as string) ?? [],
        }))
        /* Vos primero, después por rol y por nombre: que te encuentres de una. */
        .sort((a, b) => {
          if (a.soyYo !== b.soyYo) return a.soyYo ? -1 : 1
          if (a.rol !== b.rol) return a.rol.localeCompare(b.rol)
          return (a.nombre ?? a.email ?? '').localeCompare(b.nombre ?? b.email ?? '')
        }),
    }
  })
}
