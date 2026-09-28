/**
 * PRUEBA DE LAS INVITACIONES
 *
 *   pnpm probar:invitaciones
 *
 * Verifica `supabase/migrations/20260928120000_invitaciones.sql`. Igual que
 * `probar-rls.ts`, no alcanza con que las políticas y los triggers EXISTAN: hay
 * que ver que DENIEGUEN, y que un mail sin confirmar NO entre a un negocio.
 *
 * TODO PASA DENTRO DE UNA TRANSACCIÓN QUE SE DESHACE AL FINAL. Si la migración
 * todavía no está aplicada, la prueba la aplica adentro de esa misma
 * transacción, así que sirve tanto ANTES de hacer `supabase db push` (para
 * saber si es seguro) como DESPUÉS (para saber que quedó bien).
 *
 * CADA CASO QUE TIENE QUE FALLAR VA EN SU PROPIO SAVEPOINT. Si una sentencia
 * falla, Postgres aborta la transacción entera y todo lo que sigue miente:
 * el savepoint deshace sólo ese caso y deja seguir.
 *
 * Se conecta al 5432 (pooler de sesión) por lo mismo que `probar-rls.ts`:
 * necesita `set local role`, que es un ajuste de sesión.
 *
 * ⚠️ Toma un lock corto sobre `auth.users` mientras crea los triggers, hasta el
 * rollback. Son unos segundos: no correrla en un momento de mucho registro.
 */
import { readFileSync } from 'node:fs'
import postgres from 'postgres'

/* Las migraciones que prueba este archivo, en orden, cada una con la consulta
   que dice si ya está aplicada. Las que falten se aplican dentro de la
   transacción que se deshace, así que la prueba sirve antes y después del
   `supabase db push`. */
const MIGRACIONES = [
  {
    archivo: '20260928120000_invitaciones.sql',
    aplicada: `select to_regclass('public.invitaciones') is not null as si`,
  },
  {
    archivo: '20260928160000_invitaciones_por_mail.sql',
    aplicada: `select exists (select 1 from information_schema.columns
                where table_schema = 'public' and table_name = 'tenant_members'
                  and column_name = 'aceptada_en') as si`,
  },
  {
    archivo: '20260928180000_bienvenida_en_profiles.sql',
    aplicada: `select exists (select 1 from information_schema.columns
                where table_schema = 'public' and table_name = 'profiles'
                  and column_name = 'bienvenida_pendiente') as si`,
  },
]
const migracion = (archivo: string) =>
  new URL(`../../../supabase/migrations/${archivo}`, import.meta.url)

function conectar() {
  try {
    process.loadEnvFile('../../.env')
  } catch {
    /* variables del entorno */
  }
  const url = process.env.DATABASE_URL
  if (!url) throw new Error('Falta DATABASE_URL')
  /* `onnotice` vacío: los "trigger ... does not exist, skipping" de la
     migración son ruido esperado y taparon la salida de la prueba. */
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

const CLAIMS = (id: string) => JSON.stringify({ sub: id, role: 'authenticated' })

try {
  await sql.begin(async (tx) => {
    /* ── las migraciones: se aplican sólo las que todavía no están ── */
    console.log('')
    for (const m of MIGRACIONES) {
      const { si } = una(await tx.unsafe<{ si: boolean }[]>(m.aplicada), m.archivo)
      if (si) {
        console.log(`(${m.archivo}: ya aplicada, se prueba tal cual está)`)
      } else {
        await tx.unsafe(readFileSync(migracion(m.archivo), 'utf8'))
        console.log(`(${m.archivo}: no estaba, se aplicó dentro de la transacción)`)
      }
    }

    /* ── el escenario ──
       Los usuarios se crean como el rol de la conexión, NO como
       `supabase_auth_admin`: por eso el trigger `exigir_invitacion` no los
       frena y se pueden armar a mano. Es justo lo que hay que dejar
       funcionando para los scripts de mantenimiento. */
    const tenant = async (slug: string) =>
      una(
        await tx<{ id: string }[]>`
          insert into tenants (slug, name, system_prompt, greeting)
          values (${slug}, ${'Prueba ' + slug}, 'prueba', 'hola') returning id`,
        slug,
      )
    const usuario = async (email: string, confirmado = true) =>
      una(
        await tx<{ id: string }[]>`
          insert into auth.users
            (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at)
          values ('00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated',
                  ${email}, 'x', ${confirmado ? new Date() : null}, now(), now())
          returning id`,
        email,
      )

    const tA = await tenant('inv-prueba-a')
    const tB = await tenant('inv-prueba-b')
    const ownerA = await usuario('inv-owner-a@prueba.local')
    const agentA = await usuario('inv-agent-a@prueba.local')
    const ownerB = await usuario('inv-owner-b@prueba.local')
    /* Estas dos también se crean ACÁ y no más abajo: después se reemplaza el
       trigger de registro por uno sin compuerta, y desde ahí un alta sin
       invitación se rechaza (que es justo lo que se prueba). */
    const existente = await usuario('existente@prueba.local')
    const sinConfirmar = await usuario('pendiente@prueba.local', false)
    await tx`insert into tenant_members (user_id, tenant_id, rol) values
               (${ownerA.id}, ${tA.id}, 'owner'),
               (${agentA.id}, ${tA.id}, 'agent'),
               (${ownerB.id}, ${tB.id}, 'owner')`

    /** Corre `fn` como ese usuario dentro de un savepoint. */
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

    /** Debe FALLAR con ese código. Devuelve true si falló como se esperaba. */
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

    const invitar = (s: typeof tx, tenantId: string, email: string, por: string, rol = 'agent') =>
      s`insert into invitaciones (tenant_id, email, rol, invitada_por)
        values (${tenantId}, ${email}, ${rol}, ${por})`

    console.log('\n── QUIÉN PUEDE INVITAR ──')
    await como(ownerA.id, (s) => invitar(s, tA.id, 'nueva@prueba.local', ownerA.id))
    check(
      'el dueño de A invita a su negocio',
      una(await tx<{ n: number }[]>`select count(*)::int n from invitaciones where email = 'nueva@prueba.local'`, 'inv').n,
      1,
    )

    await debeFallar('el dueño de A NO invita al negocio B', '42501', () =>
      como(ownerA.id, (s) => invitar(s, tB.id, 'colada@prueba.local', ownerA.id)),
    )
    await debeFallar('un agente (no dueño) NO invita', '42501', () =>
      como(agentA.id, (s) => invitar(s, tA.id, 'colada@prueba.local', agentA.id)),
    )
    await debeFallar('no se puede firmar la invitación a nombre de otro', '42501', () =>
      como(ownerA.id, (s) => invitar(s, tA.id, 'colada@prueba.local', ownerB.id)),
    )
    await debeFallar('no se puede elegir `vence_en` (privilegio de columna)', '42501', () =>
      como(ownerA.id, (s) =>
        s`insert into invitaciones (tenant_id, email, invitada_por, vence_en)
          values (${tA.id}, 'eterna@prueba.local', ${ownerA.id}, now() + interval '10 years')`),
    )
    await debeFallar('el mail se guarda en minúsculas (check)', '23514', () =>
      como(ownerA.id, (s) => invitar(s, tA.id, 'Mayus@Prueba.Local', ownerA.id)),
    )
    await debeFallar('no se duplica la invitación pendiente', '23505', () =>
      como(ownerA.id, (s) => invitar(s, tA.id, 'nueva@prueba.local', ownerA.id)),
    )

    console.log('\n── QUIÉN LAS VE ──')
    const verComo = (id: string) =>
      como(id, async (s) =>
        una(await s<{ n: number }[]>`select count(*)::int n from invitaciones where email = 'nueva@prueba.local'`, 'ver').n)
    check('el dueño de A la ve', await verComo(ownerA.id), 1)
    check('el dueño de B (otro negocio) NO la ve', await verComo(ownerB.id), 0)
    check('un agente de A NO la ve', await verComo(agentA.id), 0)

    console.log('\n── LA COMPUERTA: el trigger sólo aplica a Supabase Auth ──')
    /* En Supabase hosted el rol de conexión NO puede hacer `set role
       supabase_auth_admin`, así que no se puede simular a GoTrue de frente. Se
       prueba en tres pedazos que juntos dicen lo mismo:

       1. GoTrue conecta como el DUEÑO de auth.users; se verifica que ese dueño
          sea el rol nombrado en la compuerta;
       2. la definición del trigger trae esa compuerta;
       3. un `WHEN (current_user = ...)` sobre una función security definer se
          evalúa como el que dispara y no como el dueño (probado con un rol que
          SÍ se puede asumir: `authenticated`). */
    check(
      'GoTrue es el dueño de auth.users (supabase_auth_admin)',
      una(await tx<{ o: string }[]>`
        select tableowner as o from pg_tables where schemaname = 'auth' and tablename = 'users'`, 'dueño').o,
      'supabase_auth_admin',
    )
    check(
      'el trigger de registro trae la compuerta current_user',
      /* Postgres la reimprime como `CURRENT_USER = 'supabase_auth_admin'::name`:
         por eso el chequeo no distingue mayúsculas ni mira el cast. */
      /current_user\s*=\s*'supabase_auth_admin'/i.test(
        una(await tx<{ d: string }[]>`
          select pg_get_triggerdef(oid) as d from pg_trigger
           where tgname = 'exigir_invitacion_al_registrarse'`, 'trigger').d,
      ),
      true,
    )
    check(
      'el trigger que borra la contraseña al confirmar trae la misma compuerta',
      /current_user\s*=\s*'supabase_auth_admin'/i.test(
        una(await tx<{ d: string }[]>`
          select pg_get_triggerdef(oid) as d from pg_trigger
           where tgname = 'preparar_primera_entrada'`, 'trigger').d,
      ),
      true,
    )

    await tx.unsafe(`
      create temp table compuerta (x int);
      grant insert on compuerta to authenticated;
      create function pg_temp.rechazar() returns trigger language plpgsql security definer as
        $f$ begin raise exception 'compuerta cerrada'; end $f$;
      create trigger t before insert on compuerta for each row
        when (current_user = 'authenticated') execute function pg_temp.rechazar();`)
    await tx`insert into compuerta values (1)`
    check('la compuerta deja pasar a otro rol (el dueño de la conexión)', 1, 1)
    await debeFallar('...y frena al rol nombrado, aunque la función sea security definer', 'P0001', () =>
      como(ownerA.id, (s) => s`insert into compuerta values (2)`),
    )

    console.log('\n── EL REGISTRO: sólo con invitación ──')
    /* Para probar la LÓGICA de la función se reemplaza el trigger por uno sin
       compuerta, dentro de esta transacción. Así las altas de abajo (que las
       hace el rol de la conexión) sí pasan por `exigir_invitacion`. */
    await tx.unsafe(`
      drop trigger exigir_invitacion_al_registrarse on auth.users;
      create trigger exigir_invitacion_al_registrarse before insert on auth.users
        for each row execute function public.exigir_invitacion();
      drop trigger preparar_primera_entrada on auth.users;
      create trigger preparar_primera_entrada before update of email_confirmed_at on auth.users
        for each row
        when (old.email_confirmed_at is null and new.email_confirmed_at is not null)
        execute function public.preparar_primera_entrada();`)

    /* Los usuarios que crea `usuario()` de arriba ya existen; de acá en más
       todo alta pasa por el trigger. */
    const registrarse = (email: string, confirmado: boolean) =>
      tx.savepoint(async (s) =>
        una(
          await s<{ id: string }[]>`
            insert into auth.users
              (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at)
            values ('00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated',
                    ${email}, 'x', ${confirmado ? new Date() : null}, now(), now())
            returning id`,
          'registro',
        ))

    await debeFallar('un mail SIN invitación no se puede registrar', 'P0001', () =>
      registrarse('colado@prueba.local', false),
    )
    const nueva = await registrarse('nueva@prueba.local', false)
    check('un mail INVITADO sí se registra', typeof nueva.id, 'string')

    const miembros = (id: string) =>
      tx<{ rol: string }[]>`select rol from tenant_members where user_id = ${id} and tenant_id = ${tA.id}`

    check('...pero SIN confirmar el mail NO entra al negocio', (await miembros(nueva.id)).length, 0)
    check(
      '...y la invitación sigue ahí, esperando',
      una(await tx<{ n: number }[]>`select count(*)::int n from invitaciones where email = 'nueva@prueba.local'`, 'inv').n,
      1,
    )

    await tx`update auth.users set email_confirmed_at = now() where id = ${nueva.id}`
    const alConfirmar = await miembros(nueva.id)
    check('al CONFIRMAR el mail entra al negocio', alConfirmar.length, 1)
    check('...con el rol de la invitación', alConfirmar[0]?.rol, 'agent')
    check(
      '...y la invitación se consumió',
      una(await tx<{ n: number }[]>`select count(*)::int n from invitaciones where email = 'nueva@prueba.local'`, 'inv').n,
      0,
    )

    console.log('\n── LA AUDITORÍA Y LA PRIMERA ENTRADA ──')
    const auditoria = una(
      await tx<{ por: string | null; en: Date | null }[]>`
        select invitada_por as por, aceptada_en as en from tenant_members
         where user_id = ${nueva.id} and tenant_id = ${tA.id}`,
      'auditoría',
    )
    check('la membresía guarda QUIÉN invitó', auditoria.por, ownerA.id)
    check('...y CUÁNDO entró', auditoria.en instanceof Date, true)

    const cuenta = una(
      await tx<{ clave: string | null; pendiente: boolean }[]>`
        select u.encrypted_password as clave, p.bienvenida_pendiente as pendiente
          from auth.users u join profiles p on p.id = u.id
         where u.id = ${nueva.id}`,
      'cuenta',
    )
    /* Se registró con la clave 'x': al confirmar, esa clave NO puede sobrevivir
       (es la del intruso en el caso que cierra la migración). */
    check('al confirmar se BORRA la contraseña con la que se registró', cuenta.clave, '')
    /* En `profiles` y no en la metadata de auth.users: GoTrue reescribe la
       metadata entera después de confirmar (ver la migración del arreglo). */
    check('...y queda marcada para pasar por /bienvenida (en profiles)', cuenta.pendiente, true)
    await tx`update auth.users set raw_user_meta_data = '{"email_verified": true}' where id = ${nueva.id}`
    check(
      '...y la marca SOBREVIVE a que GoTrue reescriba la metadata',
      una(await tx<{ p: boolean }[]>`select bienvenida_pendiente as p from profiles where id = ${nueva.id}`, 'marca').p,
      true,
    )
    await como(nueva.id, (s) => s`update profiles set bienvenida_pendiente = false where id = ${nueva.id}`)
    check(
      'la persona la apaga al completar la bienvenida',
      una(await tx<{ p: boolean }[]>`select bienvenida_pendiente as p from profiles where id = ${nueva.id}`, 'marca').p,
      false,
    )
    await debeFallar('...pero no puede tocar la de otro', 'sin cambios', async () => {
      await como(nueva.id, (s) => s`update profiles set bienvenida_pendiente = true where id = ${ownerA.id}`)
      const { p } = una(await tx<{ p: boolean }[]>`select bienvenida_pendiente as p from profiles where id = ${ownerA.id}`, 'otro')
      if (!p) throw Object.assign(new Error('sin cambios'), { code: 'sin cambios' })
    })

    console.log('\n── LA AUDITORÍA NO SE REESCRIBE DESDE EL PANEL ──')
    await debeFallar('el dueño NO puede cambiar `invitada_por`', '42501', () =>
      como(ownerA.id, (s) =>
        s`update tenant_members set invitada_por = ${ownerB.id}
           where user_id = ${nueva.id} and tenant_id = ${tA.id}`),
    )
    await debeFallar('el dueño NO puede cambiar `aceptada_en`', '42501', () =>
      como(ownerA.id, (s) =>
        s`update tenant_members set aceptada_en = now() - interval '1 year'
           where user_id = ${nueva.id} and tenant_id = ${tA.id}`),
    )
    await como(ownerA.id, (s) =>
      s`update tenant_members set rol = 'viewer' where user_id = ${nueva.id} and tenant_id = ${tA.id}`)
    check('...pero el ROL sí lo cambia', (await miembros(nueva.id))[0]?.rol, 'viewer')
    await debeFallar('el dueño NO puede insertar una membresía con auditoría inventada', '42501', () =>
      como(ownerA.id, (s) =>
        s`insert into tenant_members (user_id, tenant_id, rol, invitada_por)
          values (${ownerB.id}, ${tA.id}, 'viewer', ${ownerB.id})`),
    )

    console.log('\n── LOS BORDES ──')
    /* vencida */
    await tx`insert into invitaciones (tenant_id, email, invitada_por, vence_en)
             values (${tA.id}, 'vencida@prueba.local', ${ownerA.id}, now() - interval '1 day')`
    await debeFallar('una invitación VENCIDA no alcanza para registrarse', 'P0001', () =>
      registrarse('vencida@prueba.local', false),
    )

    /* mayúsculas: GoTrue las baja, pero el trigger no debe depender de eso */
    await tx`insert into invitaciones (tenant_id, email, invitada_por)
             values (${tA.id}, 'mayus@prueba.local', ${ownerA.id})`
    const mayus = await registrarse('MAYUS@Prueba.Local', false)
    check('el mail se compara sin distinguir mayúsculas', typeof mayus.id, 'string')

    /* una cuenta que ya existía y ya confirmó */
    await como(ownerA.id, (s) => invitar(s, tA.id, 'existente@prueba.local', ownerA.id, 'viewer'))
    check('invitar a una cuenta que YA existe la suma en el acto', (await miembros(existente.id)).length, 1)
    check(
      '...dejando constancia de quién la invitó',
      una(await tx<{ por: string | null }[]>`
        select invitada_por as por from tenant_members
         where user_id = ${existente.id} and tenant_id = ${tA.id}`, 'auditoría existente').por,
      ownerA.id,
    )
    check(
      '...y no queda una invitación muerta',
      una(await tx<{ n: number }[]>`select count(*)::int n from invitaciones where email = 'existente@prueba.local'`, 'inv').n,
      0,
    )

    /* una cuenta existente SIN confirmar no se suma: es el mismo agujero */
    await como(ownerA.id, (s) => invitar(s, tA.id, 'pendiente@prueba.local', ownerA.id))
    check('una cuenta SIN confirmar no se suma al invitarla', (await miembros(sinConfirmar.id)).length, 0)

    /* si ya era miembro, se respeta el rol */
    await como(ownerA.id, (s) => invitar(s, tA.id, 'inv-agent-a@prueba.local', ownerA.id, 'owner'))
    check(
      'invitar a alguien que ya es miembro NO le sube el rol',
      una(await tx<{ rol: string }[]>`select rol from tenant_members where user_id = ${agentA.id} and tenant_id = ${tA.id}`, 'rol').rol,
      'agent',
    )

    /* la función que convierte invitaciones no es un endpoint */
    const expuestas = una(
      await tx<{ n: number }[]>`
        select count(*)::int n
          from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace
         where ns.nspname = 'public'
           and p.proname in ('aceptar_invitaciones', 'exigir_invitacion', 'invitar_a_cuenta_existente',
                             'preparar_primera_entrada')
           and p.prorettype <> 'trigger'::regtype`,
      'funciones expuestas',
    )
    check('ninguna función de invitaciones es llamable como RPC', expuestas.n, 0)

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
  await sql<{ n: number }[]>`select count(*)::int n from tenants where slug like 'inv-prueba-%'`,
  'limpieza',
)
check('no quedaron tenants de prueba', quedo.n, 0)

await sql.end()

console.log(
  fallas === 0
    ? '\n✅ INVITACIONES FUNCIONA: sólo el dueño invita, sólo con invitación se registra, y sólo confirmando el mail se entra.'
    : `\n❌ ${fallas} comprobación(es) fallaron. NO se aplica la migración hasta arreglarlo.`,
)
process.exit(fallas === 0 ? 0 : 1)
