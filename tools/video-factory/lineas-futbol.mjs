#!/usr/bin/env node
/**
 * Convierte un partido (el que devuelve datos-futbol.mjs) en las tres frases
 * que usa la placa:
 *
 *   stat   el dato duro, arriba: un hecho, sin adjetivos
 *   dato   la línea del robot, con ironía, y `<span>` en lo que se resalta
 *   globo  lo que dice el robot en el globo de texto, bien corto
 *
 * REGLA: todo sale de los datos. Si no hay patrón, sale la línea neutra. El
 * robot nunca inventa un dato de color ("es el goleador histórico", "hacía 20
 * años que no ganaba"): eso no está en la información y rompería la serie.
 *
 *   node lineas-futbol.mjs datos.json     # prueba: imprime las líneas
 */
const min = (m) => Number(String(m).replace(/\D.*$/, '')) || 0
const golesDe = (p, lado) => p.goles.filter((g) => g.equipo === lado)
const nombre = (p, lado) => (lado === 'local' ? p.local : p.visita)

/* quién ganó, y si hubo remontada */
function historia(p) {
  const [gl, gv] = p.marcador
  const ganador = gl > gv ? 'local' : gv > gl ? 'visita' : null
  const orden = [...p.goles].sort((a, b) => min(a.minuto) - min(b.minuto))
  let l = 0, v = 0, iba = null
  for (const g of orden) {
    g.equipo === 'local' ? l++ : v++
    if (l !== v) iba = l > v ? 'local' : 'visita'
  }
  const primero = orden[0]?.equipo || null
  const remontada = ganador && primero && primero !== ganador
  return { ganador, perdedor: ganador === 'local' ? 'visita' : ganador === 'visita' ? 'local' : null, orden, primero, remontada }
}

/* el que hizo más de un gol */
function figura(p) {
  const cuenta = {}
  for (const g of p.goles) if (!g.enContra) cuenta[`${g.equipo}|${g.quien}`] = (cuenta[`${g.equipo}|${g.quien}`] || 0) + 1
  const top = Object.entries(cuenta).sort((a, b) => b[1] - a[1])[0]
  if (!top || top[1] < 2) return null
  const [clave, cantidad] = top
  const [lado, quien] = clave.split('|')
  return { lado, quien, cantidad }
}

const pct = (x) => (x ? Number(String(x).replace('%', '')) : null)

/* Los patrones, en orden: gana el primero que aplica. */
const PATRONES = [
  /* goleada */
  (p, h) => {
    const dif = Math.abs(p.marcador[0] - p.marcador[1])
    if (dif < 3) return null
    const f = figura(p)
    return {
      stat: `${nombre(p, h.ganador)} lo ganó por ${dif}.`,
      dato: f ? `${f.quien} metió <span>${f.cantidad}</span> y no le alcanzó la noche.`
             : `Le puso <span>${Math.max(...p.marcador)}</span> y se fue a comer.`,
      globo: f ? `${f.cantidad} goles de ${f.quien}` : `${Math.max(...p.marcador)} goles`,
    }
  },
  /* remontada */
  (p, h) => {
    if (!h.remontada) return null
    /* el peor momento: cuántos goles abajo estuvo el que después ganó */
    let a = 0, b = 0, peor = 0, minutoPeor = ''
    for (const g of h.orden) {
      g.equipo === h.ganador ? a++ : b++
      if (b - a > peor) { peor = b - a; minutoPeor = g.minuto }
    }
    const vuelta = h.orden.filter((g) => g.equipo === h.ganador)
    const demoró = vuelta.length > 1 ? min(vuelta[vuelta.length - 1].minuto) - min(vuelta[0].minuto) : null
    return {
      stat: `${nombre(p, h.ganador)} perdía ${peor > 1 ? `por ${peor}` : `desde los ${minutoPeor}`} y lo dio vuelta.`,
      dato: demoró !== null && demoró <= 20
        ? `Lo dio vuelta en <span>${demoró} minutos</span>.`
        : `Perdía y se lo terminó <span>llevando</span>.`,
      globo: 'La dio vuelta',
    }
  },
  /* lo empataron o lo ganaron sobre la hora */
  (p, h) => {
    const ultimo = h.orden[h.orden.length - 1]
    if (!ultimo || min(ultimo.minuto) < 85) return null
    const fin = p.marcador[0] === p.marcador[1] ? 'empató' : 'ganó'
    return {
      stat: `${nombre(p, ultimo.equipo)} lo ${fin} a los ${ultimo.minuto}.`,
      dato: `${nombre(p, ultimo.equipo === 'local' ? 'visita' : 'local')} lo perdió en la <span>última pelota</span>.`,
      globo: `Gol a los ${ultimo.minuto}`,
    }
  },
  /* 0 a 0: define el partido más que cualquier otra cosa */
  (p) => {
    if (p.marcador[0] || p.marcador[1]) return null
    const remates = p.remates ? Number(p.remates[0]) + Number(p.remates[1]) : null
    const roja = p.rojas?.[0]
    return {
      stat: roja ? `${remates || 0} remates, una roja y ningún gol.` : remates ? `${remates} remates y ningún gol.` : 'Cero goles.',
      dato: `Un <span>0 a 0</span> para no contarle a nadie.`,
      globo: 'Cero goles',
    }
  },
  /* expulsión */
  (p, h) => {
    const r = p.rojas?.[0]
    if (!r) return null
    const suyo = nombre(p, r.equipo)
    const dato = !h.ganador
      ? `${suyo} terminó con <span>uno menos</span> y lo salvó.`
      : r.equipo === h.perdedor
        ? `${suyo} se quedó con <span>uno menos</span> y lo pagó.`
        : `${suyo} ganó con <span>uno menos</span>.`
    return {
      stat: `Roja a ${r.quien} (${suyo}) a los ${r.minuto}.`,
      dato,
      globo: `Roja a los ${r.minuto}`,
    }
  },
  /* tuvo la pelota y perdió */
  (p, h) => {
    if (!p.posesion || !h.ganador) return null
    const pl = pct(p.posesion[0]), pv = pct(p.posesion[1])
    const dueño = pl > pv ? 'local' : 'visita'
    if (dueño === h.ganador || Math.max(pl, pv) < 60) return null
    return {
      stat: `${nombre(p, dueño)} tuvo el ${Math.max(pl, pv)}% de la pelota.`,
      dato: `Toda la pelota y <span>cero puntos</span>.`,
      globo: `${Math.max(pl, pv)}% de posesión y perdió`,
    }
  },
  /* gol en contra */
  (p) => {
    const ec = p.goles.find((g) => g.enContra)
    if (!ec) return null
    return {
      stat: `El gol de ${ec.minuto} fue en contra de ${ec.quien}.`,
      dato: `Se lo hizo <span>solo</span>. Noche para olvidar.`,
      globo: `Gol en contra de ${ec.quien}`,
    }
  },
  /* gol anulado */
  (p, h) => {
    const a = p.anulados?.[0]
    if (!a) return null
    return {
      stat: `El VAR le anuló un gol a ${nombre(p, a.equipo)} a los ${a.minuto}.`,
      dato: `Lo gritó y después <span>lo borraron</span>.`,
      globo: 'Gol anulado por el VAR',
    }
  },
  /* doblete */
  (p, h) => {
    const f = figura(p)
    if (!f) return null
    const perdio = h.ganador && f.lado !== h.ganador
    return {
      stat: `${f.quien} hizo ${f.cantidad === 3 ? 'los tres' : 'los dos'} de ${nombre(p, f.lado)}.`,
      dato: perdio
        ? `Metió <span>${f.cantidad}</span> y se fue sin nada.`
        : `Se lo llevó <span>${f.quien}</span> de la mano.`,
      globo: `${f.cantidad} goles de ${f.quien}`,
    }
  },
]

/* la neutra: siempre hay algo que contar del marcador */
function neutra(p, h) {
  const decisivo = h.orden[h.orden.length - 1]
  if (!h.ganador) {
    return { stat: `Empataron ${p.marcador[0]} a ${p.marcador[1]}.`, dato: `Se repartieron <span>un punto</span> cada uno.`, globo: 'Reparto de puntos' }
  }
  return {
    stat: decisivo ? `Lo definió ${decisivo.quien} a los ${decisivo.minuto}.` : `Ganó ${nombre(p, h.ganador)}.`,
    dato: `${nombre(p, h.ganador)} se lleva los <span>tres puntos</span>.`,
    globo: decisivo ? `Lo definió ${decisivo.quien}` : 'Se lo llevó el que quiso',
  }
}

export function lineas(p) {
  const h = historia(p)
  for (const patron of PATRONES) {
    const r = patron(p, h)
    if (r) return r
  }
  return neutra(p, h)
}

if ((process.argv[1] || '').endsWith('lineas-futbol.mjs')) {
  const { readFileSync } = await import('node:fs')
  const datos = JSON.parse(readFileSync(process.argv[2], 'utf8'))
  for (const p of datos.partidos) {
    const l = lineas(p)
    console.log(`${p.local} ${p.marcador[0]}-${p.marcador[1]} ${p.visita}`)
    console.log(`   stat : ${l.stat}`)
    console.log(`   dato : ${l.dato.replace(/<\/?span>/g, '*')}`)
    console.log(`   globo: ${l.globo}`)
  }
}
