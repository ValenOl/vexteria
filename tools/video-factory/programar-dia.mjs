#!/usr/bin/env node
/**
 * El planificador. Corre UNA vez por día, a la mañana, y deja agendado a qué
 * hora hay que revisar cada liga.
 *
 *   node programar-dia.mjs              # agenda de verdad (crea las tareas)
 *   node programar-dia.mjs --simular    # solo dice qué haría
 *
 * Para cada liga mira los partidos de hoy y, si hay, agenda una revisión
 * DOS HORAS después de que arranca el último. A esa hora corre
 * `verificar-y-hacer.mjs`, que confirma que terminaron y hace el video. Si
 * una liga ya terminó todos sus partidos, la revisión se agenda para dentro
 * de dos minutos.
 *
 * Por qué no mirar cada media hora todo el día: cada consulta abre un Chrome
 * y tarda ~20 s. Así son 6 consultas a la mañana y unas pocas a la noche.
 */
import { execFileSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { agenda, hoyDDMM, LIGAS } from './datos-futbol.mjs'
import { avisar } from './avisar.mjs'
import { marcar } from './estado.mjs'

const AQUI = dirname(fileURLToPath(import.meta.url))
const simular = process.argv.includes('--simular')

const aWin = (p) => execFileSync('wslpath', ['-w', p]).toString().trim()
const masHoras = (hhmm, horas) => {
  const [h, m] = hhmm.split(':').map(Number)
  const t = h * 60 + m + horas * 60
  return `${String(Math.floor(t / 60) % 24).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`
}
const enDosMinutos = () => {
  const ar = new Date(Date.now() - 3 * 3600 * 1000 + 2 * 60 * 1000)
  return `${String(ar.getUTCHours()).padStart(2, '0')}:${String(ar.getUTCMinutes()).padStart(2, '0')}`
}

/* La tarea de Windows corre WSL, que es donde viven Chrome-vía-wslpath,
   ffmpeg y node. `/f` pisa la tarea del día anterior. */
function agendar(clave, hora) {
  const cmd = `wsl.exe bash -lc "cd '${AQUI}' && node verificar-y-hacer.mjs --liga=${clave} >> automatico.log 2>&1"`
  const args = ['/create', '/tn', `Vexter fútbol ${clave}`, '/tr', cmd, '/sc', 'once', '/st', hora, '/f']
  if (simular) { console.log(`  [simulado] schtasks ${args.join(' ')}`); return }
  execFileSync('schtasks.exe', args, { stdio: 'pipe' })
}

console.log(`Planificando el ${hoyDDMM()}${simular ? ' (simulado)' : ''}`)
const agendadas = []
for (const clave of Object.keys(LIGAS)) {
  let estado
  try {
    estado = agenda(clave)
  } catch (e) {
    console.warn(`  ${clave}: no pude leer Promiedos (${e.message})`)
    continue
  }
  if (!estado.partidos.length) {
    console.log(`  ${clave}: hoy no juega`)
    if (!simular) marcar(clave, { etapa: 'sin-partidos' })
    continue
  }
  const hora = estado.ultimoInicio ? masHoras(estado.ultimoInicio, 2) : enDosMinutos()
  const motivo = estado.ultimoInicio
    ? `último partido ${estado.ultimoInicio}`
    : `los ${estado.partidos.length} ya terminaron`
  console.log(`  ${clave}: ${estado.partidos.length} partidos (${motivo}) → revisión ${hora}`)
  try {
    agendar(clave, hora)
    agendadas.push(`${clave} ${hora}`)
    if (!simular) marcar(clave, { etapa: 'agendado', hora, partidos: estado.partidos.length,
      terminados: estado.jugados, detalle: motivo })
  } catch (e) {
    console.warn(`  ${clave}: no pude agendar la tarea (${e.message.split('\n')[0]})`)
  }
}
avisar(agendadas.length
  ? `Hoy reviso: ${agendadas.join(' · ')}`
  : 'Hoy no juega ninguna de las 6 ligas.')

console.log(`\nLas tareas quedan en el Programador de Windows como "Vexter fútbol <liga>".`)
console.log(`Para instalar el planificador de todos los días, una sola vez:`)
console.log(`  schtasks.exe /create /tn "Vexter planificador" /tr "wsl.exe bash -lc \\"cd '${AQUI}' && node programar-dia.mjs >> automatico.log 2>&1\\"" /sc daily /st 09:00 /f`)
