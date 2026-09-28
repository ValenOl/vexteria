import { redirect } from 'next/navigation'
import { clienteDeServidor } from '@/lib/supabase/servidor'
import { jwksDelProyecto } from '@/lib/supabase/claves'
import { completarBienvenida } from './acciones'

const MENSAJES: Record<string, string> = {
  nombre: 'Poné tu nombre.',
  clave: 'La contraseña tiene que tener al menos 10 caracteres.',
  no: 'No se pudo guardar. Probá de nuevo.',
}

/**
 * La primera entrada: nombre y contraseña. El proxy manda acá a todo el que
 * tenga `pendiente_bienvenida` en el token, y no lo deja ir a otro lado hasta
 * completarlo. Ver `acciones.ts` para el porqué.
 */
export default async function Bienvenida({ searchParams }: PageProps<'/bienvenida'>) {
  const supabase = await clienteDeServidor()
  const { data } = await supabase.auth.getClaims(undefined, {
    jwks: (await jwksDelProyecto()) ?? undefined,
  })
  if (!data?.claims?.sub) redirect('/login')

  const metadata = data.claims.user_metadata as { pendiente_bienvenida?: unknown } | undefined
  if (metadata?.pendiente_bienvenida !== true) redirect('/bandeja')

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

          <button type="submit" className="bg-accent mt-2 rounded px-3 py-2 text-white hover:opacity-90">
            Entrar al panel
          </button>
        </form>
      </div>
    </main>
  )
}
