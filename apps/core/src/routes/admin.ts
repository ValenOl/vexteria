import {
  conversations,
  desc,
  eq,
  getDb,
  inArray,
  leads,
  messages,
  tenants,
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

adminRoute.get('/', async (c) => {
  const db = getDb()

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
</style>
</head>
<body>
  <header>
    <h1>Vexter · panel</h1>
    <span class="cuenta">${filasLeads.length} leads · ${abandonadas.length} sin datos</span>
  </header>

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
