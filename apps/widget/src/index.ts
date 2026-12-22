import type { ChatErrorBody, TenantPublicConfig } from '@vexteria/shared'
import { ICON_CHAT, ICON_CLOSE, ICON_MINIMIZE, ICON_RESET, ICON_SEND } from './icons.js'
import { css } from './styles.js'

/**
 * Widget de chat de Vexter IA.
 *
 * Se embebe en sitios de terceros:
 *   <script src="https://core.vexteria.com/chat.js"
 *           data-tenant="demo-odonto-delvalle"></script>
 *
 * Todo vive dentro de un Shadow DOM. El CSS del sitio anfitrión no puede
 * romperlo, y este no puede romper el sitio. Esa es la regla que hace que se
 * pueda vender a alguien que YA tiene web (decisión A4 de AGENTS.md).
 */

const MAX_LENGTH = 500

/* ─────────────────────────── configuración ─────────────────────────── */

interface BootConfig {
  tenant: string
  apiBase: string
  /** Texto de la burbuja-anzuelo que cuelga sobre el botón. `null` = sin anzuelo. */
  teaser: string | null
  /** `"true"` abre siempre al cargar; `"desktop"` solo en pantallas ≥900px;
   *  `"scroll"` en ≥900px pero recién cuando se bajó una pantalla, para no
   *  tapar lo primero que se ve; `null` no abre nunca. Una vez por sesión. */
  autoOpen: 'true' | 'desktop' | 'scroll' | null
}

/**
 * Lee la config del propio tag <script>.
 *
 * `document.currentScript` solo existe mientras el script se está ejecutando,
 * así que se captura ACÁ, en el tope del módulo — no adentro de una función
 * que corre después.
 */
function readBootConfig(): BootConfig | null {
  const el = document.currentScript as HTMLScriptElement | null
  if (!el) return null

  const tenant = el.dataset.tenant
  if (!tenant) {
    console.error('[vexter] falta data-tenant en el <script>')
    return null
  }

  // Por defecto, la API vive en el mismo origen del script. Así el cliente
  // pega un solo tag y no configura nada más.
  const apiBase = el.dataset.api ?? new URL(el.src, location.href).origin

  const rawOpen = el.dataset.open
  const autoOpen =
    rawOpen === 'true' || rawOpen === 'desktop' || rawOpen === 'scroll' ? rawOpen : null

  return { tenant, apiBase, teaser: el.dataset.teaser ?? null, autoOpen }
}

const boot = readBootConfig()

/* ───────────────────────────── sesión ──────────────────────────────── */

/**
 * ID de sesión, estable entre recargas.
 *
 * Va en localStorage por tenant: si alguien tuviera dos widgets distintos en
 * la misma página, no se pisan las conversaciones.
 */
/**
 * De dónde llegó esta persona. Se calcula UNA vez, al cargar.
 *
 * Orden: `utm_source` del link (lo que pone la publicidad), el dominio que la
 * mandó, o `directo`. El propio dominio cuenta como `directo`: navegar dentro
 * del sitio no es una fuente nueva.
 *
 * Se limpia a [a-z0-9._-] porque viaja a la base y termina en un panel; y si
 * quedara vacío devuelve undefined, nunca una cadena rara.
 */
function detectarOrigen(): string | undefined {
  const limpiar = (v: string): string | undefined => {
    const s = v
      .toLowerCase()
      .replace(/[^a-z0-9._-]/g, '')
      .slice(0, 40)
    return s || undefined
  }

  try {
    const utm = new URLSearchParams(location.search).get('utm_source')
    if (utm) return limpiar(utm)

    if (!document.referrer) return 'directo'
    const host = new URL(document.referrer).hostname
    if (host === location.hostname) return 'directo'
    return limpiar(host.replace(/^www\./, '')) ?? 'directo'
  } catch {
    return 'directo'
  }
}

/**
 * Un id unico, con red de contencion.
 *
 * `crypto.randomUUID` solo existe en contextos seguros y desde navegadores
 * relativamente nuevos: falta en http:// y en los WebView viejos de Android.
 * Como esta es la UNICA fuente del id de sesion y se llama desde el
 * constructor, sin este fallback el widget entero no monta — ni launcher, ni
 * anzuelo, nada. El formato exacto no importa: al core le llega una cadena.
 */
function uuid(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID()
    }
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      const b = crypto.getRandomValues(new Uint8Array(16))
      // Los bits de version (4) y variante, para que siga siendo un UUID valido.
      b[6] = (b[6]! & 0x0f) | 0x40
      b[8] = (b[8]! & 0x3f) | 0x80
      const hex = Array.from(b, (n) => n.toString(16).padStart(2, '0')).join('')
      return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
    }
  } catch {
    /* al ultimo recurso */
  }
  return `x-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`
}

function sessionKey(tenant: string): string {
  return `vexter:session:${tenant}`
}

function getSessionId(tenant: string): string {
  try {
    const saved = localStorage.getItem(sessionKey(tenant))
    if (saved) return saved
  } catch {
    // Modo incógnito, cookies bloqueadas, iframe restringido: la conversación
    // funciona igual, solo que no sobrevive al refresh. Nunca romper por esto.
    return uuid()
  }
  return newSessionId(tenant)
}

/**
 * Descarta la sesión guardada y devuelve una nueva.
 *
 * El id es TODO lo que ata la conversación: el core levanta el historial por
 * `(tenant, sessionId)`, así que un id nuevo es, del lado del server, una
 * conversación que nunca existió. No hace falta que el core exponga nada para
 * reiniciar.
 */
function newSessionId(tenant: string): string {
  const fresh = uuid()
  try {
    localStorage.setItem(sessionKey(tenant), fresh)
  } catch {
    /* sin storage el id vive solo en memoria, y alcanza */
  }
  return fresh
}

/* ──────────────────────────── el widget ────────────────────────────── */

/** Cada cuanto se pregunta si contesto una persona. */
const ESCUCHA_MS = 6000
/** Vueltas seguidas sin novedad antes de cortar sola (~10 minutos). */
const EN_VANO_MAX = 100

class VexterChat {
  private readonly host: HTMLDivElement
  private readonly root: ShadowRoot
  private sessionId: string
  private config: TenantPublicConfig | null = null
  private open = false
  private busy = false

  private panel!: HTMLDivElement
  private log!: HTMLDivElement
  private chips!: HTMLDivElement
  private input!: HTMLTextAreaElement
  private sendBtn!: HTMLButtonElement
  private resetBtn!: HTMLButtonElement
  private confirm!: HTMLDivElement
  private teaser: HTMLDivElement | null = null
  /** Lo que pidio la pagina antes de que el widget estuviera listo. `''` = solo abrir. */
  private pending: string | null = null
  /** La config nunca llego, ni con reintentos. */
  private caido = false
  /** Se pinto el panel de emergencia: hay UI, pero no hay con quien hablar. */
  private degradado = false
  /** El evento de apertura se manda una sola vez por carga, no por toggle. */
  private aperturaAvisada = false
  /** Se resuelve una sola vez, al cargar: despues la navegacion lo ensuciaria. */
  private readonly origen = detectarOrigen()

  /* ── LA ESCUCHA: recibir lo que contesta una PERSONA desde el panel ──────
     Una respuesta escrita en la bandeja se guarda en la base y no viaja sola:
     el widget solo le habla al core cuando la persona escribe. Sin esto, el
     negocio contesta y el visitante nunca se entera. */

  /** El `setInterval` que esta preguntando, o `null` si no hay ninguno. */
  private escucha: number | null = null
  /** ISO del ultimo mensaje humano que ya se pinto. `''` = no hay charla aun. */
  private ultimoVisto = ''
  /** Vueltas seguidas sin novedad, para cortar sola y no preguntar de por vida. */
  private enVano = 0

  constructor(private readonly boot: BootConfig) {
    this.sessionId = getSessionId(boot.tenant)

    const host = document.createElement('div')
    host.setAttribute('data-vexter-chat', boot.tenant)
    document.body.appendChild(host)

    this.host = host
    this.root = host.attachShadow({ mode: 'open' })
    const style = document.createElement('style')
    style.textContent = css
    this.root.appendChild(style)
  }

  async init(): Promise<void> {
    // Antes del fetch, a proposito. Los botones [data-vexter-ask] los pinta el
    // sitio y existen desde el primer frame; el widget tarda lo que tarde el
    // core en contestar. Si el listener se registrara despues (como estaba),
    // en ese hueco la persona toca "Hablar con el bot" y NO PASA NADA: ni
    // respuesta ni error. En celular con datos moviles ese hueco es enorme.
    // Ahora la pregunta se guarda y se dispara sola cuando el widget carga.
    this.exposeApi()
    this.trackViewport()

    this.config = await this.loadConfig()

    if (!this.config) {
      // Sin config no hay widget. Se falla en silencio para el visitante —
      // un cartel de error en la web de un cliente es peor que no mostrar nada.
      // PERO si alguien ya toco un CTA mientras cargaba, callarse es mentirle:
      // el boton quedaria muerto para siempre. A ese sí se le contesta.
      this.caido = true
      if (this.pending !== null) this.renderCaido()
      return
    }

    this.render()
  }

  /**
   * Pide la config, con dos reintentos.
   *
   * El caso real es el celular con datos moviles flojos: el primer fetch se
   * cae y antes el widget se rendia ahi mismo, dejando muertos los botones
   * [data-vexter-ask] de la landing (el listener ya estaba puesto, pero
   * `render()` nunca corria y `pending` no se vaciaba nunca). Un 4xx sí es
   * definitivo — el tenant no existe o esta apagado — y no se reintenta.
   */
  private async loadConfig(): Promise<TenantPublicConfig | null> {
    const esperas = [0, 800, 2400]

    for (let i = 0; i < esperas.length; i++) {
      const espera = esperas[i]!
      if (espera) await new Promise((r) => window.setTimeout(r, espera))

      try {
        const res = await fetch(`${this.boot.apiBase}/v1/config/${this.boot.tenant}`)
        if (res.status >= 400 && res.status < 500) {
          console.error(`[vexter] el tenant "${this.boot.tenant}" no responde (${res.status})`)
          return null
        }
        if (!res.ok) throw new Error(`config ${res.status}`)
        return (await res.json()) as TenantPublicConfig
      } catch (err) {
        if (i === esperas.length - 1) {
          console.error('[vexter] no se pudo cargar la configuración', err)
        }
      }
    }

    return null
  }

  /**
   * Panel de emergencia: se pinta SOLO cuando la persona pidió el chat a mano
   * y la config nunca llegó. Dice la verdad y no finge que puede conversar.
   */
  private renderCaido(): void {
    if (this.config) return
    this.degradado = true
    this.config = {
      slug: this.boot.tenant,
      name: 'Chat',
      greeting:
        'No me pude conectar con el asistente. Probá de nuevo en un rato, o escribinos y te contestamos.',
      suggestions: [],
      accentColor: '#4f46e5',
      isDemo: false,
    }
    this.render()
  }

  private render(): void {
    const cfg = this.config!

    const wrap = document.createElement('div')
    wrap.className = 'root'
    // En el host, no en .root — ver el comentario de --accent en styles.ts.
    this.host.style.setProperty('--accent', cfg.accentColor)

    wrap.innerHTML = `
      <div class="panel" data-open="false" role="dialog" aria-label="Chat con ${escapeHtml(cfg.name)}">
        <div class="header">
          <span class="title">${escapeHtml(cfg.name)}</span>
          ${cfg.isDemo ? '<span class="badge">Demo</span>' : ''}
          <div class="actions">
            <button class="hbtn reset" aria-label="Empezar una conversación nueva" title="Empezar de cero">${ICON_RESET}</button>
            <button class="hbtn min" aria-label="Minimizar chat" title="Minimizar">${ICON_MINIMIZE}</button>
          </div>
        </div>
        <div class="log" role="log" aria-live="polite"></div>
        <div class="chips"></div>
        <div class="confirm" hidden>
          <span>¿Empezar de cero? Se borra lo que hablaron.</span>
          <button class="confirm__si" type="button">Sí, empezar de nuevo</button>
          <button class="confirm__no" type="button">Seguir acá</button>
        </div>
        <form class="form">
          <textarea class="input" rows="1" maxlength="${MAX_LENGTH}"
            placeholder="Escribí tu consulta..." aria-label="Tu mensaje"></textarea>
          <button class="send" type="submit" aria-label="Enviar">${ICON_SEND}</button>
        </form>
        <div class="foot">con <a href="https://www.vexter.com.ar" target="_blank" rel="noopener">Vexter IA</a></div>
      </div>
      ${this.teaserHtml()}
      <button class="launcher" aria-label="Abrir chat">${ICON_CHAT}</button>
    `

    this.root.appendChild(wrap)

    this.panel = wrap.querySelector('.panel')!
    this.log = wrap.querySelector('.log')!
    this.chips = wrap.querySelector('.chips')!
    this.input = wrap.querySelector('.input')!
    this.sendBtn = wrap.querySelector('.send')!
    this.resetBtn = wrap.querySelector('.reset')!
    this.confirm = wrap.querySelector('.confirm')!
    this.teaser = wrap.querySelector('.teaser')

    wrap.querySelector('.launcher')!.addEventListener('click', () => this.toggle())
    wrap.querySelector('.min')!.addEventListener('click', () => this.toggle(false))

    // Reiniciar no borra al toque: pregunta. Es destructivo y sin vuelta atrás.
    this.resetBtn.addEventListener('click', () => this.askReset(true))
    wrap.querySelector('.confirm__no')!.addEventListener('click', () => this.askReset(false))
    wrap.querySelector('.confirm__si')!.addEventListener('click', () => this.reset())

    if (this.teaser) {
      // El cuerpo del anzuelo abre el chat; la ✕ lo descarta por lo que dure la sesión.
      this.teaser.addEventListener('click', (e) => {
        if ((e.target as HTMLElement).closest('.teaser__x')) return
        this.toggle(true)
      })
      this.teaser.querySelector('.teaser__x')!.addEventListener('click', () => this.dismissTeaser())
    }

    wrap.querySelector('.form')!.addEventListener('submit', (e) => {
      e.preventDefault()
      void this.send(this.input.value)
    })

    // Enter manda, Shift+Enter hace salto de línea. Como cualquier chat.
    this.input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault()
        void this.send(this.input.value)
      }
    })

    // El textarea crece con el texto, hasta el tope del CSS.
    this.input.addEventListener('input', () => {
      this.input.style.height = 'auto'
      // +2 por el borde: con box-sizing border-box, scrollHeight no lo cuenta y
      // la ultima linea quedaba cortada con una barrita de scroll al lado.
      this.input.style.height = `${this.input.scrollHeight + 2}px`
    })

    // En celular, escribir = teclado arriba = la mitad de la pantalla. Con el
    // input enfocado se esconden las sugerencias y el pie para que el espacio
    // que queda sea para la conversacion y para lo que la persona escribe.
    this.input.addEventListener('focus', () => {
      this.host.dataset.kb = 'true'
      this.alFondo()
    })
    this.input.addEventListener('blur', () => {
      this.host.dataset.kb = 'false'
    })

    this.addMessage('assistant', cfg.greeting)
    this.renderChips()

    if (this.degradado) {
      // Se ve el panel y se lee el problema, pero escribir no serviria de nada.
      this.input.disabled = true
      this.input.placeholder = 'El chat no está disponible ahora'
      this.sendBtn.disabled = true
      this.resetBtn.disabled = true
    } else {
      this.maybeAutoOpen()
    }

    // Lo que se toco mientras cargaba, recien ahora se puede cumplir.
    if (this.pending !== null) {
      const q = this.pending
      this.pending = null
      if (q) this.ask(q)
      else this.toggle(true)
    }
  }

  /**
   * El alto real de la pantalla, que NO es el de la ventana.
   *
   * Cuando sube el teclado, `vh` y `dvh` siguen midiendo la ventana entera: el
   * chat se queda del mismo tamano con el input abajo del teclado. La unica que
   * sabe cuanto quedo visible es visualViewport. `offsetTop` ademas corrige el
   * desplazamiento cuando iOS empuja la pagina para arriba.
   */
  private trackViewport(): void {
    const vv = window.visualViewport
    if (!vv) return
    const sync = (): void => {
      this.host.style.setProperty('--vvh', `${vv.height}px`)
      this.host.style.setProperty('--vvtop', `${vv.offsetTop}px`)
      // Al subir o bajar el teclado el panel cambia de alto: lo ultimo de la
      // conversacion tiene que seguir a la vista, no quedar escondido arriba.
      if (this.open) this.alFondo()
    }
    vv.addEventListener('resize', sync)
    vv.addEventListener('scroll', sync)
    sync()
  }

  /** Lleva el log al ultimo mensaje despues de que el navegador reacomode. */
  private alFondo(): void {
    if (!this.log) return
    requestAnimationFrame(() => {
      this.log.scrollTop = this.log.scrollHeight
    })
  }

  private teaserHtml(): string {
    if (!this.boot.teaser) return ''
    try {
      if (sessionStorage.getItem(`vexter:teaser:${this.boot.tenant}`) === 'off') return ''
    } catch {
      /* storage bloqueado: se muestra igual */
    }
    return `<div class="teaser" role="button" tabindex="0">
      <button class="teaser__x" aria-label="Cerrar">${ICON_CLOSE}</button>
      ${escapeHtml(this.boot.teaser)}
    </div>`
  }

  private dismissTeaser(): void {
    this.teaser?.remove()
    this.teaser = null
    try {
      sessionStorage.setItem(`vexter:teaser:${this.boot.tenant}`, 'off')
    } catch {
      /* no pasa nada */
    }
  }

  /**
   * Abre el panel solo una vez por sesión, y —si se pidió `desktop` o
   * `scroll`— solo en pantallas anchas: en un celular taparía toda la web del
   * cliente.
   *
   * `scroll` espera a que se baje una pantalla: el panel mide 380px pegado a la
   * derecha y, abierto de entrada, tapa entera la columna derecha del hero. Si
   * la persona ya abrió el chat a mano, no se le vuelve a abrir.
   */
  private maybeAutoOpen(): void {
    const mode = this.boot.autoOpen
    if (!mode) return
    if (mode !== 'true' && window.innerWidth < 900) return
    const key = `vexter:autoopen:${this.boot.tenant}`
    try {
      if (sessionStorage.getItem(key) === 'done') return
    } catch {
      /* sin storage: se abre igual, una vez por carga */
    }
    const abrir = () => {
      try {
        sessionStorage.setItem(key, 'done')
      } catch {
        /* no pasa nada */
      }
      if (!this.aperturaAvisada) this.toggle(true)
    }

    if (mode !== 'scroll') {
      window.setTimeout(abrir, 1400)
      return
    }
    const onScroll = () => {
      if (window.scrollY < window.innerHeight) return
      window.removeEventListener('scroll', onScroll)
      abrir()
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    // Si recargó ya scrolleado, no hace falta esperar a que se mueva.
    onScroll()
  }

  /**
   * API para la página anfitriona: `window.VexterChat.ask('...')` y los
   * atributos `[data-vexter-ask]` / `[data-vexter-open]` en cualquier botón.
   * Es lo que le da al chat protagonismo DENTRO del contenido, no solo en la
   * esquina.
   */
  private exposeApi(): void {
    const api = {
      open: () => this.openChat(),
      close: () => { if (this.config) this.toggle(false) },
      ask: (text: string) => this.ask(text),
      reset: () => { if (this.config) this.reset() },
    }
    ;(window as unknown as { VexterChat?: typeof api }).VexterChat = api

    document.addEventListener('click', (e) => {
      const el = (e.target as HTMLElement | null)?.closest<HTMLElement>(
        '[data-vexter-ask], [data-vexter-open]',
      )
      if (!el) return
      e.preventDefault()
      const q = el.getAttribute('data-vexter-ask')
      if (q) this.ask(q)
      else this.openChat()
    })
  }

  /** Abre el panel y manda un mensaje de una. Para los botones de la página. */
  ask(text: string): void {
    // Sin config todavia no hay panel ni a donde enviar: se anota y sale.
    if (!this.config) {
      this.pending = text
      // Si ya sabemos que la config no va a llegar, al menos abrimos y lo
      // decimos. Un CTA que no hace NADA es lo peor que puede pasar acá.
      if (this.caido) this.renderCaido()
      return
    }
    this.toggle(true)
    // En modo degradado no hay a donde mandar: el panel ya explica el problema.
    if (!this.degradado) void this.send(text)
  }

  /** Abrir a secas, tolerando que el widget todavia este cargando. */
  private openChat(): void {
    if (!this.config) {
      this.pending ??= ''
      if (this.caido) this.renderCaido()
      return
    }
    this.toggle(true)
  }

  /** Sugerencias clickeables: la persona no tiene que pensar qué escribir. */
  private renderChips(): void {
    const cfg = this.config!
    this.chips.innerHTML = ''
    for (const s of cfg.suggestions) {
      const b = document.createElement('button')
      b.className = 'chip'
      b.type = 'button'
      b.textContent = s
      b.addEventListener('click', () => void this.send(s))
      this.chips.appendChild(b)
    }
  }

  private toggle(force?: boolean): void {
    this.open = force ?? !this.open
    this.panel.dataset.open = String(this.open)
    // En el host para que el CSS de celular pueda pasar a pantalla completa.
    this.host.dataset.open = String(this.open)
    if (this.open) this.avisarApertura()
    // El anzuelo ya cumplió su función: al abrir, se va.
    if (this.open && this.teaser) this.dismissTeaser()
    // Minimizar con la pregunta abierta la dejaría esperando una respuesta que
    // nadie va a dar. Se cancela sola.
    if (!this.open) this.askReset(false)
    if (this.open) this.input.focus()
    // Solo se pregunta con el panel ABIERTO: si esta cerrado no hay donde
    // pintar nada, y preguntar seria gastar por gastar.
    if (this.open) this.escuchar()
    else this.dejarDeEscuchar()
  }

  /**
   * Avisa que alguien ABRIO el chat.
   *
   * Sin esto solo se sabe de la gente que llega a escribir un mensaje (recien
   * ahi nace la fila en `conversations`), y no se puede distinguir "nadie vio
   * el chat" de "lo vieron y no se animaron" — que es exactamente la pregunta
   * que dejo abierta el anuncio de Instagram.
   *
   * Va contra `window.va`, la cola de Vercel Web Analytics que ya vive en la
   * pagina anfitriona. El widget corre en el mismo window que el sitio (es un
   * <script> comun, no un iframe), asi que la ve directo; que el JS venga de
   * otro origen no cambia nada. Si el sitio no tiene analytics — las 3 demos —
   * `va` no existe y no pasa absolutamente nada. Envuelto en try/catch porque
   * bajo ninguna circunstancia una metrica puede impedir que el chat abra.
   */
  private avisarApertura(): void {
    if (this.aperturaAvisada) return
    this.aperturaAvisada = true
    try {
      const va = (window as unknown as { va?: (...args: unknown[]) => void }).va
      va?.('event', {
        name: 'widget_abierto',
        data: { tenant: this.boot.tenant, origen: this.origen ?? 'directo' },
      })
    } catch {
      /* la analitica nunca rompe el chat */
    }
  }

  /** Muestra u oculta la pregunta de "¿seguro?" del reinicio. */
  private askReset(show: boolean): void {
    this.confirm.hidden = !show
    if (show) this.confirm.querySelector<HTMLButtonElement>('.confirm__no')!.focus()
  }

  /**
   * Arranca de cero: id de sesión nuevo, panel limpio, saludo y sugerencias
   * como en la primera visita.
   *
   * Es solo del lado del cliente. El core no borra nada: la conversación vieja
   * queda en la base, que es lo que querés para leerla después. Simplemente
   * nunca más se la pide, porque el id cambió.
   */
  reset(): void {
    if (this.busy) return

    this.sessionId = newSessionId(this.boot.tenant)
    this.askReset(false)
    // La charla vieja ya no existe para el widget: la marca de lo visto era de
    // ESA conversacion y aplicarla a la nueva no significaria nada.
    this.dejarDeEscuchar()
    this.ultimoVisto = ''

    this.log.innerHTML = ''
    this.input.value = ''
    this.input.style.height = 'auto'

    this.addMessage('assistant', this.config!.greeting)
    this.renderChips()
    this.input.focus()
  }

  /**
   * Empieza a preguntar si alguien del negocio contesto.
   *
   * No arranca si no hay charla (`ultimoVisto` vacio) ni si ya hay una escucha
   * andando: `toggle` puede llamarse muchas veces y no queremos N intervalos
   * preguntando en paralelo.
   */
  private escuchar(): void {
    if (this.escucha !== null || !this.ultimoVisto) return
    this.enVano = 0
    this.escucha = window.setInterval(() => void this.mirarSiContestaron(), ESCUCHA_MS)
  }

  private dejarDeEscuchar(): void {
    if (this.escucha === null) return
    clearInterval(this.escucha)
    this.escucha = null
  }

  /**
   * Una vuelta: ¿hay algo escrito por una persona desde la ultima vez?
   *
   * EL CORE DEVUELVE SOLO LO DE HUMANOS. Lo del bot el widget ya lo pinto al
   * recibirlo, asi que si volviera por aca se veria dos veces.
   *
   * POR QUE CORTA SOLA. Una pestaña olvidada abierta toda la tarde preguntaria
   * cada 6 segundos para siempre, y eso es carga sobre la base por nada. A las
   * `EN_VANO_MAX` vueltas sin novedad deja de preguntar. Mandar otro mensaje o
   * volver a abrir el panel la vuelve a encender.
   *
   * Un error de red NO apaga la escucha: el wifi se cae y vuelve, y apagarla
   * dejaria a la persona esperando una respuesta que ya llego. Un error del
   * SERVIDOR si la apaga, porque ahi insistir no va a cambiar nada.
   */
  private async mirarSiContestaron(): Promise<void> {
    // Mientras el bot esta respondiendo la burbuja esta ocupada: se espera a la
    // proxima vuelta en vez de intercalar mensajes en el medio del stream.
    if (this.busy) return

    try {
      const res = await fetch(
        `${this.boot.apiBase}/v1/mensajes?` +
          new URLSearchParams({
            tenant: this.boot.tenant,
            sessionId: this.sessionId,
            desde: this.ultimoVisto,
          }),
      )
      if (!res.ok) {
        this.dejarDeEscuchar()
        return
      }

      const { mensajes } = (await res.json()) as {
        mensajes: { content: string; creado: string }[]
      }

      if (!mensajes.length) {
        if (++this.enVano >= EN_VANO_MAX) this.dejarDeEscuchar()
        return
      }

      this.enVano = 0
      for (const m of mensajes) {
        this.addMessage('assistant', m.content)
        // La marca avanza mensaje por mensaje y no a `now()`: si uno llegara
        // entre la consulta y esta linea, con `now()` se perderia para siempre.
        this.ultimoVisto = m.creado
      }
    } catch {
      /* corte de red: se reintenta en la proxima vuelta */
    }
  }

  private addMessage(role: 'user' | 'assistant' | 'error', text: string): HTMLDivElement {
    const el = document.createElement('div')
    el.className = 'msg'
    el.dataset.role = role
    el.textContent = text
    this.log.appendChild(el)
    this.log.scrollTop = this.log.scrollHeight
    return el
  }

  private async send(raw: string): Promise<void> {
    const message = raw.trim()
    if (!message || this.busy) return

    this.busy = true
    this.sendBtn.disabled = true
    this.resetBtn.disabled = true
    this.askReset(false)
    this.input.value = ''
    this.input.style.height = 'auto'
    this.chips.innerHTML = '' // las sugerencias son solo para el primer mensaje

    this.addMessage('user', message)

    // Desde aca hay conversacion, asi que desde aca puede llegar una respuesta
    // humana. La marca se pone UNA vez: despues solo avanza cuando se pinta un
    // mensaje, para no saltearse ninguno.
    if (!this.ultimoVisto) this.ultimoVisto = new Date().toISOString()
    this.escuchar()

    const bubble = this.addMessage('assistant', '')
    bubble.innerHTML = '<span class="dots"><i></i><i></i><i></i></span>'

    try {
      const res = await fetch(`${this.boot.apiBase}/v1/chat`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          tenant: this.boot.tenant,
          sessionId: this.sessionId,
          message,
          origen: this.origen,
        }),
      })

      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as ChatErrorBody | null
        bubble.remove()
        // El core ya manda el mensaje redactado para la persona. Si por lo que
        // sea no vino, hay un texto neutro de respaldo — nunca un stack trace.
        this.addMessage('error', body?.message ?? 'No pude responder. Probá de nuevo en un momento.')
        return
      }

      await this.stream(res, bubble)
    } catch {
      bubble.remove()
      this.addMessage('error', 'Se cortó la conexión. Revisá tu internet y probá de nuevo.')
    } finally {
      this.busy = false
      this.sendBtn.disabled = false
      this.resetBtn.disabled = false
      this.input.focus()
    }
  }

  /** Lee el stream de texto y lo va pintando. Por eso parece que escribe. */
  private async stream(res: Response, bubble: HTMLDivElement): Promise<void> {
    const reader = res.body?.getReader()
    if (!reader) {
      bubble.textContent = await res.text()
      return
    }

    const decoder = new TextDecoder()
    let text = ''
    let first = true

    for (;;) {
      const { done, value } = await reader.read()
      if (done) break

      if (first) {
        bubble.textContent = '' // saca los puntitos recién cuando llega algo
        first = false
      }

      text += decoder.decode(value, { stream: true })
      bubble.textContent = text
      this.log.scrollTop = this.log.scrollHeight
    }

    // Si el modelo falló, el stream llega vacío (el error queda en el log del
    // core). Sin esto, la persona ve una burbuja en blanco y no entiende nada.
    if (!text.trim()) {
      bubble.remove()
      this.addMessage('error', 'No pude responder. Probá de nuevo en un momento.')
    }
  }
}

/** El texto del tenant se inyecta como HTML: hay que escaparlo sí o sí. */
function escapeHtml(s: string): string {
  const d = document.createElement('div')
  d.textContent = s
  return d.innerHTML
}

/* ──────────────────────────── arranque ─────────────────────────────── */

if (boot) {
  const start = () => void new VexterChat(boot).init()
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true })
  } else {
    start()
  }
}
