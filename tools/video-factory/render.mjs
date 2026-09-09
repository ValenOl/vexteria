#!/usr/bin/env node
/**
 * Renderiza una pieza .html a mp4, cuadro por cuadro.
 *
 * Por que asi y no grabando la pantalla: el HTML congela su animacion en el
 * instante `?t=`, entonces cada cuadro es determinista. El mismo comando
 * corrido dentro de un ano da el mismo video, y se puede cambiar un texto sin
 * volver a grabar nada.
 *
 * Uso:
 *   node render.mjs --html=el-turno.html --f=story --dur=12 --fps=15
 *   node render.mjs --html=el-turno.html --f=feed
 *
 * Y el modo foto, para las piezas quietas (la tarjeta de compartir): un solo
 * cuadro, sin ffmpeg, a donde le digas.
 *   node render.mjs --html=tarjeta.html --f=tarjeta --out=../../apps/site/public/img/og-vexter.png
 *
 * Requiere Chrome de Windows (las fuentes buenas estan ahi, no en WSL) y
 * ffmpeg en ~/.local/bin.
 */
import { execFile, execFileSync, execSync } from 'node:child_process'
import { promisify } from 'node:util'

const correr = promisify(execFile)
import { mkdirSync, rmSync, existsSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import os from 'node:os'

const AQUI = dirname(fileURLToPath(import.meta.url))
const CHROME = '/mnt/c/Program Files/Google/Chrome/Application/chrome.exe'
const FFMPEG = join(os.homedir(), '.local/bin/ffmpeg')

const arg = (n, d) => {
  const v = process.argv.find((a) => a.startsWith(`--${n}=`))
  return v ? v.split('=').slice(1).join('=') : d
}

const html = arg('html', 'el-turno.html')
const formato = arg('f', 'story')
const dur = Number(arg('dur', 12))
/* 30 reales. Con 15 los fundidos y los desplazamientos se ven a tirones:
   una animacion de 0,6s queda en 9 cuadros y el ojo lo nota. */
const fps = Number(arg('fps', 30))
/** Cuantos Chrome a la vez. Mas de 6 no acelera y empieza a tirar timeouts. */
const paralelo = Number(arg('jobs', 4))

/** ancho x alto de cada formato. `tarjeta` es la unica que no es video. */
const MEDIDA = { story: [1080, 1920], feed: [1080, 1350], tarjeta: [1200, 630] }
/** Las piezas quietas salen en un solo cuadro y no pasan por ffmpeg. */
const QUIETAS = new Set(['tarjeta'])

if (!MEDIDA[formato]) {
  throw new Error(`formato invalido: ${formato} (${Object.keys(MEDIDA).join(' | ')})`)
}
if (!existsSync(CHROME)) throw new Error(`no encuentro Chrome en ${CHROME}`)
if (!QUIETAS.has(formato) && !existsSync(FFMPEG)) {
  throw new Error(`no encuentro ffmpeg en ${FFMPEG}`)
}

const [ancho, alto] = MEDIDA[formato]
const total = Math.round(dur * fps)
const frames = join(AQUI, '.frames', formato)
const salida = join(AQUI, 'salida')

rmSync(frames, { recursive: true, force: true })
mkdirSync(frames, { recursive: true })
mkdirSync(salida, { recursive: true })

/** Ruta de WSL a URL file:// que entienda el Chrome de Windows. */
const aFileUrl = (p) =>
  'file:///' +
  execSync(`wslpath -w ${JSON.stringify(p)}`)
    .toString()
    .trim()
    .replace(/\\/g, '/')
    .replace(/ /g, '%20')

const aWin = (p) => execSync(`wslpath -w ${JSON.stringify(p)}`).toString().trim()

const urlBase = aFileUrl(resolve(AQUI, html))

function capturar(i, destino = join(frames, `f-${String(i).padStart(4, '0')}.png`)) {
  const t = (i / fps).toFixed(4)
  return correr(
    CHROME,
    [
      '--headless=new',
      '--disable-gpu',
      '--hide-scrollbars',
      '--force-device-scale-factor=1',
      // Sin esto el screenshot puede salir antes de que bajen las fuentes de
      // Google y el texto aparece con la tipografia de reemplazo.
      '--virtual-time-budget=5000',
      `--user-data-dir=${aWin(join(os.tmpdir(), `vexter-chrome-${i % paralelo}`))}`,
      `--window-size=${ancho},${alto}`,
      `--screenshot=${aWin(destino)}`,
      `${urlBase}?t=${t}&f=${formato}`,
    ],
    { stdio: 'ignore', timeout: 60000 },
  )
}

/* ── Modo foto ────────────────────────────────────────────────────────────
   Una pieza quieta es un cuadro y nada mas. Sale a --out, que por defecto es
   salida/ pero para la tarjeta apunta a apps/site/public/: ese PNG se versiona
   igual que el HTML, porque el og:image tiene que existir en el deploy. */
if (QUIETAS.has(formato)) {
  const destino = resolve(AQUI, arg('out', join(salida, `${html.replace(/\.html$/, '')}.png`)))
  mkdirSync(dirname(destino), { recursive: true })
  await capturar(0, destino)
  const kb = (statSync(destino).size / 1024).toFixed(1)
  console.log(`Listo: ${destino} · ${kb} KB`)
  // WhatsApp no muestra la preview si la imagen pesa de mas.
  if (Number(kb) > 300) console.warn('OJO: pasa los 300 KB. Achicala antes de subirla.')
  process.exit(0)
}

console.log(`Renderizando ${total} cuadros · ${formato} 1080x${alto} · ${fps}fps`)
const arranque = Date.now()

for (let i = 0; i < total; i += paralelo) {
  const lote = []
  for (let k = 0; k < paralelo && i + k < total; k++) lote.push(i + k)
  // De verdad en paralelo: cada Chrome arranca ~1,2s, y arrancarlos de a uno
  // multiplicaba el render por el numero de cuadros.
  await Promise.all(lote.map((n) => capturar(n)))
  const hechos = Math.min(i + paralelo, total)
  const seg = ((Date.now() - arranque) / 1000).toFixed(0)
  process.stdout.write(`\r  ${hechos}/${total} cuadros · ${seg}s   `)
}
console.log('')

const mp4 = join(salida, `${html.replace(/\.html$/, '')}-${formato}-1080x${alto}.mp4`)
execFileSync(
  FFMPEG,
  [
    '-y', '-v', 'error',
    '-framerate', String(fps),
    '-i', join(frames, 'f-%04d.png'),
    '-c:v', 'libx264', '-crf', '19', '-preset', 'slow',
    '-pix_fmt', 'yuv420p',
    // El mismo fps con el que se capturo. Poner uno mas alto aca solo duplica
    // cuadros: el archivo dice 30 y el movimiento sigue siendo el de captura.
    '-r', String(fps),
    mp4,
  ],
  { stdio: 'inherit' },
)

console.log(`\nListo: ${mp4}`)
