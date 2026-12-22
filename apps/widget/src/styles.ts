/**
 * Estilos del widget.
 *
 * Viven adentro del Shadow DOM, así que no pueden pisar nada del sitio del
 * cliente ni ser pisados por él. Por eso los selectores son cortos: acá adentro
 * `.bubble` no colisiona con ninguna otra `.bubble` del planeta.
 *
 * Todo lo que dependa del tenant sale de variables CSS, que se inyectan una vez
 * al cargar la config.
 */
export const css = `
:host {
  --accent: #4f46e5;
  --bg: #ffffff;
  --fg: #1a1a1a;
  --muted: #6b7280;
  --border: #e5e7eb;
  --radius: 16px;
  all: initial;
  display: block;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
}

@media (prefers-color-scheme: dark) {
  :host {
    --bg: #1c1c1e;
    --fg: #f5f5f7;
    --muted: #9ca3af;
    --border: #38383a;
  }
}

* { box-sizing: border-box; margin: 0; padding: 0; }

.root {
  position: fixed;
  bottom: 20px;
  right: 20px;
  z-index: 2147483000;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 12px;
  /* CRÍTICO: el panel cerrado sigue ocupando su alto en el layout, así que
     .root es una caja de ~380x660 pegada a la derecha. Sin esto, esa caja
     invisible se traga los clics del sitio anfitrión (menú, botones) que
     queden debajo. Solo los hijos que importan reciben eventos. */
  pointer-events: none;
}
/* El launcher y el anzuelo siempre reciben clics. El panel se rige por su
   propia regla: none cerrado, auto cuando abre. */
.launcher,
.teaser { pointer-events: auto; }

/* ── Botón flotante ───────────────────────────────────────────── */
.launcher {
  width: 56px; height: 56px;
  border-radius: 50%;
  border: none;
  background: var(--accent);
  color: #fff;
  cursor: pointer;
  display: grid;
  place-items: center;
  box-shadow: 0 4px 16px rgba(0,0,0,.24);
  transition: transform .18s ease, box-shadow .18s ease;
}
.launcher:hover { transform: scale(1.06); box-shadow: 0 6px 20px rgba(0,0,0,.3); }
.launcher:focus-visible { outline: 3px solid var(--accent); outline-offset: 3px; }
.launcher svg { width: 26px; height: 26px; }

/* ── Anzuelo: burbuja que cuelga sobre el botón ──────────────────────── */
.teaser {
  position: relative;
  max-width: 250px;
  background: var(--bg);
  color: var(--fg);
  border: 1px solid var(--border);
  border-radius: 14px;
  padding: 11px 14px;
  font-size: 13.5px;
  line-height: 1.45;
  box-shadow: 0 8px 28px rgba(0,0,0,.16);
  cursor: pointer;
  animation: teaser-in .28s ease both;
}
.teaser:hover { border-color: var(--accent); }
.teaser__x {
  position: absolute;
  top: -8px;
  right: -8px;
  width: 20px; height: 20px;
  border-radius: 50%;
  border: none;
  background: var(--fg);
  color: var(--bg);
  cursor: pointer;
  display: grid;
  place-items: center;
}
.teaser__x svg { width: 11px; height: 11px; }
@keyframes teaser-in { from { opacity: 0; transform: translateY(6px); } }
/* Con el dedo, una ✕ de 20px es imposible de acertar. La caja crece, el
   circulito de color se queda igual. */
@media (pointer: coarse) {
  .teaser__x { width: 26px; height: 26px; top: -11px; right: -7px; }
  .teaser__x svg { width: 12px; height: 12px; }
}

/* ── Panel ────────────────────────────────────────────────────── */
.panel {
  width: min(380px, calc(100vw - 32px));
  height: min(560px, calc(100dvh - 120px));
  background: var(--bg);
  color: var(--fg);
  border-radius: var(--radius);
  border: 1px solid var(--border);
  box-shadow: 0 12px 40px rgba(0,0,0,.18);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  opacity: 0;
  transform: translateY(12px) scale(.97);
  transition: opacity .18s ease, transform .18s ease;
  pointer-events: none;
}
.panel[data-open="true"] { opacity: 1; transform: none; pointer-events: auto; }

.header {
  padding: 14px 16px;
  background: var(--accent);
  color: #fff;
  display: flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
}
.title { font-size: 15px; font-weight: 600; line-height: 1.3; }
.badge {
  font-size: 10px; font-weight: 700; letter-spacing: .04em;
  padding: 3px 7px; border-radius: 5px;
  background: rgba(255,255,255,.22);
  text-transform: uppercase;
}
.actions { margin-left: auto; display: flex; gap: 2px; }
.hbtn {
  background: none; border: none; color: #fff;
  cursor: pointer; padding: 4px; border-radius: 6px;
  display: grid; place-items: center;
}
.hbtn:hover { background: rgba(255,255,255,.18); }
.hbtn:focus-visible { outline: 2px solid #fff; outline-offset: 1px; }
/* Reiniciar mientras el bot está escribiendo dejaría el stream pintando en un
   log que ya no existe. Se apaga hasta que termine. */
.hbtn:disabled { opacity: .45; cursor: not-allowed; background: none; }
.hbtn svg { width: 18px; height: 18px; }
/* Reiniciar es la acción secundaria: se ve, pero no compite con minimizar. */
.reset svg { width: 16px; height: 16px; }

/* ── "¿Seguro que querés empezar de cero?" ─────────────────────────── */
.confirm {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding: 11px 16px;
  border-top: 1px solid var(--border);
  background: color-mix(in srgb, var(--fg) 5%, transparent);
  font-size: 12.5px;
  line-height: 1.4;
  flex-shrink: 0;
}
.confirm[hidden] { display: none; }
.confirm > span { flex: 1 1 100%; color: var(--muted); }
.confirm button {
  font-family: inherit;
  font-size: 12.5px;
  padding: 6px 11px;
  border-radius: 8px;
  cursor: pointer;
  border: 1px solid var(--border);
  background: transparent;
  color: var(--fg);
}
.confirm__si { border-color: var(--accent); color: var(--accent); font-weight: 600; }
.confirm button:hover { border-color: var(--accent); }

.log {
  flex: 1;
  overflow-y: auto;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  scroll-behavior: smooth;
}

.msg {
  max-width: 82%;
  padding: 10px 13px;
  border-radius: 14px;
  font-size: 14px;
  line-height: 1.5;
  white-space: pre-wrap;
  word-wrap: break-word;
}
.msg[data-role="user"] {
  align-self: flex-end;
  /* Directo a --accent, sin indirección: una custom property se resuelve
     DONDE SE DECLARA, así que un alias definido en :host se queda con el
     valor por defecto y nunca ve el override del tenant. */
  background: var(--accent);
  color: #fff;
  border-bottom-right-radius: 4px;
}
.msg[data-role="assistant"] {
  align-self: flex-start;
  background: color-mix(in srgb, var(--fg) 7%, transparent);
  border-bottom-left-radius: 4px;
}
.msg[data-role="error"] {
  align-self: center;
  background: color-mix(in srgb, #dc2626 12%, transparent);
  color: #dc2626;
  font-size: 13px;
  text-align: center;
  max-width: 100%;
}

/* Tres puntitos mientras piensa */
.dots { display: inline-flex; gap: 4px; align-items: center; height: 18px; }
.dots i {
  width: 6px; height: 6px; border-radius: 50%;
  background: var(--muted);
  animation: blink 1.3s infinite;
}
.dots i:nth-child(2) { animation-delay: .18s; }
.dots i:nth-child(3) { animation-delay: .36s; }
@keyframes blink { 0%,60%,100% { opacity:.25 } 30% { opacity:1 } }

.chips { display: flex; flex-wrap: wrap; gap: 7px; padding: 0 16px 12px; }
.chip {
  font-size: 12.5px;
  padding: 7px 11px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: transparent;
  color: var(--fg);
  cursor: pointer;
  font-family: inherit;
}
.chip:hover { border-color: var(--accent); color: var(--accent); }

.form {
  display: flex;
  gap: 8px;
  padding: 12px;
  border-top: 1px solid var(--border);
  flex-shrink: 0;
}
.input {
  flex: 1;
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 10px 12px;
  font-size: 14px;
  font-family: inherit;
  background: transparent;
  color: var(--fg);
  resize: none;
  max-height: 96px;
  line-height: 1.4;
}
.input:focus { outline: none; border-color: var(--accent); }
/* CRITICO, y no se ve en desktop: Safari (o sea CUALQUIER navegador de iOS,
   Chrome incluido: Apple obliga a todos a usar WebKit) hace zoom automatico al
   enfocar un campo con font-size < 16px. Ese zoom desalinea el viewport visual
   del de layout, y como .root es position: fixed, el panel queda anclado fuera
   de la pantalla: hay que arrastrarlo con el dedo y se corta del lado derecho.
   16px es el minimo exacto que lo evita. No bajar de aca. */
@media (pointer: coarse) {
  .input { font-size: 16px; }
}
.send {
  border: none;
  background: var(--accent);
  color: #fff;
  border-radius: 10px;
  width: 40px;
  cursor: pointer;
  display: grid;
  place-items: center;
  flex-shrink: 0;
}
.send:disabled { opacity: .4; cursor: not-allowed; }
.send svg { width: 18px; height: 18px; }

.foot {
  font-size: 10.5px;
  color: var(--muted);
  text-align: center;
  padding: 0 0 9px;
}
.foot a { color: inherit; }

/* En celular el chat va a pantalla completa. Un panel al 70% obligaba a
   apuntar fino con el dedo y dejaba media conversacion fuera de la vista.
   --vvh y --vvtop los escribe el widget desde window.visualViewport: es la
   UNICA API que sabe cuanto espacio deja el teclado. Sin ellas, dvh mide la
   ventana como si el teclado no existiera y el chat queda tapado. */
@media (max-width: 480px) {
  .root {
    inset: 0;
    height: var(--vvh, 100dvh);
    transform: translateY(var(--vvtop, 0px));
    padding: 12px;
    align-items: stretch;
  }
  .panel {
    width: 100%;
    height: auto;
    flex: 1;
    min-height: 0;
  }
  .launcher { align-self: flex-end; flex-shrink: 0; }
  /* Abierto, el chat es TODA la pantalla visible. Antes el boton flotante
     (56px), el margen y el hueco seguian ocupando lugar abajo: con el teclado
     arriba le quedaban ~250px al panel y el input se perdia. Para cerrar esta
     el boton de minimizar del encabezado. */
  :host([data-open="true"]) .root { padding: 0; gap: 0; }
  :host([data-open="true"]) .launcher,
  :host([data-open="true"]) .teaser { display: none; }
  :host([data-open="true"]) .panel {
    border-radius: 0;
    border: 0;
    box-shadow: none;
    transform: none;
  }
  /* Mientras escribe (teclado arriba), fuera lo que no sirve para escribir. */
  :host([data-kb="true"]) .chips,
  :host([data-kb="true"]) .foot { display: none; }
  :host([data-kb="true"]) .header { padding: 10px 14px; }
  .log { min-height: 0; overscroll-behavior: contain; }
  /* El anzuelo TAMBIEN va en celular. Estaba en display:none y por eso el chat
     era un botoncito mudo justo para el 100% del trafico que llega de
     Instagram. Se lo ancla a la derecha (si no, el align-items: stretch del
     .root se lo lleva a todo el ancho) y se le pone un techo relativo para que
     en pantallas de 320px siga entrando con margen. */
  .teaser {
    align-self: flex-end;
    max-width: min(250px, calc(100vw - 88px));
    flex-shrink: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .panel, .launcher { transition: none; }
  .dots i { animation: none; opacity: .6; }
}
`
