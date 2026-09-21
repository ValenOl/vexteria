#!/usr/bin/env node
/**
 * El tablero: en qué anda el sistema automático.
 *
 *   node estado.mjs            # lo muestra en la terminal y arma estado.html
 *   node estado.mjs --abrir    # además lo abre en el navegador
 *
 * Cada paso (planificar, revisar, armar, entregar) escribe acá con `marcar`,
 * y esto lo muestra. `estado.html` se refresca solo cada 30 segundos, así se
 * puede dejar abierto en una pestaña mientras corren los partidos.
 */
import { execFile } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const AQUI = dirname(fileURLToPath(import.meta.url))
const ARCHIVO = join(AQUI, 'estado.json')
const PAGINA = join(AQUI, 'estado.html')

export const ahora = () => new Date(Date.now() - 3 * 3600 * 1000).toISOString().replace('T', ' ').slice(0, 16)
const hoy = () => ahora().slice(0, 10)

const ETAPAS = {
  agendado: { texto: 'Agendado', color: '#9AA4B2' },
  esperando: { texto: 'Esperando que termine', color: '#F5C518' },
  armando: { texto: 'Armando el video', color: '#6FE9FF' },
  listo: { texto: 'Listo para subir', color: '#C6FF4A' },
  error: { texto: 'Falló', color: '#FF6B6B' },
  /* la fecha se leyó bien pero algo no cierra y NO se publicó solo: hay que
     mirarlo antes de subir nada */
  revisar: { texto: 'Revisalo vos', color: '#FF9F43' },
  'sin-partidos': { texto: 'Hoy no juega', color: '#5A6472' },
}

export function leer() {
  if (!existsSync(ARCHIVO)) return { dia: hoy(), ligas: {} }
  const d = JSON.parse(readFileSync(ARCHIVO, 'utf8'))
  return d.dia === hoy() ? d : { dia: hoy(), ligas: {} }
}

/** Marca en qué anda una liga. Lo llaman el planificador y la revisión. */
export function marcar(clave, cambios) {
  const d = leer()
  const previo = d.ligas[clave] || { historia: [] }
  const ahoraHs = ahora().slice(11)
  const historia = [...(previo.historia || [])]
  if (cambios.etapa && cambios.etapa !== previo.etapa) historia.push(`${ahoraHs} ${ETAPAS[cambios.etapa]?.texto || cambios.etapa}`)
  d.ligas[clave] = { ...previo, ...cambios, historia: historia.slice(-8), actualizado: ahoraHs }
  writeFileSync(ARCHIVO, JSON.stringify(d, null, 2))
  pagina(d)
  return d
}

/* ── La página ──────────────────────────────────────────────────────────── */
function pagina(d = leer()) {
  const filas = Object.entries(d.ligas).map(([clave, l]) => {
    const e = ETAPAS[l.etapa] || { texto: l.etapa || '—', color: '#9AA4B2' }
    return `<tr>
      <td class="liga">${clave}</td>
      <td><span class="pill" style="background:${e.color}1a;color:${e.color};border-color:${e.color}55">${e.texto}</span></td>
      <td>${l.hora || '—'}</td>
      <td>${l.partidos != null ? `${l.terminados ?? 0}/${l.partidos}` : '—'}</td>
      <td class="det">${l.detalle || ''}</td>
      <td class="hist">${(l.historia || []).slice(-3).join(' · ')}</td>
    </tr>`
  }).join('')

  writeFileSync(PAGINA, `<!doctype html><html lang="es"><meta charset="utf-8">
<meta http-equiv="refresh" content="30">
<title>Vexter fútbol · tablero</title>
<style>
  *{box-sizing:border-box;margin:0;padding:0}
  body{background:#080B0F;color:#F5F7FA;font-family:'Inter Tight',system-ui,sans-serif;padding:48px}
  h1{font-size:34px;letter-spacing:-.02em}
  .sub{color:#9AA4B2;margin-top:6px;font-size:15px}
  table{width:100%;margin-top:28px;border-collapse:collapse;font-size:15px}
  th{text-align:left;color:#9AA4B2;font-size:12px;letter-spacing:.14em;text-transform:uppercase;padding:0 12px 10px}
  td{padding:14px 12px;border-top:1px solid #1B2230;vertical-align:top}
  .liga{font-weight:700;text-transform:uppercase;letter-spacing:.04em}
  .pill{display:inline-block;padding:5px 12px;border-radius:999px;border:1px solid;font-weight:700;font-size:13px;white-space:nowrap}
  .det{color:#C7CFDA}
  .hist{color:#5A6472;font-size:13px}
  footer{margin-top:28px;color:#5A6472;font-size:13px}
</style>
<h1>Vexter fútbol · tablero</h1>
<div class="sub">Día ${d.dia} · se actualiza solo cada 30 segundos</div>
<table>
  <tr><th>Liga</th><th>Estado</th><th>Revisión</th><th>Partidos</th><th>Detalle</th><th>Últimos pasos</th></tr>
  ${filas || '<tr><td colspan="6" class="det">Todavía no corrió el planificador de hoy.</td></tr>'}
</table>
<footer>La bitácora completa está en automatico.log</footer>
</html>`)
}

/* ── En la terminal ─────────────────────────────────────────────────────── */
if ((process.argv[1] || '').endsWith('estado.mjs')) {
  const d = leer()
  pagina(d)
  console.log(`Vexter fútbol · ${d.dia}\n`)
  const ligas = Object.entries(d.ligas)
  if (!ligas.length) console.log('  todavía no corrió el planificador de hoy')
  for (const [clave, l] of ligas) {
    const e = ETAPAS[l.etapa]?.texto || l.etapa || '—'
    const partidos = l.partidos != null ? `${l.terminados ?? 0}/${l.partidos}` : '—'
    console.log(`  ${clave.padEnd(11)} ${e.padEnd(24)} revisión ${String(l.hora || '—').padEnd(6)} partidos ${partidos}  ${l.detalle || ''}`)
  }
  console.log(`\nTablero: ${PAGINA}`)
  if (process.argv.includes('--abrir')) {
    execFile('explorer.exe', [PAGINA.replace('/mnt/c', 'C:').replace(/\//g, '\\')], () => {})
  }
}
