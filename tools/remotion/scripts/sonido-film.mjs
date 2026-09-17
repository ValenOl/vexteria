/* Sintetiza el sonido del film con el mismo motor de la fabrica
   (tools/video-factory/sonido.mjs): sin archivos bajados, determinista.
   Uso: node scripts/sonido-film.mjs */
import { mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { sintetizar } from '../../video-factory/sonido.mjs'

const AQUI = dirname(fileURLToPath(import.meta.url))
const destino = join(AQUI, '..', 'public', 'film-sonido.wav')
mkdirSync(dirname(destino), { recursive: true })

const cues = [
  { t: 0, tipo: 'tension', dur: 3.4, bpm: 70, nivel: [.15, .35] },
  { t: 3.3, tipo: 'riser', dur: 1.2 },
  { t: 5.0, tipo: 'pop' },
  { t: 7.4, tipo: 'ding' },
  { t: 12.4, tipo: 'whoosh', dur: 1.4 },
  { t: 13.3, tipo: 'bips', dur: .9 },
  { t: 15.8, tipo: 'acorde', dur: 5.2 },
  { t: 17.0, tipo: 'bips', dur: 1.1 },
]
sintetizar(cues, 21, destino)
console.log('Listo:', destino)
