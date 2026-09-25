'use client'

import { useRef, useState, useTransition } from 'react'
import { responder } from './acciones'

/**
 * LA CAJA PARA RESPONDER. Es el paso 6 del panel.
 *
 * POR QUÉ ES UN COMPONENTE CLIENTE, siendo que casi todo el panel es de
 * servidor: necesita estado mientras manda (deshabilitar el botón para que no
 * se mande dos veces), mostrar el error sin perder lo escrito, y Enter para
 * mandar. Un form de servidor pelado perdería el texto ante un error, y perder
 * lo que alguien escribió es exactamente lo que no se puede hacer.
 *
 * ⚠️ EL AVISO DE ABAJO NO ES DECORACIÓN. Hoy el widget NO tiene forma de
 * recibir esto: sólo habla con el core cuando el cliente manda algo, no hay
 * polling ni SSE. O sea que lo que escribís queda en el hilo y el bot se calla,
 * pero al cliente hay que contestarle por el teléfono o el mail de la ficha.
 * Sacar ese cartel antes de construir la entrega sería mentirle al que usa el
 * panel, y el que usa el panel toma decisiones con eso.
 */
export function CajaRespuesta({ conversacionId }: { conversacionId: string }) {
  const [error, setError] = useState<string | null>(null)
  const [enviando, empezar] = useTransition()
  const caja = useRef<HTMLTextAreaElement>(null)

  function mandar() {
    const texto = caja.current?.value ?? ''
    if (!texto.trim() || enviando) return

    setError(null)
    empezar(async () => {
      const r = await responder(conversacionId, texto)
      if (r.ok) {
        /* Se limpia SÓLO si salió bien. Si falló, el texto se queda donde
           estaba: que alguien pierda lo que escribió por un error de red es
           peor que el error mismo. */
        if (caja.current) caja.current.value = ''
      } else {
        setError(r.error)
      }
    })
  }

  return (
    <footer className="border-line border-t px-5 py-3">
      {error ? (
        <p role="alert" className="text-accent mb-2 text-xs">
          {error}
        </p>
      ) : null}

      <div className="flex items-end gap-2">
        <textarea
          ref={caja}
          rows={2}
          disabled={enviando}
          placeholder="Escribí tu respuesta..."
          aria-label="Tu respuesta"
          onKeyDown={(e) => {
            /* Enter manda, Shift+Enter hace salto de línea. Es lo que espera
               cualquiera que haya usado un chat en su vida. */
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              mandar()
            }
          }}
          className="border-line focus:border-muted min-w-0 flex-1 resize-none rounded border bg-transparent px-3 py-2 text-sm outline-none disabled:opacity-50"
        />
        <button
          type="button"
          onClick={mandar}
          disabled={enviando}
          className="border-accent text-accent hover:bg-accent shrink-0 rounded border px-4 py-2 text-sm hover:text-white disabled:opacity-50 disabled:hover:bg-transparent"
        >
          {enviando ? 'Mandando...' : 'Responder'}
        </button>
      </div>

      <p className="text-muted mt-2 text-xs">
        Al responder, el hilo queda tomado por vos y el bot deja de contestar.{' '}
        <strong className="text-foreground">
          El cliente todavía no recibe esto en el chat
        </strong>
        : contactalo por el teléfono o el mail de la ficha.
      </p>
    </footer>
  )
}
