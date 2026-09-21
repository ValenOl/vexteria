import {
  conversations,
  desc,
  eq,
  getDb,
  gte,
  inArray,
  leads,
  messages,
  pedidos,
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

  const [filasLeads, filasPedidos, filasConv] = await Promise.all([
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
    /* Los pedidos de turno. Son la acción central del producto: el bot no
       califica prospectos de Vexter, le toma el turno al negocio. Por eso van
       en su propia tabla y en su propia pestaña, no mezclados con los leads. */
    db
      .select({
        id: pedidos.id,
        sessionId: pedidos.sessionId,
        tenantId: pedidos.tenantId,
        nombre: pedidos.nombre,
        contacto: pedidos.contacto,
        servicio: pedidos.servicio,
        preferencia: pedidos.preferencia,
        notas: pedidos.notas,
        createdAt: pedidos.createdAt,
        tenant: tenants.slug,
      })
      .from(pedidos)
      .innerJoin(tenants, eq(tenants.id, pedidos.tenantId))
      .orderBy(desc(pedidos.createdAt))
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
  const [filasUso, leadsPorTenant, pedidosPorTenant] = await Promise.all([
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
    db
      .select({
        tenant: tenants.slug,
        cuantos: sql<number>`count(*)::int`,
      })
      .from(pedidos)
      .innerJoin(tenants, eq(tenants.id, pedidos.tenantId))
      .where(gte(pedidos.createdAt, sql`now() - interval '30 days'`))
      .groupBy(tenants.slug),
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
  // Una charla que terminó en lead O en pedido NO está "sin datos": dejó lo que
  // tenía que dejar. Sin sumar los pedidos acá, cada turno tomado aparecería
  // además como una conversación abandonada, que es justo lo contrario.
  const clavesConDatos = new Set([
    ...filasLeads.map((l) => clave(l.tenantId, l.sessionId)),
    ...filasPedidos.map((p) => clave(p.tenantId, p.sessionId)),
  ])

  const abandonadas = filasConv.filter(
    (x) => !clavesConDatos.has(clave(x.tenantId, x.sessionId)) && porConversacion.get(x.id)?.length,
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
    const wa = whatsappNumero(l.contacto)
    const buscable = `${l.nombre} ${l.rubro} ${l.contacto} ${l.notas ?? ''}`.toLowerCase()

    // Las acciones van en el encabezado y no adentro: se responde un lead desde
    // el celular, en el momento, sin abrir nada.
    const acciones = [
      wa
        ? `<a class="acc wa" href="https://wa.me/${wa}" target="_blank" rel="noopener">WhatsApp</a>`
        : '',
      `<a class="acc" href="${esc(contactoHref(l.contacto))}">${l.contacto.includes('@') ? 'Mail' : 'Llamar'}</a>`,
      `<button class="acc copiar" data-copiar="${esc(l.contacto)}">Copiar</button>`,
    ]
      .filter(Boolean)
      .join('')

    return `
    <details class="tarjeta lead ${esc(l.scoring)}" data-scoring="${esc(l.scoring)}"
             data-buscar="${esc(buscable)}" data-id="${esc(l.id)}">
      <summary>
        <div class="linea1">
          <label class="hecho" title="Marcar como contactado">
            <input type="checkbox" data-hecho="${esc(l.id)}">
          </label>
          <strong>${esc(l.nombre)}</strong>
          <span class="pill ${esc(l.scoring)}">${esc(l.scoring)}</span>
          <span class="fecha">${esc(fecha(l.createdAt))}</span>
        </div>
        <div class="linea2">
          <span class="contacto">${esc(l.contacto)}</span>
          <span class="sep">·</span>${esc(l.rubro)}
          <span class="sep">·</span>${esc(l.volumen)}
          <span class="sep">·</span>${l.tieneWeb ? 'tiene web' : 'sin web'}
        </div>
        ${l.notas ? `<div class="notas">${esc(l.notas)}</div>` : ''}
        <div class="acciones">${acciones}</div>
      </summary>
      <div class="charla">${charla(conv?.id)}</div>
    </details>`
  }

  /* La tarjeta del pedido. Mismo lenguaje visual que la del lead — mismas
     acciones, mismo checkbox de "ya lo atendí", misma charla adentro — pero con
     los datos que importan de un turno: qué pidió y para cuándo. Lo que NO
     lleva es pill de temperatura: un pedido de turno no se prioriza, se
     devuelve. */
  const tarjetaPedido = (p: (typeof filasPedidos)[number]) => {
    const conv = convPorClave.get(clave(p.tenantId, p.sessionId))
    const wa = whatsappNumero(p.contacto)
    const buscable = `${p.nombre} ${p.servicio} ${p.preferencia} ${p.contacto} ${p.notas ?? ''}`.toLowerCase()

    const acciones = [
      wa
        ? `<a class="acc wa" href="https://wa.me/${wa}" target="_blank" rel="noopener">WhatsApp</a>`
        : '',
      `<a class="acc" href="${esc(contactoHref(p.contacto))}">${p.contacto.includes('@') ? 'Mail' : 'Llamar'}</a>`,
      `<button class="acc copiar" data-copiar="${esc(p.contacto)}">Copiar</button>`,
    ]
      .filter(Boolean)
      .join('')

    return `
    <details class="tarjeta pedido" data-buscar="${esc(buscable)}" data-id="${esc(p.id)}">
      <summary>
        <div class="linea1">
          <label class="hecho" title="Marcar como confirmado con la persona">
            <input type="checkbox" data-hecho="${esc(p.id)}">
          </label>
          <strong>${esc(p.nombre)}</strong>
          <span class="pill pedido">${esc(p.servicio)}</span>
          <span class="fecha">${esc(fecha(p.createdAt))}</span>
        </div>
        <div class="linea2">
          <span class="contacto">${esc(p.contacto)}</span>
          <span class="sep">·</span>${esc(p.tenant)}
        </div>
        <div class="cuando">🕑 ${esc(p.preferencia)}</div>
        ${p.notas ? `<div class="notas">${esc(p.notas)}</div>` : ''}
        <div class="acciones">${acciones}</div>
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
    { conversaciones: number; mensajes: number; costo: number; leads: number; pedidos: number }
  >()
  const fila = (t: string) => {
    let f = porTenant.get(t)
    if (!f) {
      f = { conversaciones: 0, mensajes: 0, costo: 0, leads: 0, pedidos: 0 }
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
  for (const p of pedidosPorTenant) fila(p.tenant).pedidos += num(p.cuantos)

  const tot = [...porTenant.values()].reduce(
    (a, f) => ({
      conversaciones: a.conversaciones + f.conversaciones,
      mensajes: a.mensajes + f.mensajes,
      costo: a.costo + f.costo,
      leads: a.leads + f.leads,
      pedidos: a.pedidos + f.pedidos,
    }),
    { conversaciones: 0, mensajes: 0, costo: 0, leads: 0, pedidos: 0 },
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
        <td class="n">${f.pedidos}</td>
        <td class="n">${f.leads}</td>
        <td class="n destacado">${pct(f.leads + f.pedidos, f.conversaciones)}</td>
        <td class="n tenue">${money(f.costo)}</td>
      </tr>`,
    )
    .join('')

  /* postgres-js devuelve el array directo, sin `.rows` (decisión O). El tipo
     de `o` sale del genérico de `db.execute<...>`, así que no hace falta
     anotarlo a mano. */
  const filasOrigen = porOrigen
    .map((o) => {
      const conv = o.charlas > 0 ? (o.leads / o.charlas) * 100 : 0
      return `<tr><td>${esc(o.origen)}</td><td class="n">${o.charlas}</td>
        <td class="n">${o.leads}</td><td class="n">${conv.toFixed(0)}%</td></tr>`
    })
    .join('')

  /* Hoy contra ayer: el único número que se mira todos los días. */
  const charlasDe = (dia: string) =>
    filasUso
      .filter((u) => String(u.day).slice(0, 10) === dia)
      .reduce((a, u) => a + num(u.conversaciones), 0)
  const hoy = charlasDe(diaISO(0))
  const ayer = charlasDe(diaISO(-1))
  const tendencia = hoy === ayer ? '' : hoy > ayer ? 'sube' : 'baja'

  const html = `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Vexter · panel</title>
<style>
  :root { color-scheme: dark;
    --bg:#0c0e13; --card:#141821; --card2:#191e29; --bor:#232936;
    --tx:#e8ebf2; --tx2:#939cb0; --tx3:#646c7e; --ac:#7c8cff;
    --ok:#4ade80; --caliente:#ff6b6b; --tibio:#ffc46b; --frio:#6bb5ff; }
  * { box-sizing:border-box }
  body { margin:0; background:var(--bg); color:var(--tx);
         font:15px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif;
         padding:0 0 60px; -webkit-text-size-adjust:100% }
  .wrap { max-width:820px; margin:0 auto; padding:0 14px }

  /* ── cabecera y resumen ─────────────────────────────────────────── */
  header { padding:18px 0 14px; display:flex; align-items:baseline; gap:10px }
  h1 { font-size:17px; margin:0; letter-spacing:-.01em; font-weight:600 }
  h1 span { color:var(--ac) }
  header .cuando { color:var(--tx3); font-size:12px; margin-left:auto }

  /* auto-fit + minmax en vez de un número fijo de columnas: se acomoda solo a
     4, 3 o 2 según el ancho, sin media query. Y min-width:0 es obligatorio,
     porque por defecto un item de grid no encoge menos que su contenido y
     terminaba desbordando la pantalla del celular. */
  .resumen { display:grid; grid-template-columns:repeat(auto-fit,minmax(150px,1fr));
             gap:8px; margin-bottom:16px }
  .kpi { background:var(--card); border:1px solid var(--bor); border-radius:12px;
         padding:12px 10px; min-width:0 }
  .kpi b { display:block; font-size:24px; line-height:1.15; letter-spacing:-.03em;
           font-variant-numeric:tabular-nums }
  .kpi span { color:var(--tx2); font-size:11.5px; display:block; margin-top:2px;
              overflow-wrap:anywhere }
  .kpi.destacado b { color:var(--ac) }
  .kpi .delta { font-size:11px; font-weight:600 }
  .delta.sube { color:var(--ok) } .delta.baja { color:var(--tibio) }
  @media (max-width:560px) { .kpi b { font-size:22px } }

  /* ── pestañas ───────────────────────────────────────────────────── */
  .tabs { display:flex; gap:4px; border-bottom:1px solid var(--bor); margin-bottom:16px;
          overflow-x:auto; scrollbar-width:none }
  .tabs::-webkit-scrollbar { display:none }
  .tab { background:none; border:none; color:var(--tx2); font:inherit; font-size:14px;
         padding:10px 14px; cursor:pointer; border-bottom:2px solid transparent;
         white-space:nowrap; margin-bottom:-1px }
  .tab.on { color:var(--tx); border-bottom-color:var(--ac); font-weight:600 }
  .tab i { font-style:normal; color:var(--tx3); font-size:12px; margin-left:4px }
  .panel { display:none } .panel.on { display:block }

  /* ── filtros ────────────────────────────────────────────────────── */
  .filtros { display:flex; gap:8px; margin-bottom:12px; flex-wrap:wrap; align-items:center }
  .buscar { flex:1 1 200px; background:var(--card); border:1px solid var(--bor);
            border-radius:9px; color:var(--tx); font:inherit; font-size:14px; padding:9px 12px }
  .buscar:focus { outline:none; border-color:var(--ac) }
  .chip { background:var(--card); border:1px solid var(--bor); border-radius:99px;
          color:var(--tx2); font:inherit; font-size:12.5px; padding:6px 13px; cursor:pointer }
  .chip.on { background:var(--ac); border-color:var(--ac); color:#0b0d13; font-weight:600 }

  /* ── tarjetas ───────────────────────────────────────────────────── */
  .tarjeta { background:var(--card); border:1px solid var(--bor); border-radius:12px;
             margin-bottom:8px; overflow:hidden }
  .tarjeta[open] { border-color:var(--ac) }
  .tarjeta.oculto { display:none }
  .tarjeta.contactado { opacity:.5 }
  .tarjeta.contactado strong { text-decoration:line-through }
  summary { cursor:pointer; padding:12px 14px; list-style:none }
  summary::-webkit-details-marker { display:none }
  .linea1 { display:flex; align-items:center; gap:8px; flex-wrap:wrap }
  .linea1 strong { font-size:15px; min-width:0; overflow-wrap:anywhere }
  /* Bloque y no flex: en un celular estos datos se desbordaban a la derecha.
     Como texto corrido envuelven siempre, sin importar cuán largo sea el rubro. */
  .linea2 { color:var(--tx2); font-size:13px; margin-top:4px;
            overflow-wrap:anywhere }
  .contacto { color:var(--tx); font-variant-numeric:tabular-nums }
  .sep { color:var(--tx3); padding:0 2px }
  .fecha { margin-left:auto; font-variant-numeric:tabular-nums; font-size:12px;
           color:var(--tx3); white-space:nowrap; flex-shrink:0 }
  .notas { color:var(--tx2); font-size:13px; margin-top:6px; font-style:italic;
           border-left:2px solid var(--bor); padding-left:9px }
  .hecho { display:flex; align-items:center }
  .hecho input { width:17px; height:17px; accent-color:var(--ok); cursor:pointer; margin:0 }
  .pill { font-size:11px; padding:1px 8px; border-radius:99px; border:1px solid currentColor }
  .pill.caliente { color:var(--caliente) } .pill.tibio { color:var(--tibio) }
  .pill.frio { color:var(--frio) }
  .tarjeta.caliente strong { color:var(--caliente) }
  /* El pedido usa el verde de "acción pendiente que da plata", el mismo del
     botón de WhatsApp: es lo que hay que atender hoy. */
  .pill.pedido { color:var(--ok); max-width:100%; overflow-wrap:anywhere }
  .tarjeta.pedido[open] { border-color:var(--ok) }
  .cuando { color:var(--tx); font-size:13.5px; margin-top:5px; overflow-wrap:anywhere }

  /* Las acciones son lo que se toca: botones de verdad, no links chiquitos. */
  .acciones { display:flex; gap:7px; margin-top:10px; flex-wrap:wrap }
  .acc { background:var(--card2); border:1px solid var(--bor); border-radius:8px;
         color:var(--tx); font:inherit; font-size:13px; padding:7px 13px;
         text-decoration:none; cursor:pointer; display:inline-block }
  .acc:hover { border-color:var(--ac) }
  .acc.wa { background:#1d3d2b; border-color:#2b5c40; color:#7ee2a8 }
  .acc.wa:hover { background:#245036 }
  .acc.copiado { color:var(--ok); border-color:var(--ok) }

  .charla { padding:2px 14px 14px; border-top:1px solid var(--bor); margin-top:10px }
  .msg { display:flex; gap:9px; padding:7px 0; align-items:flex-start }
  .msg + .msg { border-top:1px solid rgba(255,255,255,.04) }
  .msg .txt { white-space:pre-wrap; word-break:break-word; min-width:0; font-size:14px }
  .msg.bot .txt { color:var(--tx2) }
  .vacio,.nada { color:var(--tx3); font-size:13.5px; padding:18px 0; text-align:center }

  /* ── números ────────────────────────────────────────────────────── */
  h2 { font-size:12px; text-transform:uppercase; letter-spacing:.09em;
       color:var(--tx3); margin:24px 0 10px; font-weight:600 }
  h2:first-child { margin-top:0 }
  .grafico { display:flex; align-items:flex-end; gap:3px; height:104px;
             background:var(--card); border:1px solid var(--bor);
             border-radius:12px; padding:12px 10px 6px }
  .barra { flex:1; display:flex; flex-direction:column; justify-content:flex-end;
           align-items:center; height:100%; gap:5px }
  .relleno { width:100%; background:var(--ac); border-radius:3px 3px 0 0; min-height:2px }
  .barra:last-child .relleno { background:var(--ok) }
  .dianum { color:var(--tx3); font-size:9.5px; font-variant-numeric:tabular-nums }

  .scrollx { overflow-x:auto; -webkit-overflow-scrolling:touch;
             border:1px solid var(--bor); border-radius:12px }
  .scrollx .tabla { border:none; border-radius:0; min-width:340px }
  .tabla { width:100%; border-collapse:collapse; background:var(--card);
           border:1px solid var(--bor); border-radius:12px; overflow:hidden; font-size:13.5px }
  .tabla th { text-align:left; color:var(--tx3); font-weight:500; font-size:11px;
              text-transform:uppercase; letter-spacing:.06em; padding:10px 12px;
              border-bottom:1px solid var(--bor) }
  .tabla td { padding:10px 12px; border-bottom:1px solid rgba(255,255,255,.04) }
  .tabla tr:last-child td { border-bottom:none }
  .tabla .n { text-align:right; font-variant-numeric:tabular-nums }
  .tabla .destacado { color:var(--ac); font-weight:600 }
  .tabla .tenue { color:var(--tx3) }
  .tabla tr.propio td:first-child { color:var(--ac); font-weight:600 }
  .tabla tr.pago td:first-child { color:var(--ok); font-weight:600 }

  .nota { color:var(--tx3); font-size:12px; margin:8px 2px 0; line-height:1.55 }
  .nota strong { color:var(--tx2) }
  details.extra { background:var(--card); border:1px solid var(--bor);
                  border-radius:12px; padding:12px 14px; margin-top:10px }
  details.extra summary { padding:0; color:var(--tx2); font-size:13px }
  details.extra .nota { margin-top:10px }
  .ok { color:var(--ok) } .mal { color:var(--caliente) }
  .temp { display:flex; gap:7px; flex-wrap:wrap }
  .temp .pill { padding:5px 12px; font-size:13px }
</style>
</head>
<body>
<div class="wrap">
  <header>
    <h1>Vexter<span>.</span> panel</h1>
    <span class="cuando">${esc(fecha(new Date()))}</span>
  </header>

  <div class="resumen">
    <div class="kpi">
      <b>${hoy}</b>
      <span>charlas hoy ${tendencia ? `<i class="delta ${tendencia}">${hoy > ayer ? '▲' : '▼'} ${Math.abs(hoy - ayer)}</i>` : ''}</span>
    </div>
    <div class="kpi"><b>${tot.conversaciones}</b><span>charlas · 30 días</span></div>
    <div class="kpi"><b>${tot.pedidos}</b><span>pedidos de turno</span></div>
    <div class="kpi"><b>${tot.leads}</b><span>dejaron datos</span></div>
    <div class="kpi destacado"><b>${pct(tot.leads + tot.pedidos, tot.conversaciones)}</b><span>conversión</span></div>
  </div>

  <nav class="tabs">
    <button class="tab on" data-tab="pedidos">Pedidos<i>${filasPedidos.length}</i></button>
    <button class="tab" data-tab="leads">Leads<i>${filasLeads.length}</i></button>
    <button class="tab" data-tab="sindatos">Sin datos<i>${abandonadas.length}</i></button>
    <button class="tab" data-tab="numeros">Números</button>
  </nav>

  <section class="panel on" id="p-pedidos">
    <p class="nota">Turnos que <strong>pidió</strong> la gente. Ninguno está confirmado:
    el asistente toma el pedido y <strong>el negocio confirma</strong>. Llamá o escribí
    para cerrar el día y la hora.</p>
    <div class="filtros" data-para="pedidos">
      <input class="buscar" id="qp" type="search" placeholder="Buscar por nombre, servicio o contacto...">
      <button class="chip on" data-filtro="todos">Todos</button>
      <button class="chip" data-filtro="pendiente">Sin confirmar</button>
    </div>
    ${filasPedidos.length ? filasPedidos.map(tarjetaPedido).join('') : '<p class="nada">Todavía no entró ningún pedido de turno.</p>'}
    <p class="nada" id="sinpedidos" style="display:none">Ningún pedido coincide con el filtro.</p>
  </section>

  <section class="panel" id="p-leads">
    <div class="filtros" data-para="leads">
      <input class="buscar" id="q" type="search" placeholder="Buscar por nombre, rubro o contacto...">
      <button class="chip on" data-filtro="todos">Todos</button>
      <button class="chip" data-filtro="caliente">Calientes</button>
      <button class="chip" data-filtro="tibio">Tibios</button>
      <button class="chip" data-filtro="frio">Fríos</button>
      <button class="chip" data-filtro="pendiente">Sin contactar</button>
    </div>
    ${filasLeads.length ? filasLeads.map(tarjetaLead).join('') : '<p class="nada">Todavía no hay leads.</p>'}
    <p class="nada" id="sinresultados" style="display:none">Ningún lead coincide con el filtro.</p>
  </section>

  <section class="panel" id="p-sindatos">
    <p class="nota">Preguntaron algo y se fueron sin dejar datos. Sirve para ver
    <strong>qué preguntan</strong> y en qué momento se van.</p>
    ${
      abandonadas.length
        ? abandonadas.map(tarjetaAbandonada).join('')
        : '<p class="nada">Ninguna conversación quedó sin datos.</p>'
    }
  </section>

  <section class="panel" id="p-numeros">
    <h2>Por dónde llegaron · 30 días</h2>
    <div class="scrollx"><table class="tabla">
      <thead><tr><th>origen</th><th class="n">charlas</th><th class="n">leads</th><th class="n">conv.</th></tr></thead>
      <tbody>${filasOrigen || '<tr><td colspan="4" class="tenue">Sin movimiento.</td></tr>'}</tbody>
    </table></div>
    <p class="nota">Lo que llega de la publicidad aparece con su <strong>utm_source</strong>.
    <strong>directo</strong> entró sin que nadie lo mandara. <strong>sin dato</strong> son
    charlas anteriores a esta medición.</p>

    <h2>Charlas por día · 2 semanas</h2>
    <div class="grafico">${barras}</div>

    <h2>Por sitio</h2>
    <div class="scrollx"><table class="tabla">
      <thead><tr><th>sitio</th><th class="n">charlas</th><th class="n">pedidos</th><th class="n">leads</th><th class="n">conv.</th><th class="n">costo</th></tr></thead>
      <tbody>${filasTenant || '<tr><td colspan="6" class="tenue">Sin movimiento.</td></tr>'}</tbody>
    </table></div>
    <p class="nota"><strong>vexteria</strong> deja <strong>leads</strong> (prospectos
    del bot de ventas). Las <strong>demo-*</strong> dejan <strong>pedidos</strong> de
    turno, que es lo que hará el bot de un cliente. La conversión suma las dos cosas.</p>

    <h2>Temperatura de los leads</h2>
    <div class="temp">
      <span class="pill caliente">caliente ${scoring.caliente}</span>
      <span class="pill tibio">tibio ${scoring.tibio}</span>
      <span class="pill frio">frío ${scoring.frio}</span>
    </div>

    <details class="extra">
      <summary>Costos y margen</summary>
      <p class="nota">
        ${money(tot.costo)} gastados en 30 días · ${money(porConv)} por charla ·
        ${tot.mensajes} mensajes.
      </p>
      <p class="nota">
        Un cliente con 500 charlas por mes costaría <strong>${money(costoCliente)}</strong>.
        Contra los <strong>USD ${PRECIO_MENSUAL}</strong> que paga, el margen es
        <strong class="${margen > 0.5 ? 'ok' : 'mal'}">${(margen * 100).toFixed(0)}%</strong>.
      </p>
      <p class="nota">
        Ojo con la proyección: sale del promedio de hoy, que son
        <strong>${tot.conversaciones ? (tot.mensajes / tot.conversaciones).toFixed(1) : '0'}
        mensajes por charla</strong>. Una charla de venta completa ronda los USD 0,013.
      </p>
    </details>
  </section>
</div>

<script>
  /* Pestañas */
  document.querySelectorAll('.tab').forEach((b) => {
    b.addEventListener('click', () => {
      document.querySelectorAll('.tab').forEach((x) => x.classList.remove('on'))
      document.querySelectorAll('.panel').forEach((x) => x.classList.remove('on'))
      b.classList.add('on')
      document.getElementById('p-' + b.dataset.tab).classList.add('on')
    })
  })

  /* Contactados: vive en el navegador. No toca la base, y alcanza para no
     escribirle dos veces a la misma persona. */
  const CLAVE = 'vexter-leads-contactados'
  const hechos = new Set(JSON.parse(localStorage.getItem(CLAVE) || '[]'))

  function pintarHechos() {
    document.querySelectorAll('[data-hecho]').forEach((i) => {
      const marcado = hechos.has(i.dataset.hecho)
      i.checked = marcado
      i.closest('.tarjeta').classList.toggle('contactado', marcado)
    })
  }

  document.addEventListener('change', (e) => {
    const i = e.target.closest('[data-hecho]')
    if (!i) return
    i.checked ? hechos.add(i.dataset.hecho) : hechos.delete(i.dataset.hecho)
    localStorage.setItem(CLAVE, JSON.stringify([...hechos]))
    pintarHechos()
    filtrar()
    filtrarPedidos()
  })

  /* El checkbox no debe abrir ni cerrar la tarjeta. */
  document.addEventListener('click', (e) => {
    if (e.target.closest('.hecho') || e.target.closest('.acc')) e.stopPropagation()
  })

  /* Copiar el contacto */
  document.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-copiar]')
    if (!b) return
    e.preventDefault()
    try {
      await navigator.clipboard.writeText(b.dataset.copiar)
      const antes = b.textContent
      b.textContent = 'Copiado'
      b.classList.add('copiado')
      setTimeout(() => { b.textContent = antes; b.classList.remove('copiado') }, 1400)
    } catch { /* sin permiso de portapapeles: no pasa nada */ }
  })

  /* Búsqueda y filtros */
  let filtro = 'todos'
  let filtroPed = 'todos'
  const q = document.getElementById('q')
  const qp = document.getElementById('qp')

  /* Los pedidos no tienen temperatura: se filtran por texto y por si ya se
     confirmaron con la persona (el mismo checkbox que los leads). */
  function filtrarPedidos() {
    const texto = (qp?.value || '').trim().toLowerCase()
    let visibles = 0
    document.querySelectorAll('.tarjeta.pedido').forEach((t) => {
      const ver =
        (!texto || t.dataset.buscar.includes(texto)) &&
        (filtroPed === 'todos' || !hechos.has(t.dataset.id))
      t.classList.toggle('oculto', !ver)
      if (ver) visibles++
    })
    const aviso = document.getElementById('sinpedidos')
    if (aviso) aviso.style.display = visibles ? 'none' : 'block'
  }

  function filtrar() {
    const texto = (q?.value || '').trim().toLowerCase()
    let visibles = 0
    document.querySelectorAll('.tarjeta.lead').forEach((t) => {
      const coincideTexto = !texto || t.dataset.buscar.includes(texto)
      const coincideFiltro =
        filtro === 'todos' ||
        (filtro === 'pendiente' ? !hechos.has(t.dataset.id) : t.dataset.scoring === filtro)
      const ver = coincideTexto && coincideFiltro
      t.classList.toggle('oculto', !ver)
      if (ver) visibles++
    })
    const aviso = document.getElementById('sinresultados')
    if (aviso) aviso.style.display = visibles ? 'none' : 'block'
  }

  q?.addEventListener('input', filtrar)
  qp?.addEventListener('input', filtrarPedidos)

  /* Los chips se limpian DENTRO de su propio grupo. Con dos grupos en la
     página, hacerlo global apagaba el chip del otro panel. */
  document.querySelectorAll('.filtros').forEach((cont) => {
    cont.querySelectorAll('.chip').forEach((c) => {
      c.addEventListener('click', () => {
        cont.querySelectorAll('.chip').forEach((x) => x.classList.remove('on'))
        c.classList.add('on')
        if (cont.dataset.para === 'pedidos') {
          filtroPed = c.dataset.filtro
          filtrarPedidos()
        } else {
          filtro = c.dataset.filtro
          filtrar()
        }
      })
    })
  })

  pintarHechos()
  filtrar()
  filtrarPedidos()
</script>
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

/**
 * El número en formato WhatsApp, o null si no es un celular.
 *
 * WhatsApp es el canal por el que se responde de verdad, así que el lead tiene
 * que estar a un toque de distancia. En Argentina los móviles llevan un 9
 * después del 54: sin ese 9 es un fijo y el link abriría un chat inexistente,
 * así que en ese caso no se ofrece el botón.
 */
function whatsappNumero(contacto: string): string | null {
  if (contacto.includes('@')) return null
  let n = contacto.replace(/\D/g, '')
  // Los locales vienen como 3511234567 o con el 15 del medio.
  if (n.length === 10 && n.startsWith('3')) n = `549${n}`
  else if (n.length === 12 && n.startsWith('549')) {
    /* ya está */
  } else if (n.length === 11 && n.startsWith('54')) n = `549${n.slice(2)}`
  else if (n.length === 11 && n.includes('15')) n = `549${n.replace('15', '')}`
  else if (!n.startsWith('549')) return null
  return n.length >= 12 && n.length <= 13 ? n : null
}
