/**
 * MUDAR LOS DATOS DE NEON A SUPABASE
 *
 *   pnpm mudar:datos              ← NO ESCRIBE NADA. Cuenta y reporta.
 *   pnpm mudar:datos --aplicar    ← copia de verdad
 *
 * Paso 0 de la decisión O, y el único con riesgo real: son 4 tenants con
 * conversaciones, leads y pedidos de PERSONAS REALES.
 *
 * ── LAS REGLAS QUE SE RESPETAN ─────────────────────────────────────────────
 *
 * 1. NUNCA ESCRIBE EN NEON. Sólo lee. Neon queda intacta como red de
 *    seguridad: si algo sale mal, se vuelve descomentando su DATABASE_URL.
 *
 * 2. POR DEFECTO NO ESCRIBE EN NINGÚN LADO. Sin `--aplicar` cuenta las filas
 *    de los dos lados y dice qué haría. Así se mira antes de decidir.
 *
 * 3. SE CONSERVAN LOS `id`. No se regeneran. Las conversaciones referencian
 *    tenants por id, los mensajes referencian conversaciones, y el widget
 *    guarda su `session_id` en el localStorage de cada visitante. Cambiar un
 *    id rompe la conversación de alguien que está charlando.
 *
 * 4. EL ORDEN LO MANDAN LAS CLAVES FORÁNEAS. `messages` no puede entrar antes
 *    que `conversations`, ni `conversations` antes que `tenants`.
 *
 * 5. IDEMPOTENTE. Cada insert va con `on conflict do nothing`, así que se
 *    puede correr dos veces sin duplicar. Si se corta a la mitad, se corre de
 *    nuevo y sigue donde quedó.
 *
 * 6. AL FINAL CUENTA LAS FILAS DE LOS DOS LADOS Y LAS COMPARA. Que el script
 *    diga "listo" no prueba nada: lo que prueba es que los números coincidan.
 *
 * ── POR QUÉ NO SE USA pg_dump ─────────────────────────────────────────────
 *
 * No está instalado en esta máquina, y `sudo apt install` no corre desde acá
 * (pide tty). Un script en Node hace lo mismo para este volumen de datos, y
 * encima deja el conteo comparado, que un pg_dump no da.
 *
 * ── QUÉ HACE FALTA EN EL .env ─────────────────────────────────────────────
 *
 *   DATABASE_URL       → Supabase, el destino (ya está)
 *   DATABASE_URL_NEON  → Neon, el origen. Es la que quedó comentada.
 *
 * Los dos se leen del .env y no se imprimen nunca.
 */
import postgres from 'postgres'

/* El orden es el de las claves foráneas: cada tabla después de la que
   referencia. No se reordena sin mirar el schema. */
const TABLAS = [
  'tenants',
  'knowledge_docs',
  'conversations',
  'messages',
  'usage_daily',
  'leads',
  'pedidos',
] as const

/** De a cuántas filas se insertan. Para este volumen sobra, pero si algún día
    hay 100.000 mensajes evita armar un insert gigante. */
const LOTE = 500

const aplicar = process.argv.includes('--aplicar')

try {
  process.loadEnvFile('../../.env')
} catch {
  /* variables del entorno */
}

const urlOrigen = process.env.DATABASE_URL_NEON
const urlDestino = process.env.DATABASE_URL

if (!urlOrigen) {
  console.error(`
❌ Falta DATABASE_URL_NEON en el .env.

   Es la connection string de Neon, la que quedó comentada cuando pusimos la
   de Supabase. Agregala como una variable aparte:

     DATABASE_URL_NEON="postgresql://...neon..."

   Se usa SÓLO para leer. Neon no se toca.
`)
  process.exit(1)
}
if (!urlDestino) throw new Error('Falta DATABASE_URL (el destino, Supabase)')

/* `max: 1` en los dos: esto corre una vez y se va, no necesita pool.
   `prepare: false` por el pooler, igual que en el resto del proyecto. */
const origen = postgres(urlOrigen, { max: 1, prepare: false })
const destino = postgres(urlDestino, { max: 1, prepare: false })

const contar = async (db: postgres.Sql, tabla: string) => {
  const filas = await db.unsafe<{ n: number }[]>(`select count(*)::int as n from ${tabla}`)
  return filas[0]?.n ?? 0
}

console.log(aplicar
  ? '\n⚠️  MODO APLICAR: se van a escribir datos en Supabase.\n'
  : '\n🔍 MODO REVISIÓN: no se escribe nada. Para copiar de verdad, --aplicar\n')

/* ── 1. la foto de antes ───────────────────────────────────────────────── */
console.log('TABLA              NEON   SUPABASE   QUÉ HARÍA')
const antes: Record<string, { origen: number; destino: number }> = {}
for (const t of TABLAS) {
  const o = await contar(origen, t)
  const d = await contar(destino, t)
  antes[t] = { origen: o, destino: d }
  const falta = o - d
  const nota = falta > 0 ? `copiar ${falta}` : falta === 0 ? 'nada, está igual' : `OJO: destino tiene ${-falta} más`
  console.log(`${t.padEnd(18)}${String(o).padStart(5)}${String(d).padStart(10)}   ${nota}`)
}

const totalOrigen = Object.values(antes).reduce((a, x) => a + x.origen, 0)
console.log(`\nen Neon hay ${totalOrigen} filas en total`)

/* Si el destino ya tiene MÁS filas que el origen en alguna tabla, algo raro
   pasó y no se sigue: puede ser que alguien ya escribió en Supabase. */
const sospechosas = TABLAS.filter((t) => antes[t]!.destino > antes[t]!.origen)
if (sospechosas.length) {
  console.error(`\n❌ ${sospechosas.join(', ')} tiene(n) más filas en Supabase que en Neon.`)
  console.error('   Eso no debería pasar en una mudanza. Reviselo a mano antes de seguir.')
  await origen.end()
  await destino.end()
  process.exit(1)
}

if (!aplicar) {
  console.log('\nNo se escribió nada. Si los números de arriba tienen sentido:')
  console.log('   pnpm mudar:datos --aplicar\n')
  await origen.end()
  await destino.end()
  process.exit(0)
}

/* ── 2. la copia ───────────────────────────────────────────────────────── */
console.log('\n── copiando ──')
for (const tabla of TABLAS) {
  const filas = await origen.unsafe<Record<string, unknown>[]>(`select * from ${tabla}`)
  if (!filas.length) {
    console.log(`${tabla.padEnd(18)} vacía en Neon, nada que copiar`)
    continue
  }

  let puestas = 0
  for (let i = 0; i < filas.length; i += LOTE) {
    const lote = filas.slice(i, i + LOTE)
    /* `on conflict do nothing` sin especificar la columna: sirve para
       CUALQUIER violación de unicidad, y cada tabla tiene la suya
       (conversations por tenant+session, usage_daily por tenant+fecha…).
       Es lo que hace que el script se pueda correr dos veces. */
    const r = await destino`
      insert into ${destino(tabla)} ${destino(lote as never)}
      on conflict do nothing`
    puestas += r.count
  }
  console.log(`${tabla.padEnd(18)} ${String(puestas).padStart(5)} filas nuevas  (de ${filas.length} leídas)`)
}

/* ── 3. la verificación, que es lo que importa ─────────────────────────── */
console.log('\n── verificando: los números tienen que coincidir ──')
console.log('TABLA              NEON   SUPABASE')
let fallas = 0
for (const t of TABLAS) {
  const o = antes[t]!.origen
  const d = await contar(destino, t)
  const ok = o === d
  if (!ok) fallas++
  console.log(`${ok ? '  ok  ' : '  MAL '}${t.padEnd(18)}${String(o).padStart(5)}${String(d).padStart(10)}`)
}

/* Y una prueba de contenido, no sólo de cantidad: los slugs de los tenants
   tienen que ser los mismos. Contar filas no detecta datos corruptos. */
const slugsOrigen = (await origen<{ slug: string }[]>`select slug from tenants order by slug`).map((x) => x.slug)
const slugsDestino = (await destino<{ slug: string }[]>`select slug from tenants order by slug`).map((x) => x.slug)
const igualan = slugsOrigen.join(',') === slugsDestino.join(',')
if (!igualan) fallas++
console.log(`${igualan ? '  ok  ' : '  MAL '}los slugs de los tenants coinciden`)
console.log(`       Neon:     ${slugsOrigen.join(', ')}`)
console.log(`       Supabase: ${slugsDestino.join(', ')}`)

await origen.end()
await destino.end()

if (fallas === 0) {
  console.log(`
✅ MUDANZA COMPLETA Y VERIFICADA.

   Lo que sigue, en este orden:
   1. probar el chat en local contra Supabase
   2. cambiar DATABASE_URL en Vercel (5 proyectos usan el core)
   3. mirar que el chat ande en producción

   Y NO BORRAR NEON todavía. Es la red de seguridad hasta que Supabase haya
   andado unos días.
`)
} else {
  console.error(`\n❌ ${fallas} comprobación(es) fallaron. Los datos NO están bien copiados.`)
  console.error('   Neon está intacta: se vuelve descomentando su DATABASE_URL.\n')
  process.exit(1)
}
