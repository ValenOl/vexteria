#!/usr/bin/env node
/**
 * Se fija si la fecha de una liga ya terminó y, si terminó, hace el video.
 *
 *   node verificar-y-hacer.mjs --liga=argentina
 *
 * Lo llama el planificador a la hora estimada de final (dos horas después de
 * que arrancó el último partido). Si algún partido sigue en juego, reintenta
 * cada 15 minutos, hasta 8 veces (2 horas). Después se rinde y deja el aviso.
 *
 * No hace nada si esa fecha ya se publicó: de eso se encarga hacer-fecha.mjs
 * con su registro.
 */
import { execFileSync } from 'node:child_process'
import { appendFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { agenda, hoyDDMM, LIGAS } from './datos-futbol.mjs'

const AQUI = dirname(fileURLToPath(import.meta.url))
const BITACORA = join(AQUI, 'automatico.log')
const arg = (n, d = '') => (process.argv.find((a) => a.startsWith(`--${n}=`)) || `=${d}`).split('=').slice(1).join('=')

const ESPERA = 15 * 60 * 1000
const INTENTOS = 8

function anotar(texto) {
  const ahora = new Date(Date.now() - 3 * 3600 * 1000).toISOString().replace('T', ' ').slice(0, 16)
  const linea = `${ahora} · ${texto}`
  console.log(linea)
  try { appendFileSync(BITACORA, linea + '\n') } catch { /* la bitácora no puede frenar el video */ }
}

const dormir = (ms) => new Promise((r) => setTimeout(r, ms))

const clave = arg('liga')
if (!LIGAS[clave]) throw new Error(`liga desconocida: ${clave}`)

for (let intento = 1; intento <= INTENTOS; intento++) {
  let estado
  try {
    estado = agenda(clave)
  } catch (e) {
    anotar(`${clave}: no pude leer Promiedos (${e.message}). Reintento en 15 min.`)
    await dormir(ESPERA)
    continue
  }
  if (!estado.partidos.length) { anotar(`${clave}: hoy (${hoyDDMM()}) no juega. Listo.`); break }
  if (estado.todosTerminados) {
    anotar(`${clave}: terminaron los ${estado.partidos.length} partidos. Haciendo el video…`)
    try {
      execFileSync('node', [join(AQUI, 'hacer-fecha.mjs'), `--liga=${clave}`], { cwd: AQUI, stdio: 'inherit' })
      anotar(`${clave}: video listo.`)
    } catch (e) {
      anotar(`${clave}: FALLÓ el armado del video (${e.message}).`)
    }
    break
  }
  anotar(`${clave}: faltan ${estado.partidos.length - estado.jugados} partidos. Intento ${intento} de ${INTENTOS}.`)
  if (intento === INTENTOS) { anotar(`${clave}: me rindo por hoy, la fecha no terminó.`); break }
  await dormir(ESPERA)
}
