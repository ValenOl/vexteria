#!/usr/bin/env node
/**
 * El aviso: deja la línea en la bitácora y muestra el globito de Windows.
 *
 *   import { avisar } from './avisar.mjs'
 *   avisar('Premier: haciendo el video…')
 *   node avisar.mjs "texto suelto"     # para probar
 *
 * Se usa el globo clásico de la barra de tareas (NotifyIcon) porque no
 * necesita instalar nada: en esta máquina no hay `msg.exe` ni BurntToast.
 * Si el aviso falla, NO frena el video: solo queda la línea en la bitácora.
 */
import { execFile } from 'node:child_process'
import { appendFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const AQUI = dirname(fileURLToPath(import.meta.url))
const BITACORA = join(AQUI, 'automatico.log')

/** hora de Argentina, aunque la máquina esté en UTC */
export const ahora = () =>
  new Date(Date.now() - 3 * 3600 * 1000).toISOString().replace('T', ' ').slice(0, 16)

export function avisar(texto, { globo = true } = {}) {
  const linea = `${ahora()} · ${texto}`
  console.log(linea)
  try { appendFileSync(BITACORA, linea + '\n') } catch { /* la bitácora no puede frenar nada */ }
  if (!globo) return
  const ps = `Add-Type -AssemblyName System.Windows.Forms
$n = New-Object System.Windows.Forms.NotifyIcon
$n.Icon = [System.Drawing.SystemIcons]::Information
$n.Visible = $true
$n.ShowBalloonTip(8000, 'Vexter fútbol', ${JSON.stringify(texto).replace(/"/g, "'")}, 'Info')
Start-Sleep -Seconds 9
$n.Dispose()`
  /* en segundo plano: el aviso no puede demorar el render */
  execFile('powershell.exe', ['-NoProfile', '-WindowStyle', 'Hidden', '-Command', ps],
    { timeout: 20000 }, () => {})
}

if ((process.argv[1] || '').endsWith('avisar.mjs')) avisar(process.argv[2] || 'Aviso de prueba')
