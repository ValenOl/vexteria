import { drizzle } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import * as schema from './schema.js'

export * from './schema.js'
export { eq, and, sql, desc, asc, isNull, isNotNull, inArray, gt, gte } from 'drizzle-orm'

/**
 * Cliente de base de datos.
 *
 * Se crea perezosamente porque el core corre en funciones serverless: si lo
 * construyéramos al importar el módulo, cualquier import en un test o en un
 * script sin DATABASE_URL reventaría antes de ejecutar nada.
 *
 * SUPABASE Y NO NEON, desde el 2026-09-21 (decisión O). Este es el ÚNICO
 * archivo que conocía a Neon: todo lo demás usa `getDb()`, así que el cambio
 * de proveedor tocó acá y en `migrate.ts` y nada más.
 *
 * ⚠️ `prepare: false` NO ES OPCIONAL.
 *
 * El core corre en funciones serverless, así que se conecta por el POOLER de
 * Supabase en modo transacción (puerto 6543). En ese modo la conexión se
 * comparte entre requests, y un `PREPARE` que quedó de otra request hace
 * fallar la siguiente con "prepared statement already exists". Con
 * `prepare: false` no se usan sentencias preparadas y el problema no existe.
 *
 * Si algún día se usa la conexión directa (puerto 5432), se puede prender:
 * ahí la conexión es del proceso y las sentencias preparadas son una mejora.
 */
let _db: ReturnType<typeof create> | undefined

function create() {
  const url = process.env.DATABASE_URL
  if (!url) throw new Error('Falta DATABASE_URL')
  return drizzle(postgres(url, { prepare: false }), { schema })
}

export function getDb() {
  _db ??= create()
  return _db
}

export type Db = ReturnType<typeof getDb>
