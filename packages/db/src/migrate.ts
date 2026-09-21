import { drizzle } from 'drizzle-orm/postgres-js'
import { migrate } from 'drizzle-orm/postgres-js/migrator'
import { sql } from 'drizzle-orm'
import postgres from 'postgres'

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

  /* Una sola conexión y sin sentencias preparadas: esto corre una vez y se
     va, no necesita pool. `max: 1` además evita que el pooler de Supabase
     abra varias sesiones para una migración, que es cuando aparecen los
     bloqueos raros. */
  const cliente = postgres(url, { max: 1, prepare: false })
  const db = drizzle(cliente)

  console.log('→ Habilitando pgvector...')
  await db.execute(sql`CREATE EXTENSION IF NOT EXISTS vector`)

  console.log('→ Aplicando migraciones...')
  await migrate(db, { migrationsFolder: './migrations' })

  console.log('✅ Base de datos lista')
  /* Sin esto el proceso queda colgado esperando que se cierre la conexión. */
  await cliente.end()
}

main().catch((err) => {
  console.error('❌ Falló la migración:', err)
  process.exit(1)
})
