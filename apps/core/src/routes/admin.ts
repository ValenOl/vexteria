import {
  conversations,
  desc,
  eq,
  getDb,
  gte,
  inArray,
  leads,
  messages,
  sql,
  tenants,
  usageDaily,
} from '@vexteria/db'
import { createHash, timingSafeEqual } from 'node:crypto'
import { Hono } from 'hono'
import { getCookie, setCookie } from 'hono/cookie'
import { env } from '../env.js'

/**
 * El panel privado (§"Panel de leads").
 *
 * Muestra nombres, teléfonos y mails de personas reales, así que la puerta va
 * en serio: token en env, comparación en tiempo constante, cookie httpOnly y
 * `noindex`. Nada de "una URL que nadie va a adivinar" — eso no es seguridad,
 * es esperanza, y las URLs se filtran por el Referer, por los logs y por el
 * historial del navegador.
 *
 * Sin `ADMIN_TOKEN` seteada la ruta responde 404 y el panel no existe: es
 * preferible que Valentín tenga que configurarlo a que quede abierto por
 * omisión en cualquier entorno donde alguien despliegue esto.
 */
export const adminRoute = new Hono()

const COOKIE = 'vexter_admin'
const UNA_SEMANA = 60 * 60 * 24 * 7

/**
 * Comparación en tiempo constante. Se hashea primero porque `timingSafeEqual`
 * TIRA si los buffers miden distinto, y esa excepción por sí sola ya filtraría
 * el largo del token. Con SHA-256 los dos lados miden 32 bytes siempre.
 */
function tokenValido(recibido: string | undefined, esperado: string): boolean {
  if (!recibido) return false
  const a = createHash('sha256').update(recibido).digest()
  const b = createHash('sha256').update(esperado).digest()
  return timingSafeEqual(a, b)
}

/** Todo lo que se imprime viene de internet: escapar SIEMPRE. */
function esc(v: unknown): string {
  return String(v ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

/** Hora de Argentina (UTC-3). El servidor corre en UTC y él vive acá. */
function fecha(d: Date | string | null): string {
  if (!d) return ''
  return new Date(d).toLocaleString('es-AR', {
    timeZone: 'America/Argentina/Cordoba',
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

adminRoute.use('*', async (c, next) => {
  const esperado = env.ADMIN_TOKEN
  if (!esperado) return c.notFound()

  // `?token=` es solo para entrar la primera vez. Se canjea por la cookie y se
  // saca de la URL con un redirect, para que no quede en el historial ni se
  // filtre por Referer a ningún lado.
  const enQuery = c.req.query('token')
  if (enQuery && tokenValido(enQuery, esperado)) {
    setCookie(c, COOKIE, createHash('sha256').update(esperado).digest('hex'), {
      httpOnly: true,
      secure: true,
      sameSite: 'Lax',
      path: '/admin',
      maxAge: UNA_SEMANA,
    })
    return c.redirect(c.req.path)
  }

  const enCookie = getCookie(c, COOKIE)
  const esperadoHex = createHash('sha256').update(esperado).digest('hex')
  if (enCookie && tokenValido(enCookie, esperadoHex)) {
    c.header('X-Robots-Tag', 'noindex, nofollow')
    c.header('Cache-Control', 'no-store, private')
    return next()
  }

  // 404 y no 401: a quien no tiene la llave no se le confirma que acá hay algo.
  return c.notFound()
})

/** Costo por conversación medido en AGENTS.md, para traducirlo a margen. */
const PRECIO_MENSUAL = 39
/** La parte fija de infraestructura que le toca a cada cliente (Vercel ÷ 3). */
const FIJO_POR_CLIENTE = 20 / 3

function diaISO(desplazamiento = 0): string {
  const d = new Date()
  d.setUTCDate(d.getUTCDate() + desplazamiento)
  return d.toISOString().slice(0, 10)
}

const num = (v: unknown) => Number(v ?? 0)
/** Dos decimales alcanzan para totales, pero el costo por charla vive en el
 *  cuarto decimal (≈0,0013): con dos se muestra "USD 0.00" y la cuenta que
 *  sigue deja de cerrar a la vista. Se ajusta la precisión al monto. */
const money = (v: number) => `USD ${v.toFixed(v !== 0 && Math.abs(v) < 0.01 ? 4 : 2)}`
const pct = (parte: number, total: number) =>
  total > 0 ? `${((parte / total) * 100).toFixed(1)}%` : '—'

adminRoute.get('/', async (c) => {
  const db = getDb()
  const desde = diaISO(-29)

  const [filasLeads, filasConv] = await Promise.all([
    db
      .select({
        id: leads.id,
        sessionId: leads.sessionId,
        tenantId: leads.tenantId,
        nombre: leads.nombre,
        contacto: leads.contacto,
        rubro: leads.rubro,
        volumen: leads.volumenConsultas,
        tieneWeb: leads.tieneWeb,
        notas: leads.notas,
        scoring: leads.scoring,
        createdAt: leads.createdAt,
        tenant: tenants.slug,
      })
      .from(leads)
      .innerJoin(tenants, eq(tenants.id, leads.tenantId))
      .orderBy(desc(leads.createdAt))
      .limit(200),
    db
      .select({
        id: conversations.id,
        sessionId: conversations.sessionId,
        tenantId: conversations.tenantId,
        startedAt: conversations.startedAt,
        lastMessageAt: conversations.lastMessageAt,
        tenant: tenants.slug,
      })
      .from(conversations)
      .innerJoin(tenants, eq(tenants.id, conversations.tenantId))
      .orderBy(desc(conversations.lastMessageAt))
      .limit(200),
  ])

  /* Los números salen de usage_daily, que ya se escribe en cada mensaje: es la
     misma tabla del circuit breaker (§3). `conversations` sube solo cuando
     arranca una charla nueva; `messages`, en cada mensaje. */
  const [filasUso, leadsPorTenant] = await Promise.all([
    db
      .select({
        day: usageDaily.day,
        tenant: tenants.slug,
        conversaciones: usageDaily.conversations,
        mensajes: usageDaily.messages,
        costo: usageDaily.costUsd,
      })
      .from(usageDaily)
      .innerJoin(tenants, eq(tenants.id, usageDaily.tenantId))
      .where(gte(usageDaily.day, desde))
      .orderBy(usageDaily.day),
    db
      .select({
        tenant: tenants.slug,
        scoring: leads.scoring,
        cuantos: sql<number>`count(*)::int`,
      })
      .from(leads)
      .innerJoin(tenants, eq(tenants.id, leads.tenantId))
      .where(gte(leads.createdAt, sql`now() - interval '30 days'`))
      .groupBy(tenants.slug, leads.scoring),
  ])

  /* Por dónde llegaron. Es la única forma de saber si la publicidad paga sirve:
     sin esto, una charla que llegó de Instagram y una que llegó sola son la
     misma fila. `leads.session_id` es text y el de conversations es uuid, de
     ahí el cast del JOIN. Las charlas anteriores a la columna caen en
     "sin dato" y está bien: no se puede inventar de dónde vinieron. */
  const porOrigen = await db.execute<{ origen: string; charlas: number; leads: number }>(sql`
    SELECT
      coalesce(c.origen, 'sin dato') AS origen,
      count(*)::int                  AS charlas,
      count(l.id)::int               AS leads
    FROM ${conversations} c
    LEFT JOIN ${leads} l
      ON l.session_id = c.session_id::text
     AND l.tenant_id  = c.tenant_id
    WHERE c.started_at >= now() - interval '30 days'
    GROUP BY 1
    ORDER BY charlas DESC
  `)

  const filasMsg = filasConv.length
    ? await db
        .select({
          conversationId: messages.conversationId,
          role: messages.role,
          content: messages.content,
          createdAt: messages.createdAt,
        })
        .from(messages)
        .where(
          inArray(
            messages.conversationId,
            filasConv.map((x) => x.id),
          ),
        )
        .orderBy(messages.createdAt)
    : []

  const porConversacion = new Map<string, typeof filasMsg>()
  for (const m of filasMsg) {
    const lista = porConversacion.get(m.conversationId) ?? []
    lista.push(m)
    porConversacion.set(m.conversationId, lista)
  }

  // El cruce lead ↔ conversación es por tenant + sessionId, igual que lo guarda
  // la tool. En `leads` el sessionId es text y en `conversations` es uuid, así
  // que se normaliza a string de los dos lados antes de comparar.
  const clave = (tenantId: string, sessionId: string) => `${tenantId}::${String(sessionId)}`
  const convPorClave = new Map(filasConv.map((x) => [clave(x.tenantId, x.sessionId), x]))
  const clavesConLead = new Set(filasLeads.map((l) => clave(l.tenantId, l.sessionId)))

  const abandonadas = filasConv.filter(
    (x) => !clavesConLead.has(clave(x.tenantId, x.sessionId)) && porConversacion.get(x.id)?.length,
  )

  const charla = (convId: string | undefined) => {
    const msgs = convId ? porConversacion.get(convId) : undefined
    if (!msgs?.length) return '<p class="vacio">No quedó registro de la charla.</p>'
    return msgs
      .map(
        (m) =>
          `<div class="msg ${m.role === 'user' ? 'user' : 'bot'}">` +
          `<span class="quien">${m.role === 'user' ? '👤' : '🤖'}</span>` +
          `<span class="txt">${esc(m.content)}</span></div>`,
      )
      .join('')
  }

  const tarjetaLead = (l: (typeof filasLeads)[number]) => {
    const conv = convPorClave.get(clave(l.tenantId, l.sessionId))
    return `
    <details class="tarjeta ${esc(l.scoring)}">
      <summary>
        <div class="linea1">
          <strong>${esc(l.nombre)}</strong>
          <span class="rubro">${esc(l.rubro)}</span>
          <span class="pill ${esc(l.scoring)}">${esc(l.scoring)}</span>
        </div>
        <div class="linea2">
          <a href="${esc(contactoHref(l.contacto))}">${esc(l.contacto)}</a>
          <span class="sep">·</span>${esc(l.volumen)}
          <span class="sep">·</span>${l.tieneWeb ? 'tiene web' : 'sin web'}
          <span class="fecha">${esc(fecha(l.createdAt))}</span>
        </div>
        ${l.notas ? `<div class="notas">${esc(l.notas)}</div>` : ''}
      </summary>
      <div class="charla">${charla(conv?.id)}</div>
    </details>`
  }

  const tarjetaAbandonada = (x: (typeof filasConv)[number]) => `
    <details class="tarjeta abandonada">
      <summary>
        <div class="linea1"><strong>Sin datos</strong>
          <span class="rubro">${esc(x.tenant)}</span></div>
        <div class="linea2">
          ${porConversacion.get(x.id)?.length ?? 0} mensajes
          <span class="fecha">${esc(fecha(x.lastMessageAt))}</span>
        </div>
      </summary>
      <div class="charla">${charla(x.id)}</div>
    </details>`

  /* ── Los números ──────────────────────────────────────────────────────
     La conversión (charlas → leads) es LA métrica: dice si el bot cierra o
     solo conversa. Se calcula por tenant porque no significan lo mismo: en
     `vexteria` son prospectos de verdad, en las demos es gente evaluándote. */
  const porTenant = new Map<
    string,
    { conversaciones: number; mensajes: number; costo: number; leads: number }
  >()
  const fila = (t: string) => {
    let f = porTenant.get(t)
    if (!f) {
      f = { conversaciones: 0, mensajes: 0, costo: 0, leads: 0 }
      porTenant.set(t, f)
    }
    return f
  }
  for (const u of filasUso) {
    const f = fila(u.tenant)
    f.conversaciones += num(u.conversaciones)
    f.mensajes += num(u.mensajes)
    f.costo += num(u.costo)
  }
  const scoring = { caliente: 0, tibio: 0, frio: 0 }
  const esScoring = (v: string): v is keyof typeof scoring => v in scoring
  for (const l of leadsPorTenant) {
    fila(l.tenant).leads += num(l.cuantos)
    if (esScoring(l.scoring)) scoring[l.scoring] += num(l.cuantos)
  }

  const tot = [...porTenant.values()].reduce(
    (a, f) => ({
      conversaciones: a.conversaciones + f.conversaciones,
      mensajes: a.mensajes + f.mensajes,
      costo: a.costo + f.costo,
      leads: a.leads + f.leads,
    }),
    { conversaciones: 0, mensajes: 0, costo: 0, leads: 0 },
  )

  const porConv = tot.conversaciones ? tot.costo / tot.conversaciones : 0
  // Lo que costaría atender a UN cliente del plan de 500 conv/mes, contra los
  // USD 39 que paga. Es el número que dice si el precio sigue teniendo sentido.
  const costoCliente = porConv * 500 + FIJO_POR_CLIENTE
  const margen = PRECIO_MENSUAL > 0 ? (PRECIO_MENSUAL - costoCliente) / PRECIO_MENSUAL : 0

  // Barras de los últimos 14 días: se ve la tendencia sin leer una tabla.
  const dias: string[] = []
  for (let i = 13; i >= 0; i--) dias.push(diaISO(-i))
  const porDia = new Map<string, number>(dias.map((d) => [d, 0]))
  for (const u of filasUso) {
    const d = String(u.day).slice(0, 10)
    if (porDia.has(d)) porDia.set(d, (porDia.get(d) ?? 0) + num(u.conversaciones))
  }
  const techo = Math.max(1, ...porDia.values())

  const barras = dias
    .map((d) => {
      const v = porDia.get(d) ?? 0
      const alto = Math.round((v / techo) * 100)
      return `<div class="barra" title="${esc(d)}: ${v}">
        <div class="relleno" style="height:${Math.max(v ? 6 : 2, alto)}%"></div>
        <span class="dianum">${d.slice(8)}</span>
      </div>`
    })
    .join('')

  const filasTenant = [...porTenant.entries()]
    .sort((a, b) => b[1].conversaciones - a[1].conversaciones)
    .map(
      ([t, f]) => `<tr${t === 'vexteria' ? ' class="propio"' : ''}>
        <td>${esc(t)}</td>
        <td class="n">${f.conversaciones}</td>
        <td class="n">${f.leads}</td>
        <td class="n destacado">${pct(f.leads, f.conversaciones)}</td>
        <td class="n tenue">${money(f.costo)}</td>
      </tr>`,
    )
    .join('')

  const filasOrigen = porOrigen.rows
    .map((o) => {
      const conv = o.charlas > 0 ? (o.leads / o.charlas) * 100 : 0
      return `<tr><td>${esc(o.origen)}</td><td class="n">${o.charlas}</td>
        <td class="n">${o.leads}</td><td class="n">${conv.toFixed(0)}%</td></tr>`
    })
    .join('')

  const estadisticas = `
  <section class="stats">
    <div class="grandes">
      <div class="dato"><b>${tot.conversaciones}</b><span>charlas</span></div>
      <div class="dato"><b>${tot.leads}</b><span>dejaron datos</span></div>
      <div class="dato acento"><b>${pct(tot.leads, tot.conversaciones)}</b><span>conversión</span></div>
    </div>
    <p class="pie">
      ${money(tot.costo)} gastados en 30 días · ${money(porConv)} por charla ·
      ${tot.mensajes} mensajes
    </p>
  </section>

  <h2>Charlas por día · últimas 2 semanas</h2>
  <div class="grafico">${barras}</div>

  <h2>De dónde vienen</h2>
  <table class="tabla">
    <thead><tr><th>tenant</th><th class="n">charlas</th><th class="n">leads</th><th class="n">conv.</th><th class="n">costo</th></tr></thead>
    <tbody>${filasTenant || '<tr><td colspan="5" class="tenue">Sin movimiento en 30 días.</td></tr>'}</tbody>
  </table>
  <p class="pie">
    <strong>vexteria</strong> son prospectos de verdad. Las <strong>demo-*</strong> son
    personas mirando tu producto: ahí la conversión baja siempre y está bien que baje.
  </p>

  <h2>Por dónde llegaron · últimos 30 días</h2>
  <table class="tabla">
    <thead><tr><th>origen</th><th class="n">charlas</th><th class="n">leads</th><th class="n">conv.</th></tr></thead>
    <tbody>${filasOrigen || '<tr><td colspan="4" class="tenue">Sin movimiento en 30 días.</td></tr>'}</tbody>
  </table>
  <p class="pie">
    <strong>directo</strong> es quien entró sin que nadie lo mandara. Lo que llega de
    la publicidad aparece con el <strong>utm_source</strong> del link
    (<span class="tenue">vexter.com.ar/?utm_source=instagram</span>).
    <strong>sin dato</strong> son las charlas anteriores a esta medición.
  </p>

  <h2>Temperatura de los leads</h2>
  <div class="temp">
    <span class="pill caliente">caliente ${scoring.caliente}</span>
    <span class="pill tibio">tibio ${scoring.tibio}</span>
    <span class="pill frio">frío ${scoring.frio}</span>
  </div>

  <h2>Si eso fuera un cliente</h2>
  <p class="pie">
    Un cliente con 500 charlas por mes te costaría <strong>${money(costoCliente)}</strong>
    (${money(porConv)} × 500, más ${money(FIJO_POR_CLIENTE)} de infraestructura).
    Contra los <strong>USD ${PRECIO_MENSUAL}</strong> que paga, el margen es
    <strong class="${margen > 0.5 ? 'ok' : 'mal'}">${(margen * 100).toFixed(0)}%</strong>.
  </p>
  <p class="pie tenue">
    Ojo con esta proyección: sale del promedio de hoy, que son
    <strong>${tot.conversaciones ? (tot.mensajes / tot.conversaciones).toFixed(1) : '0'} mensajes
    por charla</strong>. Cuanto más larga la conversación, más cuesta. Una charla de venta
    completa ronda los USD 0,013, diez veces esto.
  </p>`

  const html = `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Vexter · panel</title>
<style>
  :root { color-scheme: dark; --bg:#0d0f14; --card:#161a22; --bor:#242a36;
          --tx:#e6e9ef; --tx2:#98a1b3; --ac:#7c8cff;
          --caliente:#ff6b6b; --tibio:#ffc46b; --frio:#6bb5ff; }
  * { box-sizing:border-box }
  body { margin:0; background:var(--bg); color:var(--tx); font:15px/1.5 system-ui,-apple-system,sans-serif; padding:16px }
  header { display:flex; align-items:baseline; gap:12px; margin-bottom:18px; flex-wrap:wrap }
  h1 { font-size:19px; margin:0; letter-spacing:-.01em }
  .cuenta { color:var(--tx2); font-size:13px }
  h2 { font-size:13px; text-transform:uppercase; letter-spacing:.08em;
       color:var(--tx2); margin:26px 0 10px; font-weight:600 }
  .tarjeta { background:var(--card); border:1px solid var(--bor); border-radius:10px;
             margin-bottom:8px; overflow:hidden }
  .tarjeta[open] { border-color:var(--ac) }
  summary { cursor:pointer; padding:11px 13px; list-style:none }
  summary::-webkit-details-marker { display:none }
  .linea1 { display:flex; align-items:center; gap:8px; flex-wrap:wrap }
  .linea2 { color:var(--tx2); font-size:13px; margin-top:3px;
            display:flex; align-items:center; gap:6px; flex-wrap:wrap }
  .linea2 a { color:var(--ac); text-decoration:none }
  .linea2 a:hover { text-decoration:underline }
  .rubro { color:var(--tx2); font-size:13px }
  .sep { color:var(--bor) }
  .fecha { margin-left:auto; font-variant-numeric:tabular-nums; font-size:12px }
  .notas { color:var(--tx2); font-size:13px; margin-top:5px; font-style:italic }
  .pill { font-size:11px; padding:1px 7px; border-radius:99px; border:1px solid currentColor }
  .pill.caliente,.tarjeta.caliente strong { color:var(--caliente) }
  .pill.tibio,.tarjeta.tibio strong { color:var(--tibio) }
  .pill.frio,.tarjeta.frio strong { color:var(--frio) }
  .abandonada { opacity:.72 }
  .charla { padding:4px 13px 13px; border-top:1px solid var(--bor); margin-top:8px }
  .msg { display:flex; gap:8px; padding:6px 0; align-items:flex-start }
  .msg + .msg { border-top:1px solid rgba(255,255,255,.04) }
  .msg .txt { white-space:pre-wrap; word-break:break-word; min-width:0 }
  .msg.user .txt { color:var(--tx) }
  .msg.bot .txt { color:var(--tx2) }
  .vacio { color:var(--tx2); font-size:13px }
  .nada { color:var(--tx2); padding:14px 0 }

  /* números */
  .stats { background:var(--card); border:1px solid var(--bor); border-radius:10px; padding:15px }
  .grandes { display:flex; gap:10px; flex-wrap:wrap }
  .dato { flex:1 1 90px }
  .dato b { display:block; font-size:27px; line-height:1.1; letter-spacing:-.02em;
            font-variant-numeric:tabular-nums }
  .dato span { color:var(--tx2); font-size:12px }
  .dato.acento b { color:var(--ac) }
  .pie { color:var(--tx2); font-size:12.5px; margin:9px 0 0; line-height:1.6 }
  .pie strong { color:var(--tx) }
  .ok { color:#5ddc9a } .mal { color:var(--caliente) }

  .grafico { display:flex; align-items:flex-end; gap:3px; height:96px;
             background:var(--card); border:1px solid var(--bor);
             border-radius:10px; padding:10px 8px 4px }
  .barra { flex:1; display:flex; flex-direction:column; justify-content:flex-end;
           align-items:center; height:100%; gap:4px }
  .relleno { width:100%; background:var(--ac); border-radius:3px 3px 0 0; min-height:2px }
  .dianum { color:var(--tx2); font-size:9.5px; font-variant-numeric:tabular-nums }

  .tabla { width:100%; border-collapse:collapse; background:var(--card);
           border:1px solid var(--bor); border-radius:10px; overflow:hidden; font-size:13.5px }
  .tabla th { text-align:left; color:var(--tx2); font-weight:500; font-size:11.5px;
              text-transform:uppercase; letter-spacing:.05em; padding:9px 11px;
              border-bottom:1px solid var(--bor) }
  .tabla td { padding:9px 11px; border-bottom:1px solid rgba(255,255,255,.045) }
  .tabla tr:last-child td { border-bottom:none }
  .tabla .n { text-align:right; font-variant-numeric:tabular-nums }
  .tabla .destacado { color:var(--ac); font-weight:600 }
  .tabla .tenue { color:var(--tx2) }
  .tabla tr.propio td:first-child { color:var(--ac); font-weight:600 }

  .temp { display:flex; gap:7px; flex-wrap:wrap }
  .temp .pill { padding:4px 11px; font-size:12.5px }
</style>
</head>
<body>
  <header>
    <h1>Vexter · panel</h1>
    <span class="cuenta">${filasLeads.length} leads · ${abandonadas.length} sin datos</span>
  </header>

  ${estadisticas}

  <h2>Dejaron sus datos</h2>
  ${filasLeads.length ? filasLeads.map(tarjetaLead).join('') : '<p class="nada">Todavía no hay leads.</p>'}

  <h2>Preguntaron y se fueron</h2>
  ${
    abandonadas.length
      ? abandonadas.map(tarjetaAbandonada).join('')
      : '<p class="nada">Ninguna conversación quedó sin datos.</p>'
  }
</body>
</html>`

  return c.html(html)
})

/** Un contacto se toca desde el celular: mail abre el cliente, teléfono llama. */
function contactoHref(contacto: string): string {
  if (contacto.includes('@')) return `mailto:${contacto}`
  const soloNumeros = contacto.replace(/[^\d+]/g, '')
  return soloNumeros.length >= 6 ? `tel:${soloNumeros}` : '#'
}
