#!/usr/bin/env node
/**
 * Arma una página con los links de WhatsApp y el mensaje YA CARGADO.
 *
 * `wa.me/<numero>?text=<mensaje>` es la forma oficial y documentada de abrir
 * un chat con el texto escrito. La persona solo aprieta enviar.
 *
 * No es envío masivo y no lo pretende: no existe forma legítima de mandar en
 * frío a varios a la vez. Las listas de difusión solo llegan a quien ya te
 * tiene agendado, y la API oficial exige consentimiento previo. Esto reduce
 * la fricción de trece copiar-y-pegar a dos clicks por contacto, nada más.
 *
 * Uso: node armar-envios.mjs --csv=salida/tanda-2.csv
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const AQUI = dirname(fileURLToPath(import.meta.url))
const arg = (n, d) => {
  const v = process.argv.find((a) => a.startsWith(`--${n}=`))
  return v ? v.split('=').slice(1).join('=') : d
}

/** El mensaje aprobado. Se cambia acá y se regenera la página. */
const MENSAJE = `Hola, ¿cómo estás? Soy Valentín Olivero, desarrollador. Trabajo desde Río Tercero, Córdoba.

Te escribo para presentarte un servicio que puede servirte: asistentes virtuales que responden las consultas de un negocio las 24 horas. Informan precios y horarios, y toman los pedidos de turno con nombre y teléfono, para que después ustedes los confirmen.

Tengo tres funcionando en mi web, de rubros distintos. Podés probarlos con las preguntas que se te ocurran: www.vexter.com.ar

Es un producto nuevo y estoy buscando los primeros casos para mostrar. Por eso a los primeros tres negocios les bonifico la instalación, a cambio de poder contar cómo funcionó.

Si te interesa, preparo uno con la información de tu negocio para que lo veas funcionando, sin costo. ¿Te parece?`

function leerCsv(texto) {
  const filas = []
  let campo = '', fila = [], comillas = false
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i]
    if (comillas) {
      if (c === '"' && texto[i + 1] === '"') { campo += '"'; i++ }
      else if (c === '"') comillas = false
      else campo += c
    } else if (c === '"') comillas = true
    else if (c === ',') { fila.push(campo); campo = '' }
    else if (c === '\n') { fila.push(campo); filas.push(fila); fila = []; campo = '' }
    else if (c !== '\r') campo += c
  }
  if (campo || fila.length) { fila.push(campo); filas.push(fila) }
  const [cab, ...resto] = filas
  return resto.filter((f) => f.length === cab.length)
    .map((f) => Object.fromEntries(cab.map((k, i) => [k.replace(/^﻿/, ''), f[i]])))
}

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

const archivo = join(AQUI, arg('csv', 'salida/tanda-2.csv'))
const filas = leerCsv(readFileSync(archivo, 'utf8')).filter((f) => f.whatsapp)
const texto = encodeURIComponent(MENSAJE)

const tarjetas = filas.map((f, i) => {
  const num = f.whatsapp.replace('wa.me/', '')
  return `<li>
    <label><input type="checkbox" data-n="${i}"><span></span></label>
    <div class="d">
      <b>${esc(f.nombre)}</b>
      <small>${esc(f.rubro)}${f.zona ? ' · ' + esc(f.zona) : ''}</small>
    </div>
    <a class="b" href="https://wa.me/${num}?text=${texto}" target="_blank" rel="noopener">Abrir chat</a>
  </li>`
}).join('\n')

const html = `<!doctype html>
<meta charset="utf-8"><title>Envíos · ${filas.length} contactos</title>
<style>
  :root { color-scheme: dark }
  * { box-sizing: border-box; margin: 0; padding: 0 }
  body { font: 15px/1.5 "Inter Tight", system-ui, sans-serif; background: #0f1115; color: #e9e9ee;
         max-width: 760px; margin: 0 auto; padding: 40px 20px 80px }
  h1 { font-size: 26px; margin-bottom: 6px }
  .sub { color: #8b90a0; margin-bottom: 28px }
  .aviso { background: #1a1d26; border-left: 3px solid #4f46e5; padding: 14px 18px;
           border-radius: 8px; margin-bottom: 26px; color: #b9bdcc; font-size: 14px }
  ol { list-style: none; display: flex; flex-direction: column; gap: 10px }
  li { display: flex; align-items: center; gap: 14px; background: #171a22; border: 1px solid #252936;
       border-radius: 12px; padding: 14px 16px }
  li.ok { opacity: .45 }
  li.ok b { text-decoration: line-through }
  label { cursor: pointer; display: flex; align-items: center }
  input { width: 20px; height: 20px; accent-color: #22c55e; cursor: pointer }
  .d { flex: 1; min-width: 0 }
  b { display: block; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis }
  small { color: #8b90a0; font-size: 13px }
  .b { background: #22c55e; color: #06210f; text-decoration: none; font-weight: 600;
       padding: 9px 16px; border-radius: 999px; white-space: nowrap; font-size: 14px }
  .b:hover { background: #16a34a }
  .prog { position: fixed; left: 0; right: 0; bottom: 0; background: #171a22; border-top: 1px solid #252936;
          padding: 14px 20px; text-align: center; font-size: 14px; color: #8b90a0 }
  .prog b { display: inline; color: #e9e9ee }
</style>
<h1>Tanda de ${filas.length} mensajes</h1>
<p class="sub">Tocá "Abrir chat": WhatsApp se abre con el mensaje ya escrito. Vos solo apretás enviar.</p>
<div class="aviso">
  <strong>No los mandes todos seguidos.</strong> Espaciá cada uno unos minutos.
  ${filas.length} mensajes idénticos en cinco minutos a gente que no te tiene agendado
  es el patrón que WhatsApp lee como spam, y lo que dispara el bloqueo es que
  te reporten. Tildá cada uno a medida que lo mandás.
</div>
<ol>
${tarjetas}
</ol>
<div class="prog"><b id="n">0</b> de ${filas.length} enviados</div>
<script>
  const CLAVE = 'vexter-envios-${new Date().toISOString().slice(0, 10)}'
  const hechos = new Set(JSON.parse(localStorage.getItem(CLAVE) || '[]'))
  const pintar = () => {
    document.querySelectorAll('input').forEach((i) => {
      const marcado = hechos.has(i.dataset.n)
      i.checked = marcado
      i.closest('li').classList.toggle('ok', marcado)
    })
    document.getElementById('n').textContent = hechos.size
  }
  document.addEventListener('change', (e) => {
    if (e.target.tagName !== 'INPUT') return
    const n = e.target.dataset.n
    e.target.checked ? hechos.add(n) : hechos.delete(n)
    localStorage.setItem(CLAVE, JSON.stringify([...hechos]))
    pintar()
  })
  pintar()
</script>`

const destino = join(AQUI, 'salida', 'envios.html')
writeFileSync(destino, html, 'utf8')
console.log(`\n  ${filas.length} contactos listos\n  ${destino}\n`)
