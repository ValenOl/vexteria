import { neon } from '@neondatabase/serverless'
import { drizzle } from 'drizzle-orm/neon-http'
import { migrate } from 'drizzle-orm/neon-http/migrator'
import { sql } from 'drizzle-orm'

/**
 * Corre las migraciones.
 *
 * Antes de aplicarlas habilita pgvector. ¿Por qué acá y no en el SQL generado?
 * Porque drizzle-kit regenera esos archivos y se comería el CREATE EXTENSION.
 * Este paso tiene que sobrevivir a cada `db:generate`.
 */
async function main() {
  // Node 24 lee el .env sin dependencias externas.
  try {
    process.loadEnvFile('../../.env')
  } catch {
    // Si no hay .env local (ej. en CI), se usan las variables del entorno.
  }

  const url = process.env.DATABASE_URL
  if (!url) throw new Error('Falta DATABASE_URL — copiá .env.example a .env')

  const db = drizzle(neon(url))

  console.log('→ Habilitando pgvector...')
  await db.execute(sql`CREATE EXTENSION IF NOT EXISTS vector`)

  console.log('→ Aplicando migraciones...')
  await migrate(db, { migrationsFolder: './migrations' })

  console.log('✅ Base de datos lista')
}

main().catch((err) => {
  console.error('❌ Falló la migración:', err)
  process.exit(1)
})
