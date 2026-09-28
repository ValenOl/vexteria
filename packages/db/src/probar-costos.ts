/**
 * PRUEBA DE QUE LOS COSTOS Y LA CONFIGURACIÓN NO SE ESCAPAN
 *
 *   pnpm probar:costos
 *
 * Verifica `supabase/migrations/20260928220000_cerrar_costos_y_config.sql`:
 *   · un dueño CLIENTE no lee costos ni tokens, ni el prompt, ni los topes;
 *   · no se edita su propia configuración;
 *   · el staff sí ve los costos, por la función;
 *   · y las consultas que hace HOY el panel siguen andando (es lo que más fácil
 *     se rompe con privilegios de columna: un `select` de una columna quitada
 *     falla entero).
 *
 * Mismo patrón que las otras: transacción que se deshace, y la migración se
 * aplica adentro si falta. Sirve antes y después del `supabase db push`.
 */
import { readFileSync } from 'node:fs'
import postgres from 'postgres'

const MIGRACION = new URL(
  '../../../supabase/migrations/20260928220000_cerrar_costos_y_config.sql',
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
      await tx<{ si: boolean }[]>`select to_regprocedure('public.costos_del_negocio(uuid,integer)') is not null as si`,
      'migración',
    )
    if (si) {
      console.log('\n(la migración ya está aplicada: se prueba tal cual está)')
    } else {
      await tx.unsafe(readFileSync(MIGRACION, 'utf8'))
      console.log('\n(la migración no estaba: se aplicó dentro de la transacción)')
    }

    /* ── el escenario: un negocio con una charla, un mensaje con costo y un
       día de uso; un dueño cliente y un staff ── */
    const t = una(
      await tx<{ id: string }[]>`
        insert into tenants (slug, name, system_prompt, greeting, daily_cost_cap_usd)
        values ('costos-prueba', 'Prueba costos', 'PROMPT SECRETO', 'hola', 3) returning id`,
      'tenant',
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
    const cliente = await usuario('costos-cliente@prueba.local')
    const staff = await usuario('costos-staff@prueba.local')
    await tx`update profiles set es_staff = true where id = ${staff.id}`
    await tx`insert into tenant_members (user_id, tenant_id, rol) values (${cliente.id}, ${t.id}, 'owner')`

    const conv = una(
      await tx<{ id: string }[]>`
        insert into conversations (tenant_id, session_id) values (${t.id}, gen_random_uuid()) returning id`,
      'charla',
    )
    await tx`insert into messages (conversation_id, role, content, tokens_in, tokens_out, cost_usd)
             values (${conv.id}, 'user', 'hola', 100, 50, 0.0042)`
    await tx`insert into usage_daily (tenant_id, day, conversations, messages, tokens_in, tokens_out, cost_usd)
             values (${t.id}, current_date, 1, 1, 100, 50, 0.0042)`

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

    console.log('\n── UN DUEÑO CLIENTE NO LEE COSTOS ──')
    await debeFallar('no lee `usage_daily.cost_usd`', () =>
      como(cliente.id, (s) => s`select cost_usd from usage_daily`))
    await debeFallar('no lee `messages.cost_usd`', () =>
      como(cliente.id, (s) => s`select cost_usd from messages`))
    await debeFallar('no lee los tokens de `messages`', () =>
      como(cliente.id, (s) => s`select tokens_in from messages`))
    await debeFallar('no puede llamar a la función de costos', () =>
      como(cliente.id, (s) => s`select costos_del_negocio(${t.id})`))

    console.log('\n── NI LA CONFIGURACIÓN DE SU NEGOCIO ──')
    await debeFallar('no lee el `system_prompt`', () =>
      como(cliente.id, (s) => s`select system_prompt from tenants where id = ${t.id}`))
    await debeFallar('no lee el tope de gasto', () =>
      como(cliente.id, (s) => s`select daily_cost_cap_usd from tenants where id = ${t.id}`))
    await debeFallar('NO se sube el tope de gasto', () =>
      como(cliente.id, (s) => s`update tenants set daily_cost_cap_usd = 9999 where id = ${t.id}`))
    await debeFallar('NO se cambia el modelo', () =>
      como(cliente.id, (s) => s`update tenants set model = 'otro' where id = ${t.id}`))
    await debeFallar('NO inventa costos al escribir un mensaje', () =>
      como(cliente.id, (s) =>
        s`insert into messages (conversation_id, role, content, cost_usd) values (${conv.id}, 'assistant', 'x', 99)`))

    console.log('\n── LO QUE HACE HOY EL PANEL, SIGUE ANDANDO ──')
    check(
      'lee id, slug y name de su negocio',
      (await como(cliente.id, (s) => s`select id, slug, name from tenants where id = ${t.id}`)).length,
      1,
    )
    check(
      'la bandeja: charla con el nombre del negocio (el embed tenants(name, slug))',
      (await como(cliente.id, (s) =>
        s`select c.id, t.name, t.slug from conversations c join tenants t on t.id = c.tenant_id
           where c.id = ${conv.id}`)).length,
      1,
    )
    check(
      'la bandeja: los mensajes con las columnas que pide',
      (await como(cliente.id, (s) =>
        s`select id, role, content, created_at, autor_id from messages where conversation_id = ${conv.id}`)).length,
      1,
    )
    check(
      'la cartera: contar mensajes (messages(count))',
      una(await como(cliente.id, (s) =>
        s<{ n: number }[]>`select count(*)::int n from messages where conversation_id = ${conv.id}`), 'count').n,
      1,
    )
    check(
      'contar negocios, como `probar:rls`',
      una(await como(cliente.id, (s) => s<{ n: number }[]>`select count(*)::int n from tenants`), 'count').n,
      1,
    )
    const respuesta = await como(cliente.id, (s) =>
      s`insert into messages (conversation_id, role, content, autor_id)
        values (${conv.id}, 'assistant', 'te contesto yo', ${cliente.id}) returning 1`)
    check('la caja de respuesta sigue escribiendo', respuesta.length, 1)

    console.log('\n── EL STAFF SÍ VE LOS COSTOS ──')
    const costos = una(
      await como(staff.id, (s) => s<{ c: { costo_usd: number; tope_diario_usd: number; mensajes: number } }[]>`
        select costos_del_negocio(${t.id}) as c`),
      'costos staff',
    ).c
    check('la función le devuelve el costo', Number(costos.costo_usd), 0.0042)
    check('...el tope diario', Number(costos.tope_diario_usd), 3)
    check('...y los mensajes', Number(costos.mensajes), 1)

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
  await sql<{ n: number }[]>`select count(*)::int n from tenants where slug = 'costos-prueba'`,
  'limpieza',
)
check('no quedó el tenant de prueba', quedo.n, 0)
await sql.end()

console.log(
  fallas === 0
    ? '\n✅ COSTOS CERRADOS: un cliente no lee costos ni configuración, no se la edita, y el panel sigue andando.'
    : `\n❌ ${fallas} comprobación(es) fallaron. NO se aplica la migración hasta arreglarlo.`,
)
process.exit(fallas === 0 ? 0 : 1)
