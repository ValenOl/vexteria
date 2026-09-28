/**
 * PRUEBA DEL "YA LO CONTACTÉ"
 *
 *   pnpm probar:contactado
 *
 * Verifica `supabase/migrations/20260928200000_contactado.sql`: que el tilde lo
 * pongan sólo dueño y agente de ESE negocio, que el quién y el cuándo los
 * ponga la base y no el panel, y que el upsert del core no lo pise.
 *
 * Mismo patrón que `probar-invitaciones.ts`: todo en una transacción que se
 * deshace, y si la migración no está aplicada se aplica adentro. Sirve antes y
 * después del `supabase db push`.
 */
import { readFileSync } from 'node:fs'
import postgres from 'postgres'

const MIGRACION = new URL(
  '../../../supabase/migrations/20260928200000_contactado.sql',
  import.meta.url,
)

function conectar() {
  try {
    process.loadEnvFile('../../.env')
  } catch {
    /* variables del entorno */
  }
  const url = process.env.DATABASE_URL
  if (!url) throw new Error('Falta DATABASE_URL')
  return postgres(url.replace(':6543/', ':5432/'), { max: 1, prepare: false, onnotice: () => {} })
}

const sql = conectar()
let fallas = 0

const check = (titulo: string, obtenido: unknown, esperado: unknown) => {
  const ok = obtenido === esperado
  if (!ok) fallas++
  console.log(`${ok ? '  ok  ' : '  MAL '} ${titulo}  →  obtuve ${obtenido}, esperaba ${esperado}`)
}

const una = <T,>(filas: readonly T[], que: string): T => {
  const f = filas[0]
  if (!f) throw new Error(`la consulta de ${que} no devolvió filas`)
  return f
}

try {
  await sql.begin(async (tx) => {
    const { si } = una(
      await tx<{ si: boolean }[]>`
        select exists (select 1 from information_schema.columns
          where table_schema = 'public' and table_name = 'leads'
            and column_name = 'contactado_en') as si`,
      'migración',
    )
    if (si) {
      console.log('\n(la migración ya está aplicada: se prueba tal cual está)')
    } else {
      await tx.unsafe(readFileSync(MIGRACION, 'utf8'))
      console.log('\n(la migración no estaba: se aplicó dentro de la transacción)')
    }

    /* ── el escenario ── */
    const tenant = async (slug: string) =>
      una(
        await tx<{ id: string }[]>`
          insert into tenants (slug, name, system_prompt, greeting)
          values (${slug}, ${'Prueba ' + slug}, 'prueba', 'hola') returning id`,
        slug,
      )
    const usuario = async (email: string) =>
      una(
        await tx<{ id: string }[]>`
          insert into auth.users
            (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at)
          values ('00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated',
                  ${email}, 'x', now(), now(), now())
          returning id`,
        email,
      )

    const tA = await tenant('cont-prueba-a')
    const tB = await tenant('cont-prueba-b')
    const ownerA = await usuario('cont-owner-a@prueba.local')
    const agentA = await usuario('cont-agent-a@prueba.local')
    const viewerA = await usuario('cont-viewer-a@prueba.local')
    const ownerB = await usuario('cont-owner-b@prueba.local')
    await tx`insert into tenant_members (user_id, tenant_id, rol) values
               (${ownerA.id}, ${tA.id}, 'owner'), (${agentA.id}, ${tA.id}, 'agent'),
               (${viewerA.id}, ${tA.id}, 'viewer'), (${ownerB.id}, ${tB.id}, 'owner')`

    /* Un lead y un pedido del negocio A, escritos como los escribe el core. */
    const sesionLead = 'cont-sesion-lead'
    const lead = una(
      await tx<{ id: string }[]>`
        insert into leads (tenant_id, session_id, rubro, volumen_consultas, tiene_web, nombre, contacto, scoring)
        values (${tA.id}, ${sesionLead}, 'prueba', '10 por día', true, 'Lead Prueba', '351 000 0000', 'tibio')
        returning id`,
      'lead',
    )
    const pedido = una(
      await tx<{ id: string }[]>`
        insert into pedidos (tenant_id, session_id, nombre, contacto, servicio, preferencia)
        values (${tA.id}, 'cont-sesion-pedido', 'Pedido Prueba', '351 111 1111', 'limpieza', 'martes')
        returning id`,
      'pedido',
    )

    const CLAIMS = (id: string) => JSON.stringify({ sub: id, role: 'authenticated' })
    const como = async <T,>(id: string, fn: (s: typeof tx) => Promise<T>) => {
      try {
        return await tx.savepoint(async (s) => {
          await s.unsafe(`set local role authenticated`)
          await s.unsafe(`set local request.jwt.claims = '${CLAIMS(id)}'`)
          return await fn(s as unknown as typeof tx)
        })
      } finally {
        await tx.unsafe(`reset role`)
      }
    }
    const debeFallar = async (titulo: string, codigo: string, fn: () => Promise<unknown>) => {
      let obtenido = 'no falló'
      try {
        await tx.savepoint(async () => {
          await fn()
        })
      } catch (e) {
        obtenido = (e as { code?: string }).code ?? String(e)
      }
      check(titulo, obtenido, codigo)
    }
    const estado = async (tabla: 'leads' | 'pedidos', id: string) =>
      una(
        await tx<{ en: Date | null; por: string | null; nombre: string }[]>`
          select contactado_en as en, contactado_por as por, nombre
            from ${tx(tabla)} where id = ${id}`,
        tabla,
      )

    console.log('\n── QUIÉN PUEDE MARCAR ──')
    /* El agente manda una fecha inventada: la base la reemplaza por la de ahora. */
    const filas = await como(agentA.id, (s) =>
      s`update leads set contactado_en = '2000-01-01' where id = ${lead.id} returning id`)
    check('el agente del negocio marca el lead', filas.length, 1)
    let e = await estado('leads', lead.id)
    check('...y queda firmado con SU id, lo ponga quien lo ponga la base', e.por, agentA.id)
    check('...con la fecha de ahora, no la que mandó', e.en !== null && e.en.getFullYear() > 2000, true)

    await tx`update leads set contactado_en = null where id = ${lead.id}`
    const vistas = await como(viewerA.id, (s) =>
      s`update leads set contactado_en = now() where id = ${lead.id} returning id`)
    check('el que "sólo mira" NO puede marcar (RLS: 0 filas)', vistas.length, 0)
    const ajenas = await como(ownerB.id, (s) =>
      s`update leads set contactado_en = now() where id = ${lead.id} returning id`)
    check('el dueño de OTRO negocio no puede marcar (0 filas)', ajenas.length, 0)
    check('...y el lead sigue pendiente', (await estado('leads', lead.id)).en, null)

    console.log('\n── LO QUE EL PANEL NO PUEDE TOCAR ──')
    await debeFallar('nadie firma a nombre de otro (`contactado_por`)', '42501', () =>
      como(ownerA.id, (s) => s`update leads set contactado_por = ${agentA.id} where id = ${lead.id}`),
    )
    await debeFallar('el agente NO cambia el nombre del lead', '42501', () =>
      como(agentA.id, (s) => s`update leads set nombre = 'otro' where id = ${lead.id}`),
    )
    await debeFallar('el agente NO cambia el contacto del pedido', '42501', () =>
      como(agentA.id, (s) => s`update pedidos set contacto = '000' where id = ${pedido.id}`),
    )
    await debeFallar('nadie borra un lead desde el panel', '42501', () =>
      como(ownerA.id, (s) => s`delete from leads where id = ${lead.id}`),
    )

    console.log('\n── EL SELLO NO SE REESCRIBE ──')
    await como(agentA.id, (s) => s`update leads set contactado_en = now() where id = ${lead.id}`)
    const primero = await estado('leads', lead.id)
    await como(ownerA.id, (s) => s`update leads set contactado_en = now() where id = ${lead.id}`)
    const segundo = await estado('leads', lead.id)
    check('marcarlo de nuevo NO cambia quién lo marcó primero', segundo.por, agentA.id)
    check('...ni cuándo', segundo.en?.getTime(), primero.en?.getTime())

    await como(ownerA.id, (s) => s`update leads set contactado_en = null where id = ${lead.id}`)
    const desmarcado = await estado('leads', lead.id)
    check('desmarcarlo lo vuelve a pendiente', desmarcado.en, null)
    check('...y borra la firma', desmarcado.por, null)

    console.log('\n── EL CORE NO LO PISA ──')
    await como(agentA.id, (s) => s`update leads set contactado_en = now() where id = ${lead.id}`)
    /* El mismo upsert que hace `saveLead` cuando la persona vuelve a escribir. */
    await tx`
      insert into leads (tenant_id, session_id, rubro, volumen_consultas, tiene_web, nombre, contacto, scoring)
      values (${tA.id}, ${sesionLead}, 'prueba', '20 por día', true, 'Lead Prueba', '351 000 0000', 'caliente')
      on conflict (tenant_id, session_id) do update set
        volumen_consultas = excluded.volumen_consultas, scoring = excluded.scoring, updated_at = now()`
    check('el upsert del core deja el tilde como estaba', (await estado('leads', lead.id)).por, agentA.id)

    console.log('\n── LOS PEDIDOS, IGUAL ──')
    await como(ownerA.id, (s) => s`update pedidos set contactado_en = now() where id = ${pedido.id}`)
    check('el dueño marca el pedido, firmado con su id', (await estado('pedidos', pedido.id)).por, ownerA.id)

    throw new Error('ROLLBACK_A_PROPOSITO')
  })
} catch (e) {
  if (!(e instanceof Error) || e.message !== 'ROLLBACK_A_PROPOSITO') {
    console.error('\n❌ la prueba explotó:', e)
    await sql.end()
    process.exit(1)
  }
  console.log('\n(transacción deshecha: no quedó nada en la base)')
}

const quedo = una(
  await sql<{ n: number }[]>`select count(*)::int n from tenants where slug like 'cont-prueba-%'`,
  'limpieza',
)
check('no quedaron tenants de prueba', quedo.n, 0)
await sql.end()

console.log(
  fallas === 0
    ? '\n✅ CONTACTADO FUNCIONA: sólo dueño y agente marcan, la firma la pone la base, y el core no lo pisa.'
    : `\n❌ ${fallas} comprobación(es) fallaron. NO se aplica la migración hasta arreglarlo.`,
)
process.exit(fallas === 0 ? 0 : 1)
