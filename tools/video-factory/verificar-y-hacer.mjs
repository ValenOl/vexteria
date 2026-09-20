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
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { agenda, hoyDDMM, LIGAS } from './datos-futbol.mjs'
import { avisar } from './avisar.mjs'
import { marcar } from './estado.mjs'

const AQUI = dirname(fileURLToPath(import.meta.url))
const arg = (n, d = '') => (process.argv.find((a) => a.startsWith(`--${n}=`)) || `=${d}`).split('=').slice(1).join('=')

const ESPERA = 15 * 60 * 1000
const INTENTOS = 8

const dormir = (ms) => new Promise((r) => setTimeout(r, ms))

const clave = arg('liga')
if (!LIGAS[clave]) throw new Error(`liga desconocida: ${clave}`)

for (let intento = 1; intento <= INTENTOS; intento++) {
  let estado
  try {
    estado = agenda(clave)
  } catch (e) {
    avisar(`${clave}: no pude leer Promiedos. Reintento en 15 min.`)
    await dormir(ESPERA)
    continue
  }
  if (!estado.partidos.length) {
    avisar(`${clave}: hoy no juega.`, { globo: false })
    marcar(clave, { etapa: 'sin-partidos' })
    break
  }
  if (estado.todosTerminados) {
    avisar(`${clave}: terminaron los ${estado.partidos.length} partidos. Armando el video…`)
    marcar(clave, { etapa: 'armando', partidos: estado.partidos.length, terminados: estado.jugados,
      detalle: 'renderizando, puede tardar 20 minutos' })
    try {
      execFileSync('node', [join(AQUI, 'hacer-fecha.mjs'), `--liga=${clave}`], { cwd: AQUI, stdio: 'inherit' })
      avisar(`${clave}: video listo en Redes/TikTok.`)
      marcar(clave, { etapa: 'listo', detalle: 'el mp4 y el texto están en Escritorio/Redes/TikTok' })
    } catch (e) {
      avisar(`${clave}: FALLÓ el armado del video. Mirá automatico.log.`)
      marcar(clave, { etapa: 'error', detalle: String(e.message).slice(0, 120) })
    }
    break
  }
  avisar(`${clave}: faltan ${estado.partidos.length - estado.jugados} partidos. Intento ${intento} de ${INTENTOS}.`, { globo: intento === 1 })
  marcar(clave, { etapa: 'esperando', partidos: estado.partidos.length, terminados: estado.jugados,
    detalle: `intento ${intento} de ${INTENTOS}` })
  if (intento === INTENTOS) { avisar(`${clave}: me rindo por hoy, la fecha no terminó.`); break }
  await dormir(ESPERA)
}
