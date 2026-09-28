import Link from 'next/link'
import { entrar } from './acciones'

const MENSAJES: Record<string, string> = {
  faltan: 'Completá el mail y la contraseña.',
  credenciales: 'El mail y la contraseña no coinciden.',
  link: 'El link del mail venció o ya se usó. Pedile a quien te invitó que te lo reenvíe.',
}

export default async function Login({ searchParams }: PageProps<'/login'>) {
  /* En Next 16 `searchParams` es una promesa. */
  const { error } = await searchParams
  const mensaje = typeof error === 'string' ? MENSAJES[error] : undefined

  return (
    <main className="flex min-h-dvh items-center justify-center p-6">
      <div className="w-full max-w-sm">
        <p className="text-muted text-xs tracking-[0.2em]">VEXTER</p>
        <h1 className="mt-2 text-2xl">Entrá a tu panel</h1>
        <p className="text-muted mt-1 text-sm">Las conversaciones de tu negocio, en un solo lugar.</p>

        <form action={entrar} className="mt-8 flex flex-col gap-4">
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

          <label className="flex flex-col gap-1.5">
            <span className="text-sm">Contraseña</span>
            <input
              type="password"
              name="password"
              required
              autoComplete="current-password"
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
            Entrar
          </button>
        </form>

        <p className="mt-6 text-sm">
          <Link href="/recuperar" className="underline">
            ¿Olvidaste tu contraseña?
          </Link>
        </p>
        <p className="text-muted mt-2 text-sm">
          ¿Te invitaron? Entrá con el link que te llegó por mail.
        </p>
      </div>
    </main>
  )
}
