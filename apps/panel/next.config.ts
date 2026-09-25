import { networkInterfaces } from 'node:os'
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

/**
 * LAS IPs DE ESTA MÁQUINA, PARA PODER PROBAR DESDE WINDOWS.
 *
 * EL PROBLEMA. Next 16 bloquea por defecto el acceso a sus recursos de
 * desarrollo (`/_next/*`, incluido el HMR) desde cualquier host que no sea
 * localhost. Desarrollando en WSL2 y abriendo el navegador en Windows se entra
 * por la IP de la interfaz, que para Next es otro origen: los chunks del
 * cliente NO se bajan, React no hidrata, y la página queda siendo HTML muerto.
 *
 * El síntoma engaña feo: se ve todo bien, pero los botones no hacen nada y el
 * teclado tampoco. Ningún error en pantalla, porque no llega a ejecutarse nada.
 *
 * POR QUÉ CALCULADO Y NO UNA IP ESCRITA A MANO. La IP de WSL cambia en cada
 * reinicio, así que una constante funciona hoy y falla el martes. Esto lee las
 * interfaces al arrancar y las autoriza todas.
 *
 * Es SÓLO de desarrollo: `next start` no tiene esta restricción.
 */
function ipsLocales(): string[] {
  return Object.values(networkInterfaces())
    .flat()
    .filter((i) => i && i.family === 'IPv4' && !i.internal)
    .map((i) => i!.address)
}

const nextConfig: NextConfig = {
  allowedDevOrigins: ipsLocales(),
}

export default nextConfig
