#!/usr/bin/env node
/**
 * Le cambia el sonido a un mp4 ya renderizado, sin volver a sacar los cuadros.
 *
 * Por que existe: un render de 30 s son ~25 minutos de Chrome, y el sonido es
 * lo ultimo que se ajusta. La pieza sigue siendo la fuente de verdad: este
 * script la lee con --dump-dom (igual que render.mjs), sintetiza su
 * <script id="sonidos"> con sonido.mjs y reemplaza SOLO la pista de audio.
 * El video se copia tal cual (-c:v copy), sin recomprimir.
 *
 * Uso:
 *   node sonorizar.mjs --html=gran-premio.html --f=story
 *   node sonorizar.mjs --html=quiz.html --f=tiktok --q=ep=cultura
 *
 * Lee el mp4 de salida/ con el mismo nombre que le pone render.mjs.
 */
import { execFile, execFileSync, execSync } from 'node:child_process'
import { existsSync, readFileSync, renameSync, rmSync } from 'node:fs'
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
const html = arg('html')
const formato = arg('f', 'story')
const extra = arg('q', '')
if (!html) throw new Error('falta --html=pieza.html')

const MEDIDA = { story: 1920, feed: 1350, tiktok: 1920 }
const alto = MEDIDA[formato]
if (!alto) throw new Error(`formato invalido para video: ${formato}`)

const sufijo = extra ? '-' + extra.replace(/[^a-z0-9]+/gi, '-') : ''
const mp4 = join(AQUI, 'salida', `${html.replace(/\.html$/, '')}${sufijo}-${formato}-1080x${alto}.mp4`)
if (!existsSync(mp4)) throw new Error(`no existe ${mp4}: primero render.mjs`)

const aWin = (p) => execSync(`wslpath -w ${JSON.stringify(p)}`).toString().trim()
/* piezas 3D: igual que en render.mjs, `--http` las sirve y `--gl` da WebGL */
const porHttp = process.argv.includes('--http')
const flagsGl = process.argv.includes('--gl') ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--disable-gpu']
let srv = null
let url = 'file:///' + aWin(resolve(AQUI, html)).replace(/\\/g, '/').replace(/ /g, '%20')
if (porHttp) {
  srv = http.createServer((req, res) => {
    const ruta = join(AQUI, decodeURIComponent(req.url.split('?')[0]))
    if (!ruta.startsWith(AQUI) || !existsSync(ruta)) { res.writeHead(404); res.end(); return }
    const tipo = ruta.endsWith('.html') ? 'text/html' : ruta.endsWith('.js') || ruta.endsWith('.mjs') ? 'text/javascript' : 'application/octet-stream'
    res.writeHead(200, { 'Content-Type': tipo })
    res.end(readFileSync(ruta))
  })
  await new Promise((ok) => srv.listen(0, '0.0.0.0', ok))
  url = `http://localhost:${srv.address().port}/${html}`
}

const dom = await new Promise((ok, mal) => execFile(
  CHROME,
  ['--headless=new', ...flagsGl, '--virtual-time-budget=5000',
   `--user-data-dir=${aWin(join(os.tmpdir(), 'vexter-chrome-sonorizar'))}`,
   '--dump-dom', `${url}?t=0&f=${formato}${extra ? '&' + extra : ''}`],
  { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 90000 },
  (err, out) => (err ? mal(err) : ok(out)),
))
srv?.close()
/* la misma regex que render.mjs: primero el id y despues el type */
const s = dom.match(/<script id="sonidos" type="application\/json">([\s\S]*?)<\/script>/)
const d = dom.match(/<script id="duracion" type="application\/json">([\s\S]*?)<\/script>/)
if (!s) throw new Error('la pieza no declara <script id="sonidos" type="application/json">')
if (!d) throw new Error('la pieza no declara <script id="duracion" type="application/json">')

const cues = JSON.parse(s[1])
const dur = Number(d[1])
const wav = join(os.tmpdir(), `sonorizar-${process.pid}.wav`)
sintetizar(cues, dur, wav)

const tmp = mp4.replace(/\.mp4$/, '.sonorizando.mp4')
execFileSync(FFMPEG, ['-y', '-v', 'error', '-i', mp4, '-i', wav,
  '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '160k', '-t', String(dur), tmp],
  { stdio: 'inherit' })
renameSync(tmp, mp4)
rmSync(wav, { force: true })
console.log(`Listo: ${cues.length} sonidos en ${mp4}`)
