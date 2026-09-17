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
 *   node render.mjs --html=verdadero-o-inventado.html --f=tiktok --q=ep=monopoly
 *
 * DURACION: si la pieza declara <script id="duracion" type="application/json">
 * con los segundos, se usa esa y no hace falta --dur. Es para las piezas cuyos
 * textos duran lo que tardan en leerse: la duracion la decide el texto.
 *
 * `--q=` se pega a la URL de cada cuadro: sirve para las plantillas que sacan
 * varios videos de un mismo HTML. El nombre del mp4 lo incluye.
 *
 * SONIDO: si la pieza declara un <script id="sonidos" type="application/json">
 * con [{ t, tipo }], se lee una vez con --dump-dom, se sintetiza con
 * sonido.mjs y se mete en el mp4. Sin ese script, el video sale mudo como antes.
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
import { mkdirSync, rmSync, existsSync, statSync, readFileSync } from 'node:fs'
import http from 'node:http'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import os from 'node:os'
import { sintetizar } from './sonido.mjs'

const AQUI = dirname(fileURLToPath(import.meta.url))
const CHROME = '/mnt/c/Program Files/Google/Chrome/Application/chrome.exe'
const FFMPEG = join(os.homedir(), '.local/bin/ffmpeg')

const arg = (n, d) => {
  const v = process.argv.find((a) => a.startsWith(`--${n}=`))
  return v ? v.split('=').slice(1).join('=') : d
}

const html = arg('html', 'el-turno.html')
const formato = arg('f', 'story')
/** Si la pieza declara su duracion, manda la pieza (ver mas abajo). */
const durPedida = arg('dur')
/* 30 reales. Con 15 los fundidos y los desplazamientos se ven a tirones:
   una animacion de 0,6s queda en 9 cuadros y el ojo lo nota. */
const fps = Number(arg('fps', 30))
/** Cuantos Chrome a la vez. Mas de 6 no acelera y empieza a tirar timeouts. */
const paralelo = Number(arg('jobs', 4))
/** Parametros extra para la URL de cada cuadro, ej. `ep=monopoly`. */
const extra = arg('q', '')
/** Cada render tiene su propia carpeta de cuadros y su propio perfil de
 *  Chrome, con nombre de pieza + formato + `--q`. Con nombres fijos, dos
 *  renders a la vez se pisaban: pelean por el perfil (`LockFileEx: Función
 *  incorrecta`, pasó el 2026-09-17) y el que arranca borra los cuadros del
 *  otro. Las dos carpetas se crean al empezar y se borran al terminar bien. */
const clave = `${html.replace(/\.html$/, '')}-${formato}${extra ? '-' + extra : ''}`.replace(/[^\w.-]/g, '_')
const perfil = `vexter-chrome-${clave}`
/** Piezas 3D (three.js). Por file:// Chrome bloquea los modulos ES y los
 *  cuadros salen NEGROS: `--http` sirve la carpeta con un servidor local.
 *  `--gl` cambia `--disable-gpu` por WebGL de software (SwiftShader). */
const porHttp = process.argv.includes('--http')
const conGl = process.argv.includes('--gl')
const flagsGl = conGl ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--disable-gpu']

/** ancho x alto de cada formato. `tarjeta` es la unica que no es video.
 *  `tiktok` mide lo mismo que `story`: lo que cambia son los margenes que tapa
 *  la interfaz (334 px abajo, 140 a la derecha), y eso lo resuelve cada pieza. */
const MEDIDA = { story: [1080, 1920], feed: [1080, 1350], tiktok: [1080, 1920], tarjeta: [1200, 630], perfil: [1080, 1080] }
/** Las piezas quietas salen en un solo cuadro y no pasan por ffmpeg.
 *  `perfil` es la foto de perfil de las redes: cuadrada, la recortan en circulo. */
const QUIETAS = new Set(['tarjeta', 'perfil'])

if (!MEDIDA[formato]) {
  throw new Error(`formato invalido: ${formato} (${Object.keys(MEDIDA).join(' | ')})`)
}
if (!existsSync(CHROME)) throw new Error(`no encuentro Chrome en ${CHROME}`)
if (!QUIETAS.has(formato) && !existsSync(FFMPEG)) {
  throw new Error(`no encuentro ffmpeg en ${FFMPEG}`)
}

const [ancho, alto] = MEDIDA[formato]
const frames = join(AQUI, '.frames', clave)
/* Se llama solo si el render salio bien: si falla, los cuadros quedan para
   mirar que paso. */
function limpiar() {
  const dirs = [frames, join(os.tmpdir(), `${perfil}-dom`)]
  for (let k = 0; k < paralelo; k++) dirs.push(join(os.tmpdir(), `${perfil}-${k}`))
  for (const d of dirs) {
    try { rmSync(d, { recursive: true, force: true }) } catch { /* Chrome puede tardar en soltarla */ }
  }
}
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

/** Servidor estatico de tools/video-factory, solo mientras dura el render. */
function servir(raiz) {
  const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json',
    '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary' }
  return new Promise((ok) => {
    const srv = http.createServer((req, res) => {
      const ruta = join(raiz, decodeURIComponent(req.url.split('?')[0]))
      if (!ruta.startsWith(raiz) || !existsSync(ruta) || statSync(ruta).isDirectory()) { res.writeHead(404); res.end(); return }
      const ext = ruta.slice(ruta.lastIndexOf('.'))
      res.writeHead(200, { 'Content-Type': TIPOS[ext] || 'application/octet-stream' })
      res.end(readFileSync(ruta))
    })
    srv.listen(0, '0.0.0.0', () => { srv.unref(); ok(srv.address().port) })
  })
}

const urlBase = porHttp
  ? `http://localhost:${await servir(AQUI)}/${html}`
  : aFileUrl(resolve(AQUI, html))

/* La pieza se lee UNA vez antes de capturar, con --dump-dom, porque su JS arma
   dos cosas que dependen del episodio: la lista de sonidos y la duracion. */
let dom = ''
let dur = Number(durPedida ?? 12)
if (!QUIETAS.has(formato)) {
  /* ASINCRONO a proposito: con --http el servidor vive en este mismo proceso.
     Un execFileSync bloquea el event loop, el servidor no puede contestarle a
     Chrome, Chrome espera la pagina y Node espera a Chrome: timeout a los 60 s */
  dom = (await promisify(execFile)(
    CHROME,
    ['--headless=new', ...flagsGl, '--virtual-time-budget=5000',
     `--user-data-dir=${aWin(join(os.tmpdir(), `${perfil}-dom`))}`,
     '--dump-dom', `${urlBase}?t=0&f=${formato}${extra ? '&' + extra : ''}`],
    { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 120000 },
  )).stdout
  const d = dom.match(/<script id="duracion" type="application\/json">([\s\S]*?)<\/script>/)
  if (d) {
    const propia = Number(d[1])
    // Un --dur distinto cortaria textos antes de que se lean: mejor frenar.
    if (durPedida !== undefined && Math.abs(Number(durPedida) - propia) > .001) {
      throw new Error(`la pieza dura ${propia} s y pediste --dur=${durPedida}: saca --dur, la pieza ya sabe cuanto dura`)
    }
    dur = propia
  }
}
const total = Math.round(dur * fps)

function capturar(i, destino = join(frames, `f-${String(i).padStart(4, '0')}.png`)) {
  const t = (i / fps).toFixed(4)
  return correr(
    CHROME,
    [
      '--headless=new',
      ...flagsGl,
      '--hide-scrollbars',
      '--force-device-scale-factor=1',
      // Sin esto el screenshot puede salir antes de que bajen las fuentes de
      // Google y el texto aparece con la tipografia de reemplazo.
      '--virtual-time-budget=5000',
      `--user-data-dir=${aWin(join(os.tmpdir(), `${perfil}-${i % paralelo}`))}`,
      `--window-size=${ancho},${alto}`,
      `--screenshot=${aWin(destino)}`,
      `${urlBase}?t=${t}&f=${formato}${extra ? '&' + extra : ''}`,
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
  // WhatsApp no muestra la preview del link si la imagen pesa de mas.
  if (formato === 'tarjeta' && Number(kb) > 300) console.warn('OJO: pasa los 300 KB. Achicala antes de subirla.')
  limpiar()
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

const sufijo = extra ? '-' + extra.replace(/[^a-z0-9]+/gi, '-') : ''
const mp4 = join(salida, `${html.replace(/\.html$/, '')}${sufijo}-${formato}-1080x${alto}.mp4`)

/* El sonido: la pieza lo declara (en el DOM que se leyo al principio), aca se
   sintetiza. */
const audio = []
{
  const m = dom.match(/<script id="sonidos" type="application\/json">([\s\S]*?)<\/script>/)
  if (m) {
    const wav = join(frames, 'audio.wav')
    const cues = JSON.parse(m[1])
    sintetizar(cues, dur, wav)
    audio.push('-i', wav, '-map', '0:v', '-map', '1:a', '-c:a', 'aac', '-b:a', '160k')
    console.log(`Sonido: ${cues.length} efectos`)
  }
}

execFileSync(
  FFMPEG,
  [
    '-y', '-v', 'error',
    '-framerate', String(fps),
    '-i', join(frames, 'f-%04d.png'),
    ...audio,
    '-t', String(dur),
    '-c:v', 'libx264', '-crf', '19', '-preset', 'slow',
    '-pix_fmt', 'yuv420p',
    // El mismo fps con el que se capturo. Poner uno mas alto aca solo duplica
    // cuadros: el archivo dice 30 y el movimiento sigue siendo el de captura.
    '-r', String(fps),
    mp4,
  ],
  { stdio: 'inherit' },
)

limpiar()
console.log(`\nListo: ${mp4}`)
