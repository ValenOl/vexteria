/**
 * Funciones puras de la ronda diaria: sin red, sin disco.
 * Viven separadas para poder testearlas (`node --test`).
 */

/* ── Normalizar para deduplicar ─────────────────────────────────────── */

/** "Clínica Dental Sonrisas S.R.L." -> "clinica dental sonrisas srl" */
export function normalizarNombre(nombre) {
  return String(nombre ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

/** "https://www.sonrisas.com.ar/contacto" -> "sonrisas.com.ar" */
export function dominio(url) {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, '')
  } catch {
    return ''
  }
}

/* Webs que no son del negocio: no se puede leer si tiene turnos ni sacar el mail. */
const REDES = /(^|\.)(instagram\.com|facebook\.com|fb\.com|linktr\.ee|wa\.me|whatsapp\.com|tiktok\.com|youtube\.com|google\.com|business\.site|mercadolibre\.com\.ar)$/

export function esRedSocial(url) {
  return REDES.test(dominio(url))
}

/* Mismas reglas que la salida en frío: las instituciones grandes no deciden
   por mail de contacto. NO filtrar "clinica": hay clínicas chicas legítimas. */
const INSTITUCION =
  /hospital|sanatorio|instituto|bioquimica|beneficencia| s ?a$|obstetricia|centro medico|universidad|municipal|ministerio|obra social/

export function esInstitucion(nombre) {
  return INSTITUCION.test(normalizarNombre(nombre))
}

/* ── ¿Ya tiene sistema de reservas o chatbot? ───────────────────────── */

/* Si ya tiene turnos online o un chat, no es prospecto: ya resolvió lo que
   vendemos (o lo tiene pago con otro). Un botón de WhatsApp NO cuenta. */
const SISTEMAS = [
  ['calendly', /calendly\.com/],
  ['cal.com', /\bcal\.com\//],
  ['doctoralia', /doctoralia\./],
  ['agendapro', /agendapro\./],
  ['reservo', /reservo\.cl|reservo\.com/],
  ['simplybook', /simplybook\./],
  ['setmore', /setmore\.com/],
  ['acuity', /acuityscheduling\.com/],
  ['youcanbook', /youcanbook\.me/],
  ['booksy', /booksy\.com/],
  ['turnito', /turnito\./],
  ['dricloud', /dricloud\./],
  ['google calendar', /calendar\.google\.com\/calendar\/appointments/],
  ['turnos online', /turnos? (?:online|on-line|en l[ií]nea)|reserv[aá] (?:online|on-line)|agend[aá] (?:online|on-line)/],
]

const CHATS = [
  ['cliengo', /cliengo/],
  ['tidio', /tidio/],
  ['intercom', /intercom(?:cdn)?\.(?:io|com)/],
  ['crisp', /crisp\.chat/],
  ['tawk', /tawk\.to/],
  ['jivo', /jivosite|jivochat/],
  ['drift', /js\.driftt\.com|drift\.com\/core/],
  ['zendesk chat', /zdassets\.com|zopim/],
  ['hubspot chat', /usemessages\.com/],
  ['botmaker', /botmaker/],
  ['landbot', /landbot\.io/],
  ['manychat', /manychat/],
  ['chatbase', /chatbase\.co/],
  ['botpress', /botpress/],
  ['smartsupp', /smartsupp/],
  ['livechat', /livechatinc\.com/],
  ['freshchat', /freshchat/],
  ['chatwoot', /chatwoot/],
  ['kommo', /kommo\.com|amocrm/],
  ['leadsales', /leadsales/],
  ['clientify', /clientify/],
]

/** Devuelve el nombre del sistema que encontró, o null si no hay ninguno. */
export function detectarSistema(html) {
  const t = String(html ?? '').toLowerCase()
  for (const [nombre, re] of [...SISTEMAS, ...CHATS]) if (re.test(t)) return nombre
  return null
}

/* ── Sacar el mail de contacto ──────────────────────────────────────── */

/* Incluye los mails de relleno de las plantillas: en Córdoba salió info@yourcompany.com. */
const BASURA =
  /noreply|no-reply|donotreply|example\.|sentry|wixpress|godaddy|@sitio\.|@dominio\.|@tudominio|@sudominio|@email\.|@correo\.|@mail\.com$|tuemail|tucorreo|usuario@|nombre@|you@|@test\.|yourcompany|yourdomain|company\.com|mysite|tuempresa|@empresa\./
const IMAGEN = /\.(png|jpe?g|gif|webp|svg)$/

export function extraerEmails(html) {
  const t = String(html ?? '')
    .replace(/&#64;|&commat;/g, '@')
    .replace(/%40/g, '@')
  const vistos = new Set()
  for (const m of t.matchAll(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi)) {
    // HTML escapado dentro de JSON deja restos pegados: ">info@x.com" sale
    // como "u003einfo@x.com", y "%20%40" como "20info@...".
    const e = m[0].toLowerCase().replace(/\.+$/, '').replace(/^(?:u00[0-9a-f]{2}|20)+/, '')
    if (BASURA.test(e) || IMAGEN.test(e)) continue
    vistos.add(e)
  }
  return [...vistos]
}

const GRATUITOS = /@(gmail|hotmail|outlook|yahoo|live|icloud)\./

/** Prefiere un mail del mismo dominio de la web; después uno gratuito; si no, el primero. */
export function elegirEmail(emails, web) {
  if (!emails.length) return ''
  const d = dominio(web)
  return (
    emails.find((e) => d && e.endsWith(`@${d}`)) ??
    emails.find((e) => GRATUITOS.test(e)) ??
    emails[0]
  )
}

/* Palabras del rubro que no identifican a nadie: "clinica" está en todas. */
const GENERICAS = new Set(
  'inmobiliaria inmobiliarias negocios inmobiliarios propiedades bienes raices clinica centro consultorio odontologico odontologica odontologia dental estetica integral veterinaria veterinario medica medico salud cordoba argentina familia grupo asociados cia y de del la las los el sa srl'.split(' '),
)

/**
 * ¿La web y el mail son de ESTE negocio? En Córdoba un consultorio tenía de
 * web la página de su obra social, y el mail sacado era de la obra social.
 * Se pide que algo del nombre aparezca en el dominio o en el mail.
 */
export function esDelNegocio(nombre, web, email) {
  const donde = `${dominio(web)} ${email}`.replace(/[^a-z0-9 ]/g, '')
  const palabras = normalizarNombre(nombre).split(' ')
  const propias = palabras.filter((p) => p.length >= 3 && !GENERICAS.has(p))
  const pegado = palabras.join('') // "Sosa y cia" -> "sosaycia"
  return propias.some((p) => donde.includes(p)) || (pegado.length >= 6 && donde.includes(pegado))
}

/* ── El mail ────────────────────────────────────────────────────────── */

const DEMOS = {
  // Own domain, not *.vercel.app: free hosting subdomains get flagged as spam.
  inmobiliaria: 'https://demo-inmo.vexter.com.ar',
  'clinica odontologica': 'https://demo-odonto.vexter.com.ar',
}
const DEMO_GENERAL = 'https://vexter.com.ar'

/** Qué hace el asistente, dicho en el idioma de cada rubro. */
function queHace(rubro) {
  if (/inmobiliaria/.test(rubro)) {
    return 'El asistente informa sobre propiedades, requisitos y horarios, y toma los pedidos de visita con nombre y teléfono para que ustedes los confirmen.'
  }
  return 'El asistente informa precios, horarios y prestaciones, y toma los pedidos de turno con nombre y teléfono para que ustedes los confirmen.'
}

/**
 * Arma asunto y cuerpo. Reglas del texto: registro profesional, nada de guion
 * largo, nada que suene a plantilla, y no prometer que el bot reserva solo.
 */
export function redactar({ nombre, rubro, ciudad, pais }) {
  const demo = DEMOS[rubro] ?? DEMO_GENERAL
  const origen = pais === 'AR' ? 'Río Tercero, Córdoba' : 'Río Tercero, Córdoba, Argentina'
  const asunto = `Un asistente para las consultas de ${nombre}`
  const cuerpo = `Hola, ¿cómo están?

Soy Valentín Olivero, desarrollador. Trabajo desde ${origen}. Les escribo porque estuve viendo negocios de ${ciudad} y me pareció que a ${nombre} le puede servir lo que hago.

Armo asistentes virtuales que responden las consultas de un negocio en su web, las 24 horas. ${queHace(rubro)}

Pueden probar uno funcionando, con las preguntas que se les ocurran: ${demo}

Si les interesa, preparo uno con la información de ${nombre} para que lo vean andando, sin costo.

Saludos,
Valentín Olivero
Vexter IA · www.vexter.com.ar`
  return { asunto, cuerpo }
}

/* ── MIME para la Gmail API ─────────────────────────────────────────── */

const b64 = (s) => Buffer.from(s, 'utf8').toString('base64')

/** Mensaje RFC 2822 en base64url, como lo pide `users.drafts.create` y `messages.send`. */
export function armarMime({ para, asunto, cuerpo }) {
  const mime = [
    `To: ${para}`,
    `Subject: =?UTF-8?B?${b64(asunto)}?=`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    b64(cuerpo).replace(/.{76}/g, '$&\r\n'),
  ].join('\r\n')
  return Buffer.from(mime, 'utf8').toString('base64url')
}

/* ── Rotación ───────────────────────────────────────────────────────── */

/** Intercala por rubro para que las 10 del día no sean todas inmobiliarias. */
export function intercalar(listas) {
  const out = []
  const max = Math.max(0, ...listas.map((l) => l.length))
  for (let i = 0; i < max; i++) for (const l of listas) if (l[i]) out.push(l[i])
  return out
}
