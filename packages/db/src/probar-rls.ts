/**
 * PRUEBA DE ROW LEVEL SECURITY
 *
 *   pnpm --filter @vexteria/db exec tsx src/probar-rls.ts
 *
 * No alcanza con que las políticas EXISTAN: hay que ver que DENIEGUEN. Esta
 * prueba es la que está escrita al final de
 * `supabase/migrations/20260921210100_rls.sql`, y es la que decide si el panel
 * se puede empezar o no.
 *
 * Qué hace:
 *   1. crea dos tenants de prueba y dos usuarios, uno en cada uno;
 *   2. les pone una conversación y un lead a cada tenant;
 *   3. consulta COMO CADA USUARIO y cuenta qué ve;
 *   4. la contraprueba: consulta con la clave de servicio y cuenta qué ve.
 *
 * ⚠️ CORRE CONTRA UNA BASE CON DATOS REALES, así que cada aserción elige a
 * propósito entre dos mediciones y NO se pueden intercambiar:
 *
 *   · el usuario común se mide SIN filtrar, contra toda la base. Tiene que ver
 *     exactamente 1, así que si una política dejara escapar una fila de un
 *     tenant real, acá se ve.
 *   · el staff y la clave de servicio se miden FILTRANDO por los dos tenants
 *     de prueba, más una comprobación de que ven algo más que eso. Un total
 *     absoluto acá sólo valdría con la base vacía.
 *
 * Esto último es lo que rompió el 2026-09-24: la prueba esperaba 2 y la base
 * ya tenía 6 tenants y 77 conversaciones. No fallaba RLS, fallaba la aserción.
 *
 * TODO PASA DENTRO DE UNA TRANSACCIÓN QUE SE DESHACE AL FINAL. No queda nada
 * en la base: ni tenants, ni usuarios, ni conversaciones.
 *
 * POR QUÉ SE CONECTA AL PUERTO 5432 Y NO AL 6543
 *
 * La prueba necesita `set local role` y `set local request.jwt.claims`, que
 * son ajustes de SESIÓN. El pooler en modo transacción (6543) reparte cada
 * sentencia y esos ajustes se perderían. El de sesión (5432) mantiene la
 * conexión. Es el único lugar del proyecto que usa 5432 a propósito.
 *
 * CÓMO SE SIMULA UN USUARIO
 *
 * `auth.uid()` de Supabase lee el `sub` de `request.jwt.claims`. Poniendo esa
 * variable a mano se consulta exactamente como lo haría el panel con el JWT
 * de ese usuario, sin tener que registrarlo ni confirmar un mail.
 */
import postgres from 'postgres'

/** Lo que ve un usuario común: SÓLO su tenant. Esta cuenta va SIN filtrar a
    propósito, contra toda la base: si una política dejara filtrar una fila de
    un tenant real, el número se iría a más de 1 y la prueba lo cazaría. */
const ESPERADO_PROPIO = 1

/** Lo que ven el staff y la clave de servicio: LOS DOS tenants de prueba.
    Esas dos cuentas SÍ van filtradas por los tenants de prueba, y no es por
    comodidad: la base tiene los datos reales (4 tenants, decenas de
    conversaciones), así que un `count(*)` absoluto valdría sólo con la base
    vacía y quedaría viejo en cuanto entrara una fila. Además producción está
    viva: una conversación que caiga durante los ~11 s de la prueba ensuciaría
    un total absoluto. Lo que hay que verificar acá no es «ve 77
    conversaciones», es «ve LAS DOS y no una sola». */
const ESPERADO_AMBOS = 2

function main() {
  try {
    process.loadEnvFile('../../.env')
  } catch {
    /* variables del entorno */
  }

  const url = process.env.DATABASE_URL
  if (!url) throw new Error('Falta DATABASE_URL')
  /* el pooler de sesión: ver el comentario de arriba */
  const sesion = url.replace(':6543/', ':5432/')

  return postgres(sesion, { max: 1, prepare: false })
}

const sql = main()
let fallas = 0

/** La primera fila, o un error con nombre. Mejor que `!`: si la consulta no
    devolvió nada, el mensaje dice CUÁL fue. */
const una = <T,>(filas: readonly T[], que: string): T => {
  const f = filas[0]
  if (!f) throw new Error(`la consulta de ${que} no devolvió filas`)
  return f
}

const check = (titulo: string, obtenido: unknown, esperado: unknown) => {
  const ok = obtenido === esperado
  if (!ok) fallas++
  console.log(`${ok ? '  ok  ' : '  MAL '} ${titulo}  →  obtuve ${obtenido}, esperaba ${esperado}`)
}

/* OJO: acá va SQL crudo, así que los nombres son los de la BASE
   (`system_prompt`), no los de TypeScript (`systemPrompt`). Drizzle traduce
   entre los dos, pero esta prueba no pasa por Drizzle. */
const tenantDePrueba = (slug: string) => ({
  slug,
  name: `Prueba ${slug}`,
  system_prompt: 'prueba',
  greeting: 'hola',
})

try {
  await sql.begin(async (tx) => {
    console.log('\n── preparando dos tenants y dos usuarios ──')

    const tA = una(await tx<{ id: string }[]>`
      insert into tenants ${tx(tenantDePrueba('rls-prueba-a'))} returning id`, 'tenant A')
    const tB = una(await tx<{ id: string }[]>`
      insert into tenants ${tx(tenantDePrueba('rls-prueba-b'))} returning id`, 'tenant B')
    console.log('  tenants creados')

    /* Los usuarios van directo a auth.users. El trigger `crear_perfil` de la
       migración tiene que crearles el perfil solo: si no lo hace, la prueba
       lo detecta más abajo. */
    const uA = una(await tx<{ id: string }[]>`
      insert into auth.users (instance_id, id, aud, role, email, encrypted_password, created_at, updated_at)
      values ('00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated',
              'rls-a@prueba.local', 'x', now(), now())
      returning id`, 'usuario A')
    const uB = una(await tx<{ id: string }[]>`
      insert into auth.users (instance_id, id, aud, role, email, encrypted_password, created_at, updated_at)
      values ('00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated',
              'rls-b@prueba.local', 'x', now(), now())
      returning id`, 'usuario B')
    console.log('  usuarios creados')

    const perfiles = una(await tx<{ n: number }[]>`
      select count(*)::int as n from profiles where id in (${uA.id}, ${uB.id})`, 'perfiles')
    check('el trigger creó los 2 perfiles', perfiles.n, 2)

    await tx`insert into tenant_members (user_id, tenant_id, rol)
             values (${uA.id}, ${tA.id}, 'owner'), (${uB.id}, ${tB.id}, 'owner')`
    console.log('  membresías: A→tenant A, B→tenant B')

    /* una conversación y un lead por tenant */
    for (const t of [tA, tB]) {
      await tx`insert into conversations (tenant_id, session_id)
               values (${t.id}, gen_random_uuid())`
      await tx`insert into leads
                 (tenant_id, session_id, rubro, volumen_consultas, tiene_web, nombre, contacto, scoring)
               values
                 (${t.id}, gen_random_uuid()::text, 'prueba', '10 por día', true,
                  'Prueba RLS', 'rls@prueba.local', 'tibio')`
    }
    console.log('  1 conversación y 1 lead por tenant')

    /* Los dos tenants que creó esta prueba. Las cuentas del staff y de la clave
       de servicio se filtran por acá: ver el comentario de ESPERADO_AMBOS. */
    const idsDePrueba = [tA.id, tB.id]

    /* ── la prueba: consultar como cada usuario ──
       Devuelve las dos mediciones: `conv`/`lead`/`ten` son la cuenta ABSOLUTA
       (toda la base) y `convDePrueba`/`tenDePrueba` sólo las filas de esta
       prueba. Cada aserción usa la que le corresponde. */
    const comoUsuario = async (id: string) => {
      await tx.unsafe(`set local role authenticated`)
      await tx.unsafe(`set local request.jwt.claims = '${JSON.stringify({ sub: id, role: 'authenticated' })}'`)
      const conv = una(await tx<{ n: number }[]>`select count(*)::int as n from conversations`, 'conversaciones')
      const lead = una(await tx<{ n: number }[]>`select count(*)::int as n from leads`, 'leads')
      const ten = una(await tx<{ n: number }[]>`select count(*)::int as n from tenants`, 'tenants')
      const convDePrueba = una(await tx<{ n: number }[]>`
        select count(*)::int as n from conversations where tenant_id in ${tx(idsDePrueba)}`, 'conversaciones de prueba')
      const tenDePrueba = una(await tx<{ n: number }[]>`
        select count(*)::int as n from tenants where id in ${tx(idsDePrueba)}`, 'tenants de prueba')
      await tx.unsafe(`reset role`)
      await tx.unsafe(`set local request.jwt.claims = ''`)
      return {
        conv: conv.n,
        lead: lead.n,
        ten: ten.n,
        convDePrueba: convDePrueba.n,
        tenDePrueba: tenDePrueba.n,
      }
    }

    console.log('\n── LA PRUEBA: cada uno tiene que ver SÓLO lo suyo ──')
    const vistaA = await comoUsuario(uA.id)
    check('usuario A ve 1 conversación', vistaA.conv, ESPERADO_PROPIO)
    check('usuario A ve 1 lead', vistaA.lead, ESPERADO_PROPIO)
    check('usuario A ve 1 tenant', vistaA.ten, ESPERADO_PROPIO)

    const vistaB = await comoUsuario(uB.id)
    check('usuario B ve 1 conversación', vistaB.conv, ESPERADO_PROPIO)
    check('usuario B ve 1 lead', vistaB.lead, ESPERADO_PROPIO)
    check('usuario B ve 1 tenant', vistaB.ten, ESPERADO_PROPIO)

    /* ── el staff de Vexter ve todo ── */
    console.log('\n── el staff de Vexter tiene que ver LOS DOS ──')
    await tx`update profiles set es_staff = true where id = ${uA.id}`
    const vistaStaff = await comoUsuario(uA.id)
    check('A, ahora staff, ve los 2 tenants de prueba', vistaStaff.tenDePrueba, ESPERADO_AMBOS)
    check('A, ahora staff, ve las 2 conversaciones de prueba', vistaStaff.convDePrueba, ESPERADO_AMBOS)
    /* Y que además haya dejado de estar encerrado en su propio tenant: como
       staff tiene que ver MÁS que antes, no exactamente 2. */
    check('A, ahora staff, ve más que su propio tenant', vistaStaff.ten > ESPERADO_PROPIO, true)

    /* ── LA CONTRAPRUEBA, la que más se olvida ──
       Con la clave de servicio (sin rol `authenticated`) tienen que venir
       TODAS. Si acá también filtrara, el core empezaría a fallar en
       producción: atiende a un visitante anónimo y no tiene `auth.uid()`. */
    console.log('\n── CONTRAPRUEBA: con clave de servicio tiene que ver TODO ──')
    const servConv = una(await tx<{ n: number }[]>`
      select count(*)::int as n from conversations where tenant_id in ${tx(idsDePrueba)}`, 'conversaciones (servicio)')
    const servTen = una(await tx<{ n: number }[]>`
      select count(*)::int as n from tenants where id in ${tx(idsDePrueba)}`, 'tenants (servicio)')
    check('servicio ve las 2 conversaciones de prueba', servConv.n, ESPERADO_AMBOS)
    check('servicio ve los 2 tenants de prueba', servTen.n, ESPERADO_AMBOS)
    /* La contraprueba de la contraprueba: con clave de servicio NO puede estar
       filtrando, así que tiene que ver los tenants reales además de los 2 de
       prueba. Si esto da igual a 2, RLS se está aplicando donde no debe y el
       core va a empezar a fallar en producción. */
    const servTotal = una(await tx<{ n: number }[]>`select count(*)::int as n from tenants`, 'tenants totales (servicio)')
    check('servicio ve además los tenants reales', servTotal.n > ESPERADO_AMBOS, true)

    /* se deshace todo: no queda nada en la base */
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

const quedo = una(await sql<{ n: number }[]>`
  select count(*)::int as n from tenants where slug like 'rls-prueba-%'`, 'limpieza')
check('no quedaron tenants de prueba', quedo.n, 0)

await sql.end()

console.log(fallas === 0
  ? '\n✅ RLS FUNCIONA: cada uno ve sólo lo suyo, el staff ve todo, y el servicio no filtra.'
  : `\n❌ ${fallas} comprobación(es) fallaron. NO se empieza el panel hasta arreglarlo.`)
process.exit(fallas === 0 ? 0 : 1)
