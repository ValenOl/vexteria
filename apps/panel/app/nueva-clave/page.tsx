import { redirect } from 'next/navigation'
import { clienteDeServidor } from '@/lib/supabase/servidor'
import { jwksDelProyecto } from '@/lib/supabase/claves'
import { BotonEnviar } from '../boton-enviar'
import { guardarClaveNueva } from './acciones'

const MENSAJES: Record<string, string> = {
  clave: 'La contraseña tiene que tener al menos 10 caracteres.',
  no: 'No se pudo guardar. Probá de nuevo.',
}

/**
 * La contraseña nueva. Se llega desde el link de recuperación, que pasa por
 * /auth/confirmar y deja la sesión abierta: por eso esta página pide sesión.
 */
export default async function NuevaClave({ searchParams }: PageProps<'/nueva-clave'>) {
  const supabase = await clienteDeServidor()
  const { data } = await supabase.auth.getClaims(undefined, {
    jwks: (await jwksDelProyecto()) ?? undefined,
  })
  if (!data?.claims?.sub) redirect('/login')

  const email = typeof data.claims.email === 'string' ? data.claims.email : ''
  const { error } = await searchParams
  const mensaje = typeof error === 'string' ? MENSAJES[error] : undefined

  return (
    <main className="flex min-h-dvh items-center justify-center p-6">
      <div className="w-full max-w-sm">
        <p className="text-muted text-xs tracking-[0.2em]">VEXTER</p>
        <h1 className="mt-2 text-2xl">Tu contraseña nueva</h1>
        <p className="text-muted mt-1 text-sm">
          Para entrar con <strong className="text-foreground">{email}</strong>. Al guardarla se
          cierran las sesiones abiertas en otros dispositivos.
        </p>

        <form action={guardarClaveNueva} className="mt-8 flex flex-col gap-4">
          <label className="flex flex-col gap-1.5">
            <span className="text-sm">Contraseña nueva</span>
            <input
              type="password"
              name="password"
              required
              minLength={10}
              autoComplete="new-password"
              autoFocus
              placeholder="Mínimo 10 caracteres"
              className="border-line focus:border-accent rounded border px-3 py-2 outline-none"
            />
          </label>
          {mensaje ? (
            <p role="alert" className="text-sm text-red-600">
              {mensaje}
            </p>
          ) : null}
          <BotonEnviar texto="Guardar y entrar" trabajando="Guardando..." />
        </form>
      </div>
    </main>
  )
}
