import { fileURLToPath } from 'node:url'
import type { NextConfig } from 'next'

/**
 * EL .ENV VIVE EN LA RAÍZ DEL MONOREPO, NO ACÁ.
 *
 * Next carga por su cuenta los `.env*` de ESTA carpeta y no mira hacia arriba,
 * así que sin esto `NEXT_PUBLIC_SUPABASE_URL` llegaría vacía y el cliente de
 * Supabase fallaría recién en runtime, con un mensaje que no dice nada.
 *
 * Se carga acá y no en un módulo cualquiera porque `next.config.ts` se evalúa
 * ANTES de compilar, que es cuando Next necesita las `NEXT_PUBLIC_*` para
 * incrustarlas en el bundle del navegador.
 *
 * Es la misma decisión que `apps/core/src/load-env.ts`: un solo `.env` para
 * todo el repo. En Vercel no hay `.env` y las variables ya están puestas, así
 * que el ENOENT se ignora a propósito.
 */
try {
  process.loadEnvFile(fileURLToPath(new URL('../../.env', import.meta.url)))
} catch {
  /* en Vercel y en CI no hay .env: las variables ya vienen del entorno */
}

const nextConfig: NextConfig = {}

export default nextConfig
