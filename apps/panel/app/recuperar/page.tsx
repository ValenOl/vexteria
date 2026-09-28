import Link from 'next/link'
import { BotonEnviar } from '../boton-enviar'
import { pedirRecuperacion } from './acciones'

/** "¿Olvidaste tu contraseña?". Se abre sin sesión (ver `proxy.ts`). */
export default async function Recuperar({ searchParams }: PageProps<'/recuperar'>) {
  const { enviado, error } = await searchParams

  return (
    <main className="flex min-h-dvh items-center justify-center p-6">
      <div className="w-full max-w-sm">
        <p className="text-muted text-xs tracking-[0.2em]">VEXTER</p>

        {enviado ? (
          <>
            <h1 className="mt-2 text-2xl">Revisá tu mail</h1>
            <p className="text-muted mt-3 text-sm">
              Si ese mail tiene una cuenta, te llegó un link para poner una contraseña nueva. Dura 1
              hora. Si no aparece en unos minutos, mirá en spam.
            </p>
          </>
        ) : (
          <>
            <h1 className="mt-2 text-2xl">¿Olvidaste tu contraseña?</h1>
            <p className="text-muted mt-1 text-sm">
              Poné tu mail y te mandamos un link para elegir una nueva.
            </p>
            <form action={pedirRecuperacion} className="mt-8 flex flex-col gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="text-sm">Mail</span>
                <input
                  type="email"
                  name="email"
                  required
                  autoComplete="email"
                  autoFocus
                  className="border-line focus:border-accent rounded border px-3 py-2 outline-none"
                />
              </label>
              {error ? (
                <p role="alert" className="text-sm text-red-600">
                  Ese mail no parece válido.
                </p>
              ) : null}
              <BotonEnviar texto="Mandarme el link" trabajando="Mandando..." />
            </form>
          </>
        )}

        <Link href="/login" className="mt-8 inline-block text-sm underline">
          Volver a entrar
        </Link>
      </div>
    </main>
  )
}
