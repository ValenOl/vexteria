#!/usr/bin/env node
/**
 * Cómo se ve cada equipo en la placa: el archivo de escudo (`id`), el color
 * de fondo y las iniciales que salen cuando no hay escudo.
 *
 * DE DÓNDE SALE EL ESCUDO
 *
 * De `escudos.json`, el catálogo que arma `catalogo-escudos.mjs` leyendo las
 * ligas de Promiedos. Ahí la asociación nombre → escudo viene del mismo
 * `<img>` de la página, así que no se adivina.
 *
 * Antes se resolvía por `idDe(nombre)` y, si el archivo no estaba,
 * `hacer-fecha.mjs` lo bajaba en caliente buscando el nombre corto en
 * TheSportsDB. Esa vía trajo el escudo de FC Puimur para "Man Utd" y el de
 * Deportivo Cali para "Deportivo" (2026-09-20), y como el archivo quedaba
 * cacheado el error se repetía en todos los videos siguientes. Ya no existe:
 * si un equipo no está en el catálogo, la placa sale con su color y sus
 * iniciales, y la guarda lo avisa.
 *
 * COLOR E INICIALES
 *
 * Siguen viniendo de la tabla de abajo, escrita a mano. Los equipos que no
 * están usan color neutro e iniciales derivadas del nombre.
 */
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const AQUI = dirname(fileURLToPath(import.meta.url))
const CATALOGO = join(AQUI, 'escudos.json')

const EQUIPOS = {
  'Alavés': { id: 'alaves', color: '#0761AF', ini: 'ALA' },
  'Arsenal': { id: 'arsenal', color: '#EF0107', ini: 'ARS' },
  'Aston Villa': { id: 'aston-villa', color: '#95BFE5', ini: 'AVL' },
  'Athletic': { id: 'athletic', color: '#EE2523', ini: 'ATH' },
  'Augsburgo': { id: 'augsburgo', color: '#BA3733', ini: 'FCA' },
  'Banfield': { id: 'banfield', color: '#0E7A3C', ini: 'BAN' },
  'Barcelona': { id: 'barcelona', color: '#A50044', ini: 'BAR' },
  'Bologna': { id: 'bologna', color: '#9F1B32', ini: 'BOL' },
  'Brighton': { id: 'brighton', color: '#0057B8', ini: 'BHA' },
  'Cagliari': { id: 'cagliari', color: '#B01E3C', ini: 'CAG' },
  'Celta': { id: 'celta', color: '#8AC3EE', ini: 'CEL' },
  'Colonia': { id: 'colonia', color: '#E4000F', ini: 'KOE' },
  'Coventry': { id: 'coventry', color: '#7ED0E8', ini: 'COV' },
  'Dortmund': { id: 'dortmund', color: '#FDE100', ini: 'BVB' },
  'Everton': { id: 'everton', color: '#003399', ini: 'EVE' },
  'Frankfurt': { id: 'frankfurt', color: '#E1000F', ini: 'SGE' },
  'Friburgo': { id: 'friburgo', color: '#000000', ini: 'SCF' },
  'Gimnasia': { id: 'gimnasia', color: '#0A3D91', ini: 'GIM' },
  'Gimnasia (M)': { id: 'gimnasia-m', color: '#123C7A', ini: 'GIM' },
  'Gladbach': { id: 'gladbach', color: '#1D7A4C', ini: 'BMG' },
  'Hamburgo': { id: 'hamburgo', color: '#0F3E8C', ini: 'HSV' },
  'Hull City': { id: 'hull', color: '#F5A12D', ini: 'HUL' },
  'Huracán': { id: 'huracan', color: '#E4002B', ini: 'HUR' },
  'Independiente': { id: 'independiente', color: '#D2232A', ini: 'IND' },
  'Inter': { id: 'inter', color: '#0068A8', ini: 'INT' },
  'Ipswich': { id: 'ipswich', color: '#3A64A3', ini: 'IPS' },
  'Lazio': { id: 'lazio', color: '#87D8F7', ini: 'LAZ' },
  'Mainz': { id: 'mainz', color: '#C3141E', ini: 'M05' },
  'Newcastle': { id: 'newcastle', color: '#241F20', ini: 'NEW' },
  'Osasuna': { id: 'osasuna', color: '#D91A21', ini: 'OSA' },
  'Racing': { id: 'racing', color: '#00A650', ini: 'RAC' },
  'Rayo': { id: 'rayo', color: '#E53027', ini: 'RAY' },
  'Riestra': { id: 'riestra', color: '#1A1A1A', ini: 'RIE' },
  'River': { id: 'river', color: '#D6002A', ini: 'RIV' },
  'Roma': { id: 'roma', color: '#8E1F2F', ini: 'ROM' },
  'Sevilla': { id: 'sevilla', color: '#D81920', ini: 'SEV' },
  'Stuttgart': { id: 'stuttgart', color: '#E32219', ini: 'VFB' },
  'Torino': { id: 'torino', color: '#881600', ini: 'TOR' },
  'Tottenham': { id: 'tottenham', color: '#132257', ini: 'TOT' },
  'Udinese': { id: 'udinese', color: '#1A1A1A', ini: 'UDI' },
  'Unión': { id: 'union', color: '#C8102E', ini: 'UNI' },
  'Venezia': { id: 'venezia', color: '#16171B', ini: 'VEN' },
  'Werder': { id: 'werder', color: '#1D9053', ini: 'SVW' },
}

/* alias: Promiedos no siempre usa el mismo nombre que teníamos cargado */
const ALIAS = {
  'Man City': 'Man City', 'Manchester City': 'Man City',
  'Nott\'m Forest': "Nott'm Forest", 'Nottingham Forest': "Nott'm Forest",
  'Gimnasia (M)': 'Gimnasia (M)', 'Boca Jrs.': 'Boca',
}

const NEUTRO = '#2A3340'

const sinAcentos = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '')
export const idDe = (nombre) => sinAcentos(nombre).toLowerCase()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

/* el catálogo se lee una vez. Si no está, no se rompe nada: cada equipo cae
   en su color e iniciales y la guarda avisa que falta correr
   `catalogo-escudos.mjs`. */
export const catalogo = existsSync(CATALOGO) ? JSON.parse(readFileSync(CATALOGO, 'utf8')) : {}

/* iniciales de un nombre: de varias palabras, la primera letra de cada una;
   de una sola palabra, sus tres primeras letras (si no, Sunderland quedaba
   en "S") */
function inicialesDe(nombre) {
  const palabras = sinAcentos(nombre).replace(/[^A-Za-z ]/g, '').split(/\s+/).filter(Boolean)
  return (palabras.length > 1
    ? palabras.map((x) => x[0]).join('')
    : (palabras[0] || 'EQ').slice(0, 3)).slice(0, 3).toUpperCase()
}

export function equipo(nombre) {
  const clave = ALIAS[nombre] || nombre
  const base = EQUIPOS[clave]
  /* el catálogo manda para el escudo: se busca por el nombre que llegó y, si
     no, por el nombre ya pasado por ALIAS */
  const enCatalogo = catalogo[nombre] || catalogo[clave] || null
  return {
    nombre: clave,
    id: enCatalogo?.id || base?.id || idDe(clave),
    color: base?.color || NEUTRO,
    ini: base?.ini || inicialesDe(clave),
    /* para la guarda de hacer-fecha.mjs: si es false, la placa va a salir sin
       escudo y con las iniciales */
    verificado: Boolean(enCatalogo),
  }
}

export default EQUIPOS
