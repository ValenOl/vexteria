import { neon } from '@neondatabase/serverless'
import { drizzle } from 'drizzle-orm/neon-http'
import * as schema from './schema.js'

export * from './schema.js'
export { eq, and, sql, desc, asc, isNull, inArray, gte } from 'drizzle-orm'

/**
 * Cliente de base de datos.
 *
 * Se crea perezosamente porque el core corre en funciones serverless: si lo
 * construyéramos al importar el módulo, cualquier import en un test o en un
 * script sin DATABASE_URL reventaría antes de ejecutar nada.
 */
let _db: ReturnType<typeof create> | undefined

function create() {
  const url = process.env.DATABASE_URL
  if (!url) throw new Error('Falta DATABASE_URL')
  return drizzle(neon(url), { schema })
}

export function getDb() {
  _db ??= create()
  return _db
}

export type Db = ReturnType<typeof getDb>
