import Link from 'next/link'
import { registrarse } from './acciones'

const MENSAJES: Record<string, string> = {
  faltan: 'Completá el mail y la contraseña.',
  clave: 'La contraseña tiene que tener al menos 10 caracteres.',
  no: 'No pudimos crear la cuenta. Tiene que ser con el mismo mail al que te invitaron, y la invitación dura 7 días.',
}

export default async function Registro({ searchParams }: PageProps<'/registro'>) {
  /* En Next 16 `searchParams` es una promesa. */
  const { error, ok } = await searchParams
  const mensaje = typeof error === 'string' ? MENSAJES[error] : undefined

  return (
    <main className="flex min-h-dvh items-center justify-center p-6">
      <div className="w-full max-w-sm">
        <p className="text-muted text-xs tracking-[0.2em]">VEXTER</p>

        {ok ? (
          <>
            <h1 className="mt-2 text-2xl">Revisá tu mail</h1>
            <p className="text-muted mt-3 text-sm">
              Te mandamos un mensaje para confirmar tu cuenta. Cuando lo confirmes, entrás con tu
              mail y tu contraseña y ya ves el negocio al que te invitaron.
            </p>
            <p className="text-muted mt-3 text-xs">
              Si no aparece en unos minutos, mirá en spam.
            </p>
            <Link href="/login" className="mt-8 inline-block text-sm underline">
              Ir a entrar
            </Link>
          </>
        ) : (
          <>
            <h1 className="mt-2 text-2xl">Creá tu cuenta</h1>
            <p className="text-muted mt-1 text-sm">
              Sólo para quien recibió una invitación. Usá el mismo mail al que te invitaron.
            </p>

            <form action={registrarse} className="mt-8 flex flex-col gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="text-sm">Tu nombre</span>
                <input
                  type="text"
                  name="nombre"
                  maxLength={80}
                  autoComplete="name"
                  autoFocus
                  className="border-line focus:border-accent rounded border px-3 py-2 outline-none"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-sm">Mail</span>
                <input
                  type="email"
                  name="email"
                  required
                  autoComplete="email"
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

              <button
                type="submit"
                className="bg-accent mt-2 rounded px-3 py-2 text-white hover:opacity-90"
              >
                Crear cuenta
              </button>
            </form>

            <p className="text-muted mt-6 text-sm">
              ¿Ya tenés cuenta?{' '}
              <Link href="/login" className="text-foreground underline">
                Entrá
              </Link>
            </p>
          </>
        )}
      </div>
    </main>
  )
}
