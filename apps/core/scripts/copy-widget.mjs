/**
 * Copia el widget compilado a `public/` para que Vercel lo sirva ESTÁTICO.
 *
 * Por qué: la ruta `/chat.js` de Hono lee el archivo del disco, y en una
 * función serverless ese archivo no está — el bundle solo incluye lo que se
 * importa. Servido desde `public/` sale por el CDN, con cero invocaciones de
 * función y desde el MISMO origen que la API, así que el widget sigue
 * deduciendo su `apiBase` del src y el cliente pega un solo tag (A4).
 *
 * Los `rewrites` de vercel.json se aplican DESPUÉS del filesystem, así que el
 * archivo estático gana sobre la función. La ruta de Hono queda para desarrollo.
 *
 * OJO: el `build` del core compila el widget primero a propósito. Vercel solo
 * corre el build de ESTE paquete (Root Directory = apps/core), así que no puede
 * confiar en que Turbo haya compilado las dependencias como pasa en local.
 */
import { copyFile, mkdir } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'

const here = import.meta.dirname
const from = resolve(here, '..', '..', 'widget', 'dist', 'chat.js')
const to = resolve(here, '..', 'public', 'chat.js')

await mkdir(dirname(to), { recursive: true })
await copyFile(from, to)
console.log(`✓ widget copiado a public/chat.js`)
