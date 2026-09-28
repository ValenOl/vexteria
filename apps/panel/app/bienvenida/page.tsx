import { redirect } from 'next/navigation'
import { clienteDeServidor } from '@/lib/supabase/servidor'
import { jwksDelProyecto } from '@/lib/supabase/claves'
import { BotonEnviar } from '../boton-enviar'
import { completarBienvenida } from './acciones'

const MENSAJES: Record<string, string> = {
  nombre: 'Poné tu nombre.',
  clave: 'La contraseña tiene que tener al menos 10 caracteres.',
  no: 'No se pudo guardar. Probá de nuevo.',
}

/**
 * La primera entrada: nombre y contraseña. Llega acá quien canjea el link de
 * una invitación (/auth/confirmar) con `profiles.bienvenida_pendiente` prendida.
 * Ver `acciones.ts` para el porqué.
 *
 * NO SE FUERZA EN CADA PÁGINA, y es a propósito: costaría una consulta más por
 * request (~210 ms) en todo el panel. No hace falta: quien tiene la marca no
 * tiene contraseña (el trigger la borró), así que la ÚNICA forma de entrar es
 * el link, y el link siempre trae acá. Si alguien la saltea escribiendo otra
 * URL, se queda sin contraseña y sin nombre, y no gana acceso a nada.
 */
export default async function Bienvenida({ searchParams }: PageProps<'/bienvenida'>) {
  const supabase = await clienteDeServidor()
  const { data } = await supabase.auth.getClaims(undefined, {
    jwks: (await jwksDelProyecto()) ?? undefined,
  })
  if (!data?.claims?.sub) redirect('/login')

  const { data: perfil } = await supabase
    .from('profiles')
    .select('bienvenida_pendiente')
    .eq('id', data.claims.sub)
    .maybeSingle()
  if (!perfil?.bienvenida_pendiente) redirect('/bandeja')

  const email = typeof data.claims.email === 'string' ? data.claims.email : ''
  const { error } = await searchParams
  const mensaje = typeof error === 'string' ? MENSAJES[error] : undefined

  return (
    <main className="flex min-h-dvh items-center justify-center p-6">
      <div className="w-full max-w-sm">
        <p className="text-muted text-xs tracking-[0.2em]">VEXTER</p>
        <h1 className="mt-2 text-2xl">Bienvenido</h1>
        <p className="text-muted mt-1 text-sm">
          Antes de entrar: tu nombre, para que tu equipo sepa quién contesta, y una contraseña para
          volver a entrar con <strong className="text-foreground">{email}</strong>.
        </p>

        <form action={completarBienvenida} className="mt-8 flex flex-col gap-4">
          <label className="flex flex-col gap-1.5">
            <span className="text-sm">Tu nombre</span>
            <input
              type="text"
              name="nombre"
              required
              maxLength={80}
              autoComplete="name"
              autoFocus
              className="border-line focus:border-accent rounded border px-3 py-2 outline-none"
            />
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-sm">Contraseña</span>
            <input
              type="password"
              name="password"
              required
              minLength={10}
              autoComplete="new-password"
              placeholder="Mínimo 10 caracteres"
              className="border-line focus:border-accent rounded border px-3 py-2 outline-none"
            />
          </label>

          {mensaje ? (
            <p role="alert" className="text-sm text-red-600">
              {mensaje}
            </p>
          ) : null}

          <div className="mt-2">
            <BotonEnviar texto="Entrar al panel" trabajando="Guardando..." />
          </div>
        </form>
      </div>
    </main>
  )
}
