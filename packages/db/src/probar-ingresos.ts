/**
 * PRUEBA DEL HISTORIAL DE INGRESOS
 *
 *   pnpm probar:ingresos
 *
 * Verifica `supabase/migrations/20260928240000_ingresos.sql`:
 *   · cada sesión nueva deja un ingreso;
 *   · cada uno ve el suyo, el dueño el de su equipo, el staff todos, y nadie
 *     el de un negocio ajeno;
 *   · la IP no le llega al panel y nadie escribe el historial a mano;
 *   · y lo más importante: SI EL REGISTRO FALLA, EL LOGIN PASA IGUAL.
 *
 * Mismo patrón que las otras: transacción que se deshace, y la migración se
 * aplica adentro si falta.
 */
import { readFileSync } from 'node:fs'
import postgres from 'postgres'

const MIGRACION = new URL('../../../supabase/migrations/20260928240000_ingresos.sql', import.meta.url)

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
      await tx<{ si: boolean }[]>`select to_regclass('public.ingresos') is not null as si`,
      'migración',
    )
    if (si) {
      console.log('\n(la migración ya está aplicada: se prueba tal cual está)')
    } else {
      await tx.unsafe(readFileSync(MIGRACION, 'utf8'))
      console.log('\n(la migración no estaba: se aplicó dentro de la transacción)')
    }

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
    /** Lo que hace GoTrue cuando alguien entra: una fila nueva en auth.sessions. */
    const entrar = (userId: string, agente: string) =>
      tx`insert into auth.sessions (id, user_id, created_at, updated_at, user_agent, ip)
         values (gen_random_uuid(), ${userId}, now(), now(), ${agente}, '200.45.10.1')`

    const tA = await tenant('ing-prueba-a')
    const tB = await tenant('ing-prueba-b')
    const ownerA = await usuario('ing-owner-a@prueba.local')
    const agentA = await usuario('ing-agent-a@prueba.local')
    const ownerB = await usuario('ing-owner-b@prueba.local')
    const staff = await usuario('ing-staff@prueba.local')
    await tx`update profiles set es_staff = true where id = ${staff.id}`
    await tx`insert into tenant_members (user_id, tenant_id, rol) values
               (${ownerA.id}, ${tA.id}, 'owner'), (${agentA.id}, ${tA.id}, 'agent'),
               (${ownerB.id}, ${tB.id}, 'owner')`

    console.log('\n── CADA INGRESO QUEDA REGISTRADO ──')
    await entrar(agentA.id, 'Mozilla/5.0 (iPhone)')
    await entrar(agentA.id, 'Mozilla/5.0 (Windows NT 10.0)')
    await entrar(ownerA.id, 'Mozilla/5.0 (Macintosh)')
    await entrar(ownerB.id, 'Mozilla/5.0 (Linux; Android)')
    const deAgente = una(
      await tx<{ n: number; agente: string }[]>`
        select count(*)::int n, max(user_agent) agente from ingresos where user_id = ${agentA.id}`,
      'ingresos agente',
    )
    check('dos sesiones del agente = dos ingresos', deAgente.n, 2)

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
    const cuantos = (quien: string, deQuien: string) =>
      como(quien, async (s) =>
        una(await s<{ n: number }[]>`select count(*)::int n from ingresos where user_id = ${deQuien}`, 'ver').n)
    const debeFallar = async (titulo: string, fn: () => Promise<unknown>) => {
      let obtenido = 'no falló'
      try {
        await tx.savepoint(async () => {
          await fn()
        })
      } catch (e) {
        obtenido = (e as { code?: string }).code ?? String(e)
      }
      check(titulo, obtenido, '42501')
    }

    console.log('\n── QUIÉN VE QUÉ ──')
    check('el agente ve los suyos', await cuantos(agentA.id, agentA.id), 2)
    check('el agente NO ve los del dueño', await cuantos(agentA.id, ownerA.id), 0)
    check('el dueño ve los de su agente', await cuantos(ownerA.id, agentA.id), 2)
    check('el dueño de OTRO negocio no los ve', await cuantos(ownerB.id, agentA.id), 0)
    check('el staff ve los de cualquiera', await cuantos(staff.id, ownerB.id), 1)

    console.log('\n── LO QUE EL PANEL NO PUEDE ──')
    await debeFallar('la IP no le llega al panel', () =>
      como(ownerA.id, (s) => s`select ip from ingresos`))
    await debeFallar('nadie inventa un ingreso', () =>
      como(ownerA.id, (s) => s`insert into ingresos (user_id) values (${agentA.id})`))
    await debeFallar('nadie borra el historial', () =>
      como(ownerA.id, (s) => s`delete from ingresos where user_id = ${agentA.id}`))

    console.log('\n── SI EL REGISTRO FALLA, EL LOGIN PASA IGUAL ──')
    /* Se rompe el registro a propósito: una restricción que rechaza toda fila. */
    await tx`alter table ingresos add constraint rompe_a_proposito check (false) not valid`
    let entro = 'no'
    try {
      await tx.savepoint(async () => {
        await entrar(ownerB.id, 'Mozilla/5.0 (roto)')
        entro = 'sí'
      })
    } catch (e) {
      entro = `falló: ${(e as Error).message}`
    }
    check('con el registro roto, la sesión se crea igual', entro, 'sí')
    await tx`alter table ingresos drop constraint rompe_a_proposito`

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
  await sql<{ n: number }[]>`select count(*)::int n from tenants where slug like 'ing-prueba-%'`,
  'limpieza',
)
check('no quedaron tenants de prueba', quedo.n, 0)
await sql.end()

console.log(
  fallas === 0
    ? '\n✅ INGRESOS FUNCIONA: cada ingreso queda, cada uno ve lo que le toca, y el login nunca depende del registro.'
    : `\n❌ ${fallas} comprobación(es) fallaron. NO se aplica la migración hasta arreglarlo.`,
)
process.exit(fallas === 0 ? 0 : 1)
