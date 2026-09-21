import '../src/load-env.js'
import { getDb, sql } from '@vexteria/db'
import { saveLead, scoreLead } from '../src/lib/leads.js'

let fallos = 0
const check = (nombre: string, real: unknown, esperado: unknown) => {
  const ok = JSON.stringify(real) === JSON.stringify(esperado)
  if (!ok) fallos++
  console.log(`${ok ? '✓' : '✗'} ${nombre}${ok ? '' : `  (fue ${JSON.stringify(real)}, se esperaba ${JSON.stringify(esperado)})`}`)
}

console.log('— scoreLead —')
check('web + 30/día = caliente', scoreLead({ tieneWeb: true, volumenConsultas: '30 por día' }), 'caliente')
check('web + "un montón" = caliente', scoreLead({ tieneWeb: true, volumenConsultas: 'un montón, no doy abasto' }), 'caliente')
check('sin web + 5/día = frio', scoreLead({ tieneWeb: false, volumenConsultas: 'unas 5 por día' }), 'frio')
check('sin web + 30/día = tibio', scoreLead({ tieneWeb: false, volumenConsultas: '30 por día' }), 'tibio')
check('web + 5/día = tibio', scoreLead({ tieneWeb: true, volumenConsultas: '5 por día' }), 'tibio')

console.log('\n— saveLead idempotente —')
const db = getDb()
/* postgres-js devuelve el array directo, sin `.rows` (decisión O). */
const [t] = await db.execute<{ id: string }>(sql`select id from tenants where slug = 'vexteria'`)
const sid = crypto.randomUUID()
const input = { tenantId: t!.id, sessionId: sid, rubro: 'test', volumenConsultas: '10 por día', tieneWeb: true, nombre: 'Test', contacto: 'test@test.com' }

const a = await saveLead(input, 'tibio')
check('primera vez inserta', a.inserted, true)
const b = await saveLead({ ...input, nombre: 'Test Actualizado' }, 'tibio')
check('segunda vez NO inserta', b.inserted, false)

const filas = await db.execute<{ n: number; nombre: string }>(sql`select count(*)::int as n, max(nombre) as nombre from leads where session_id = ${sid}`).then(r => r[0]!)
check('quedó UNA sola fila', filas.n, 1)
check('los datos se actualizaron', filas.nombre, 'Test Actualizado')

await db.execute(sql`delete from leads where session_id = ${sid}`)
console.log('\n(fila de prueba borrada)')
console.log(fallos === 0 ? '\n✅ todo verde' : `\n❌ ${fallos} fallo(s)`)
process.exit(fallos === 0 ? 0 : 1)
