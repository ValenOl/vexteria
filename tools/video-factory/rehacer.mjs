#!/usr/bin/env node
/**
 * Rehace un video con las frases que editó Valentín.
 *
 *   node rehacer.mjs --liga=premier --dia=20-09
 *
 * Lee `Redes/TikTok/<dia>/lineas-<liga>.txt` (la hoja que deja hacer-fecha),
 * pisa las frases del video con lo que diga esa hoja y vuelve a renderizar.
 * No toca los datos del partido: marcador, goleadores y tabla siguen siendo
 * los que se bajaron de Promiedos.
 *
 * Los *asteriscos* de la línea del robot salen resaltados en verde.
 */
import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { avisar } from './avisar.mjs'

const AQUI = dirname(fileURLToPath(import.meta.url))
const ENTREGA = '/mnt/c/Users/Vivobook 14/Desktop/Redes/TikTok'
const arg = (n, d = '') => (process.argv.find((a) => a.startsWith(`--${n}=`)) || `=${d}`).split('=').slice(1).join('=')

const clave = arg('liga')
const dia = arg('dia')
if (!clave || !dia) throw new Error('usá: node rehacer.mjs --liga=premier --dia=20-09')

const crudo = join(AQUI, `datos-${clave}-${dia}.json`)
const hoja = join(ENTREGA, dia, `lineas-${clave}.txt`)
for (const f of [crudo, hoja]) if (!existsSync(f)) throw new Error(`no encuentro ${f}`)

const fecha = JSON.parse(readFileSync(crudo, 'utf8'))

/* la hoja: bloques que arrancan con [n] y traen dato / robot / globo */
const texto = readFileSync(hoja, 'utf8')
let cambios = 0
for (const bloque of texto.split(/\n(?=\[\d+\])/)) {
  const n = bloque.match(/^\[(\d+)\]/)
  if (!n) continue
  const p = fecha.partidos[Number(n[1]) - 1]
  if (!p) continue
  const leer = (etiqueta) => bloque.match(new RegExp(`^${etiqueta}\\s*:\\s*(.+)$`, 'm'))?.[1]?.trim()
  const dato = leer('dato'), robot = leer('robot'), globo = leer('globo')
  /* el robot vuelve a HTML: *resaltado* → <span>resaltado</span> */
  if (dato && dato !== p.stat) { p.stat = dato; cambios++ }
  if (robot) {
    const html = robot.replace(/\*([^*]+)\*/g, '<span>$1</span>')
    if (html !== p.dato) { p.dato = html; cambios++ }
  }
  if (globo && globo !== p.globo) { p.globo = globo; cambios++ }
}

if (!cambios) {
  console.log('La hoja no tiene cambios respecto del video actual. No rehago nada.')
  process.exit(0)
}
avisar(`${clave}: rehaciendo el video con ${cambios} línea(s) tuya(s)…`)

writeFileSync(join(AQUI, 'datos-auto.js'), `window.VEXTER_FECHA = ${JSON.stringify(fecha, null, 2)}\n`)
execFileSync('node', [join(AQUI, 'render.mjs'), '--html=futbol-fecha.html', '--f=tiktok', '--jobs=4', '--q=auto=1'],
  { cwd: AQUI, stdio: 'inherit' })

const salida = join(AQUI, 'salida', 'futbol-fecha-auto-1-tiktok-1080x1920.mp4')
const destino = join(ENTREGA, dia, `${clave}-tiktok-1080x1920.mp4`)
copyFileSync(salida, destino)
writeFileSync(crudo, JSON.stringify(fecha, null, 2))
avisar(`${clave}: video rehecho con tus frases.`)
console.log(`Listo: ${destino}`)
