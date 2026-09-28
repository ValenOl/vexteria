/**
 * PRUEBA DEL BORRADO AUTOMÁTICO A LOS 12 MESES
 *
 *   pnpm probar:borrado
 *
 * Verifica `supabase/migrations/20260928260000_borrado_automatico.sql`: que se
 * borre lo vencido, que NO se borre lo que tiene actividad (incluido un
 * contacto viejo que el negocio marcó hace poco), que ningún usuario pueda
 * dispararlo, y que quede programado.
 *
 * Arma datos "viejos" poniéndoles fechas de hace 13 meses. Todo en una
 * transacción que se deshace; si la migración falta, se aplica adentro. Los
 * datos reales no corren riesgo: son todos de menos de 12 meses, y además la
 * transacción se deshace.
 */
import { readFileSync } from 'node:fs'
import postgres from 'postgres'

const MIGRACION = new URL(
  '../../../supabase/migrations/20260928260000_borrado_automatico.sql',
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
      await tx<{ si: boolean }[]>`select to_regprocedure('public.borrar_datos_vencidos(integer)') is not null as si`,
      'migración',
    )
    if (si) {
      console.log('\n(la migración ya está aplicada: se prueba tal cual está)')
    } else {
      await tx.unsafe(readFileSync(MIGRACION, 'utf8'))
      console.log('\n(la migración no estaba: se aplicó dentro de la transacción)')
    }

    /* Lo real, antes: al final se compara que no se haya tocado nada. */
    const contar = async () =>
      una(
        await tx<{ c: number; m: number; l: number; p: number }[]>`
          select (select count(*) from conversations)::int c, (select count(*) from messages)::int m,
                 (select count(*) from leads)::int l, (select count(*) from pedidos)::int p`,
        'conteo',
      )
    const antes = await contar()

    const t = una(
      await tx<{ id: string }[]>`
        insert into tenants (slug, name, system_prompt, greeting)
        values ('borrado-prueba', 'Prueba borrado', 'prueba', 'hola') returning id`,
      'tenant',
    )
    const hace = (meses: number) => `now() - interval '${meses} months'`

    /** Una sesión completa: charla con 2 mensajes, lead y pedido, con la
        actividad de cada parte hace los meses indicados. */
    const sesion = async (nombre: string, charlaMeses: number, leadMeses: number, contactadoMeses?: number) => {
      const s = una(await tx<{ s: string }[]>`select gen_random_uuid()::text s`, 'uuid').s
      const conv = una(
        await tx.unsafe<{ id: string }[]>(
          `insert into conversations (tenant_id, session_id, started_at, last_message_at)
           values ('${t.id}', '${s}', ${hace(charlaMeses)}, ${hace(charlaMeses)}) returning id`,
        ),
        'charla',
      )
      await tx.unsafe(
        `insert into messages (conversation_id, role, content, created_at)
         values ('${conv.id}', 'user', 'hola', ${hace(charlaMeses)}), ('${conv.id}', 'assistant', 'hola!', ${hace(charlaMeses)})`,
      )
      await tx.unsafe(
        `insert into leads (tenant_id, session_id, rubro, volumen_consultas, tiene_web, nombre, contacto, scoring, created_at, updated_at, contactado_en)
         values ('${t.id}', '${s}', 'prueba', '10', true, '${nombre}', '351 000 0000', 'tibio',
                 ${hace(leadMeses)}, ${hace(leadMeses)}, ${contactadoMeses === undefined ? 'null' : hace(contactadoMeses)})`,
      )
      await tx.unsafe(
        `insert into pedidos (tenant_id, session_id, nombre, contacto, servicio, preferencia, created_at, updated_at)
         values ('${t.id}', '${s}', '${nombre}', '351 000 0000', 'prueba', 'martes', ${hace(leadMeses)}, ${hace(leadMeses)})`,
      )
      return { s, conv: conv.id }
    }

    const vieja = await sesion('Vieja', 13, 13)
    const contactadaHacePoco = await sesion('Vieja pero contactada', 13, 13, 2)
    const reciente = await sesion('Reciente', 1, 1)
    const casi = await sesion('Once meses', 11, 11)

    /* Un lead suelto (sin charla) viejo, y uno reciente. */
    await tx.unsafe(
      `insert into leads (tenant_id, session_id, rubro, volumen_consultas, tiene_web, nombre, contacto, scoring, created_at, updated_at)
       values ('${t.id}', 'suelto-viejo', 'x', '1', false, 'Suelto viejo', '1', 'frio', ${hace(14)}, ${hace(14)}),
              ('${t.id}', 'suelto-nuevo', 'x', '1', false, 'Suelto nuevo', '1', 'frio', ${hace(2)}, ${hace(2)})`,
    )

    /* Ingresos: uno de hace 13 meses y uno de hace 11. */
    const u = una(
      await tx<{ id: string }[]>`
        insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at)
        values ('00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated',
                'borrado@prueba.local', 'x', now(), now(), now()) returning id`,
      'usuario',
    )
    await tx.unsafe(
      `insert into ingresos (user_id, creado_en) values ('${u.id}', ${hace(13)}), ('${u.id}', ${hace(11)})`,
    )

    /* Invitaciones: vencida hace 40 días y vencida hace 5. */
    await tx.unsafe(
      `insert into invitaciones (tenant_id, email, invitada_por, vence_en) values
       ('${t.id}', 'vencida-hace-mucho@prueba.local', '${u.id}', now() - interval '40 days'),
       ('${t.id}', 'vencida-hace-poco@prueba.local', '${u.id}', now() - interval '5 days')`,
    )

    const hay = async (tabla: string, donde: string) =>
      una(await tx.unsafe<{ n: number }[]>(`select count(*)::int n from ${tabla} where ${donde}`), tabla).n

    console.log('\n── NADIE LO DISPARA DESDE EL PANEL ──')
    let obtenido = 'no falló'
    try {
      await tx.savepoint(async (s) => {
        await s.unsafe(`set local role authenticated`)
        await s`select public.borrar_datos_vencidos(12)`
      })
    } catch (e) {
      obtenido = (e as { code?: string }).code ?? String(e)
    }
    await tx.unsafe(`reset role`)
    check('un usuario no puede correr el borrado', obtenido, '42501')

    console.log('\n── LO QUE SE BORRA ──')
    const r = una(
      await tx<{ r: Record<string, number> }[]>`select public.borrar_datos_vencidos(12) as r`,
      'borrado',
    ).r
    check('la sesión de hace 13 meses: su charla', await hay('conversations', `id = '${vieja.conv}'`), 0)
    check('...sus mensajes (en cascada)', await hay('messages', `conversation_id = '${vieja.conv}'`), 0)
    check('...su lead', await hay('leads', `session_id = '${vieja.s}'`), 0)
    check('...y su pedido', await hay('pedidos', `session_id = '${vieja.s}'`), 0)
    check('el lead suelto de hace 14 meses', await hay('leads', `session_id = 'suelto-viejo'`), 0)
    check('el ingreso de hace 13 meses', await hay('ingresos', `user_id = '${u.id}' and creado_en < now() - interval '12 months'`), 0)
    check('la invitación vencida hace 40 días', await hay('invitaciones', `email = 'vencida-hace-mucho@prueba.local'`), 0)

    console.log('\n── LO QUE NO SE BORRA ──')
    check('charla vieja cuyo contacto se marcó hace 2 meses', await hay('conversations', `id = '${contactadaHacePoco.conv}'`), 1)
    check('...ni su lead', await hay('leads', `session_id = '${contactadaHacePoco.s}'`), 1)
    check('la sesión de hace 1 mes', await hay('conversations', `id = '${reciente.conv}'`), 1)
    check('la sesión de hace 11 meses', await hay('conversations', `id = '${casi.conv}'`), 1)
    check('...con sus mensajes', await hay('messages', `conversation_id = '${casi.conv}'`), 2)
    check('el lead suelto de hace 2 meses', await hay('leads', `session_id = 'suelto-nuevo'`), 1)
    check('el ingreso de hace 11 meses', await hay('ingresos', `user_id = '${u.id}'`), 1)
    check('la invitación vencida hace 5 días', await hay('invitaciones', `email = 'vencida-hace-poco@prueba.local'`), 1)

    console.log('\n── LO QUE INFORMA ──')
    check('cuenta 1 charla', r.charlas, 1)
    check('cuenta 2 mensajes', r.mensajes, 2)
    check('cuenta 2 leads (el de la sesión y el suelto)', r.leads, 2)
    check('cuenta 1 pedido', r.pedidos, 1)
    check('deja una fila en `borrados`', await hay('borrados', `corrio_en = now()`), 1)

    console.log('\n── LOS DATOS REALES, INTACTOS ──')
    /* Se sacan los de prueba que quedaron vivos y se compara con el antes. */
    await tx`delete from tenants where id = ${t.id}`
    const despues = await contar()
    check('mismas charlas reales que antes', despues.c, antes.c)
    check('mismos mensajes reales', despues.m, antes.m)
    check('mismos leads reales', despues.l, antes.l)
    check('mismos pedidos reales', despues.p, antes.p)

    console.log('\n── QUEDA PROGRAMADO ──')
    const job = una(
      await tx<{ n: number; horario: string | null }[]>`
        select count(*)::int n, max(schedule) horario from cron.job where jobname = 'borrar-datos-vencidos'`,
      'cron',
    )
    check('el trabajo diario existe', job.n, 1)
    check('...a las 06:00 UTC (3 de la mañana en Argentina)', job.horario, '0 6 * * *')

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
  await sql<{ n: number }[]>`select count(*)::int n from tenants where slug = 'borrado-prueba'`,
  'limpieza',
)
check('no quedó el tenant de prueba', quedo.n, 0)
await sql.end()

console.log(
  fallas === 0
    ? '\n✅ BORRADO FUNCIONA: borra lo vencido, respeta lo que tiene actividad, nadie lo dispara a mano y corre todos los días.'
    : `\n❌ ${fallas} comprobación(es) fallaron. NO se aplica la migración hasta arreglarlo.`,
)
process.exit(fallas === 0 ? 0 : 1)
