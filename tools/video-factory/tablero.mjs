#!/usr/bin/env node
/**
 * El tablero con botones. Levanta un servidor chiquito en localhost:4545.
 *
 *   node tablero.mjs            # lo levanta
 *   node tablero.mjs --abrir    # lo levanta y abre el navegador
 *
 * Por qué un servidor y no el HTML suelto: una página abierta como archivo no
 * puede ejecutar comandos. Con el servidor, los botones "Planificar ahora" y
 * "Hacer el video" corren de verdad.
 *
 * No usa ninguna dependencia: http de Node y listo.
 */
import { spawn } from 'node:child_process'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import http from 'node:http'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { LIGAS } from './datos-futbol.mjs'

const AQUI = dirname(fileURLToPath(import.meta.url))
const PUERTO = 4545
const ESTADO = join(AQUI, 'estado.json')
const BITACORA = join(AQUI, 'automatico.log')

/* qué está corriendo ahora, para que el botón no dispare dos veces */
const corriendo = new Map()

const ahoraAR = () => new Date(Date.now() - 3 * 3600 * 1000).toISOString().replace('T', ' ').slice(0, 16)

/* cuántos cuadros lleva el render en curso: cada cuadro es un archivo */
function cuadrosHechos() {
  const dir = join(AQUI, '.frames', 'futbol-fecha-tiktok-auto_1')
  try { return readdirSync(dir).filter((f) => f.endsWith('.png')).length } catch { return 0 }
}

function estado() {
  const base = existsSync(ESTADO) ? JSON.parse(readFileSync(ESTADO, 'utf8')) : { dia: '', ligas: {} }
  for (const l of Object.values(base.ligas)) {
    if (l.etapa === 'armando' && l.cuadros) {
      l.hechos = cuadrosHechos()
      l.avance = Math.min(99, Math.round((l.hechos / l.cuadros) * 100))
    }
  }
  const log = existsSync(BITACORA)
    ? readFileSync(BITACORA, 'utf8').trim().split('\n').slice(-12).reverse()
    : []
  return { ...base, log, corriendo: [...corriendo.keys()], ligasConocidas: Object.keys(LIGAS), ahora: ahoraAR() }
}

function correr(tarea, comando, args) {
  if (corriendo.has(tarea)) return { ok: false, motivo: 'ya está corriendo' }
  const hijo = spawn(comando, args, { cwd: AQUI, detached: true, stdio: 'ignore' })
  corriendo.set(tarea, Date.now())
  hijo.on('exit', () => corriendo.delete(tarea))
  hijo.unref()
  return { ok: true }
}

const PAGINA = `<!doctype html><html lang="es"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Vexter fútbol</title>
<style>
  *{box-sizing:border-box;margin:0;padding:0}
  :root{
    --fondo:#070A0F; --panel:#0E131B; --linea:#1B2430; --tinta:#F2F5F9; --gris:#8A97A8;
    --cyan:#6FE9FF; --lima:#C6FF4A; --ambar:#F5C518; --rojo:#FF6B6B;
  }
  body{background:var(--fondo);color:var(--tinta);font:15px/1.5 'Inter Tight',system-ui,sans-serif;
    padding:40px 32px 64px;max-width:1180px;margin:0 auto}
  header{display:flex;align-items:center;gap:16px;flex-wrap:wrap}
  h1{font-size:30px;letter-spacing:-.03em}
  .punto{width:10px;height:10px;border-radius:50%;background:var(--lima);box-shadow:0 0 12px var(--lima)}
  .sub{color:var(--gris);font-size:14px;margin-top:4px;width:100%}
  .acciones{margin-left:auto;display:flex;gap:10px}
  button{font:inherit;font-weight:700;font-size:14px;border-radius:12px;padding:11px 18px;cursor:pointer;
    border:1px solid var(--linea);background:var(--panel);color:var(--tinta);transition:.15s}
  button:hover{border-color:var(--cyan);color:var(--cyan)}
  button.primario{background:var(--cyan);border-color:var(--cyan);color:#05080C}
  button.primario:hover{filter:brightness(1.1);color:#05080C}
  button:disabled{opacity:.45;cursor:default}
  .grilla{margin-top:26px;display:grid;gap:14px;grid-template-columns:repeat(auto-fill,minmax(540px,1fr))}
  .carta{background:var(--panel);border:1px solid var(--linea);border-radius:18px;padding:20px 22px}
  .arriba{display:flex;align-items:center;gap:12px}
  .liga{font-weight:800;letter-spacing:.06em;text-transform:uppercase;font-size:15px}
  .chip{font-size:12px;font-weight:700;padding:4px 10px;border-radius:999px;border:1px solid}
  .hora{margin-left:auto;color:var(--gris);font-size:13px}
  .detalle{color:var(--gris);font-size:13.5px;margin-top:10px;min-height:20px}
  .avance{margin-top:12px}
  .avance .riel{height:8px;border-radius:99px;background:#16202C;overflow:hidden}
  .avance .relleno{height:100%;border-radius:99px;background:linear-gradient(90deg,#6FE9FF,#C6FF4A);
    transition:width .6s ease}
  .avance .texto{display:flex;justify-content:space-between;font-size:12px;color:var(--gris);margin-top:6px}
  .pasos{display:flex;align-items:center;gap:0;margin-top:16px}
  .paso{flex:1;display:flex;flex-direction:column;gap:7px;align-items:center;position:relative}
  .bolita{width:16px;height:16px;border-radius:50%;background:#1B2430;border:2px solid #2A3646;z-index:1}
  .paso.ok .bolita{background:var(--lima);border-color:var(--lima)}
  .paso.activo .bolita{background:var(--cyan);border-color:var(--cyan);animation:late 1.3s infinite}
  .paso.mal .bolita{background:var(--rojo);border-color:var(--rojo)}
  @keyframes late{0%,100%{box-shadow:0 0 0 0 rgba(111,233,255,.6)}50%{box-shadow:0 0 0 9px rgba(111,233,255,0)}}
  .paso span{font-size:11.5px;color:var(--gris);letter-spacing:.04em;text-transform:uppercase;text-align:center}
  .paso.ok span,.paso.activo span{color:var(--tinta)}
  .barra{position:absolute;top:7px;left:50%;width:100%;height:2px;background:#1B2430}
  .paso:last-child .barra{display:none}
  .paso.ok .barra{background:var(--lima)}
  .pie{display:flex;align-items:center;gap:10px;margin-top:18px}
  .pie .partidos{color:var(--gris);font-size:13px;margin-right:auto}
  .log{margin-top:30px;background:var(--panel);border:1px solid var(--linea);border-radius:18px;padding:18px 22px}
  .log h2{font-size:12px;letter-spacing:.16em;color:var(--gris);text-transform:uppercase}
  .log div{font-family:ui-monospace,monospace;font-size:12.5px;color:#9FB0C4;padding:5px 0;border-top:1px solid #131A24}
  .log div:first-of-type{border:0;color:var(--tinta)}
</style>
<header>
  <div class="punto"></div>
  <h1>Vexter fútbol</h1>
  <div class="acciones">
    <button class="primario" onclick="accion('planificar')">Planificar el día</button>
    <button onclick="cargar()">Actualizar</button>
  </div>
  <div class="sub" id="sub">cargando…</div>
  <div class="sub" id="vida" style="color:var(--lima)">·</div>
</header>
<div class="grilla" id="grilla"></div>
<div class="log"><h2>Últimos movimientos</h2><div id="log"></div></div>
<script>
const PASOS = ['agendado', 'esperando', 'armando', 'listo']
const NOMBRES = { agendado:'Agendado', esperando:'Esperando', armando:'Armando', listo:'Listo' }
const COLOR = { agendado:'#8A97A8', esperando:'#F5C518', armando:'#6FE9FF', listo:'#C6FF4A', error:'#FF6B6B', 'sin-partidos':'#5A6472' }
const TEXTO = { agendado:'Agendado', esperando:'Esperando que termine', armando:'Armando el video', listo:'Listo para subir', error:'Falló', 'sin-partidos':'Hoy no juega' }

let ultima = null
function reloj() {
  const v = document.getElementById('vida')
  if (!ultima) return
  const seg = Math.round((Date.now() - ultima) / 1000)
  v.textContent = seg < 3 ? 'actualizado recién' : 'actualizado hace ' + seg + ' s'
  v.style.color = seg > 25 ? 'var(--rojo)' : 'var(--lima)'
}
setInterval(reloj, 1000)

async function cargar() {
  let d
  try {
    d = await (await fetch('/api/estado', { cache: 'no-store' })).json()
  } catch (e) {
    /* si el servidor no está, se avisa en pantalla en vez de quedar quieto */
    document.getElementById('vida').textContent = 'sin conexión con el tablero (¿se cerró la ventana de Vexter?)'
    document.getElementById('vida').style.color = 'var(--rojo)'
    return
  }
  ultima = Date.now(); reloj()
  document.getElementById('sub').textContent =
    \`Día \${d.dia || '—'} · actualizado \${d.ahora}\${d.corriendo.length ? ' · corriendo: ' + d.corriendo.join(', ') : ''}\`
  const ligas = d.ligasConocidas.map((c) => [c, d.ligas[c] || {}])
  document.getElementById('grilla').innerHTML = ligas.map(([clave, l]) => {
    const etapa = l.etapa || 'sin-datos'
    const idx = PASOS.indexOf(etapa)
    const pasos = PASOS.map((p, i) => {
      const cls = etapa === 'error' && i === idx ? 'mal' : i < idx ? 'ok' : i === idx ? (etapa === 'listo' ? 'ok' : 'activo') : ''
      return \`<div class="paso \${cls}"><div class="barra"></div><div class="bolita"></div><span>\${NOMBRES[p]}</span></div>\`
    }).join('')
    const color = COLOR[etapa] || '#5A6472'
    const ocupado = d.corriendo.includes(clave)
    return \`<div class="carta">
      <div class="arriba">
        <div class="liga">\${clave}</div>
        <div class="chip" style="color:\${color};border-color:\${color}55;background:\${color}14">\${TEXTO[etapa] || 'Sin datos de hoy'}</div>
        <div class="hora">\${l.hora ? 'revisión ' + l.hora : ''}</div>
      </div>
      <div class="pasos">\${pasos}</div>
      <div class="detalle">\${l.detalle || ''}</div>
      \${l.avance != null ? \`<div class="avance">
        <div class="riel"><div class="relleno" style="width:\${l.avance}%"></div></div>
        <div class="texto"><span>\${l.hechos} de \${l.cuadros} cuadros</span><span>\${l.avance}%</span></div>
      </div>\` : ''}
      <div class="pie">
        <div class="partidos">\${l.partidos != null ? \`\${l.terminados ?? 0} de \${l.partidos} partidos terminados\` : 'sin datos de hoy'}</div>
        <button onclick="accion('revisar', '\${clave}')" \${ocupado ? 'disabled' : ''}>Revisar ahora</button>
        <button onclick="accion('forzar', '\${clave}')" \${ocupado ? 'disabled' : ''}>Hacer igual</button>
      </div>
    </div>\`
  }).join('')
  document.getElementById('log').innerHTML = d.log.map((l) => \`<div>\${l}</div>\`).join('') || '<div>sin movimientos todavía</div>'
}
async function accion(que, liga) {
  await fetch('/api/' + que + (liga ? '?liga=' + liga : ''), { method: 'POST' })
  setTimeout(cargar, 600)
}
cargar(); setInterval(cargar, 5000)
</script>
</html>`

http.createServer((req, res) => {
  const url = new URL(req.url, `http://localhost:${PUERTO}`)
  const liga = url.searchParams.get('liga')
  const json = (o) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)) }

  if (url.pathname === '/') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); return res.end(PAGINA) }
  if (url.pathname === '/api/estado') return json(estado())
  if (req.method === 'POST' && url.pathname === '/api/planificar') {
    return json(correr('planificador', 'node', [join(AQUI, 'programar-dia.mjs')]))
  }
  if (req.method === 'POST' && url.pathname === '/api/revisar' && LIGAS[liga]) {
    return json(correr(liga, 'node', [join(AQUI, 'verificar-y-hacer.mjs'), `--liga=${liga}`]))
  }
  if (req.method === 'POST' && url.pathname === '/api/forzar' && LIGAS[liga]) {
    return json(correr(liga, 'node', [join(AQUI, 'hacer-fecha.mjs'), `--liga=${liga}`, '--forzar']))
  }
  res.writeHead(404); res.end('no está')
}).listen(PUERTO, () => {
  console.log(`Tablero en http://localhost:${PUERTO}`)
  if (process.argv.includes('--abrir')) {
    spawn('explorer.exe', [`http://localhost:${PUERTO}`], { detached: true, stdio: 'ignore' }).unref()
  }
})
