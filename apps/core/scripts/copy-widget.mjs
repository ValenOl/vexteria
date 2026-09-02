/**
 * Copia el widget compilado al lado del server compilado (dist/chat.js).
 *
 * Vercel corre `dist/server.js` como servidor Node y empaqueta esa carpeta,
 * así que el widget tiene que viajar ahí adentro. La ruta de Hono lo busca
 * primero como hermano del build y, si no está, cae al workspace (desarrollo).
 *
 * OJO: el `build` del core compila las dependencias del workspace primero.
 * Vercel solo corre el build de ESTE paquete (Root Directory = apps/core),
 * así que no puede confiar en que Turbo las haya compilado como pasa en local.
 */
import { copyFile, mkdir } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'

const here = import.meta.dirname
const from = resolve(here, '..', '..', 'widget', 'dist', 'chat.js')
const to = resolve(here, '..', 'dist', 'chat.js')

await mkdir(dirname(to), { recursive: true })
await copyFile(from, to)
console.log('✓ widget copiado a dist/chat.js')
