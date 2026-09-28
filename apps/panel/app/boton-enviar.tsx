'use client'

import { useFormStatus } from 'react-dom'

/**
 * El botón de un formulario con Server Action que se DESHABILITA mientras la
 * acción corre.
 *
 * No es cosmética. El 2026-09-28 el botón "Entrar" de /auth/confirmar tardó
 * 1,5 s, se tocó varias veces, y Next ENCOLÓ cada clic: el primero canjeó el
 * link y los otros llegaron después con el link ya gastado (403), rebotando
 * entre /login y /bandeja. Con un token de un solo uso, un segundo envío
 * siempre es un error.
 */
export function BotonEnviar({ texto, trabajando }: { texto: string; trabajando: string }) {
  const { pending } = useFormStatus()
  return (
    <button
      type="submit"
      disabled={pending}
      className="bg-accent w-full rounded px-3 py-2 text-white hover:opacity-90 disabled:opacity-60"
    >
      {pending ? trabajando : texto}
    </button>
  )
}
