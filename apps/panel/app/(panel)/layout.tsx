import Link from 'next/link'
import { redirect } from 'next/navigation'
import { clienteDeServidor } from '@/lib/supabase/servidor'
import { salir } from './acciones'

/**
 * EL LAYOUT PROTEGIDO. Acá está la verificación de verdad.
 *
 * `proxy.ts` ya redirigió al login si no había cookie de sesión, pero eso es un
 * chequeo OPTIMISTA y no alcanza: corre sobre la cookie, no valida nada. Este
 * `getUser()` sí le pregunta a Supabase Auth si el token es válido.
 *
 * Por qué `getUser()` y NO `getSession()`: `getSession()` lee la cookie y la
 * cree. En el servidor eso es confiar en algo que el cliente puede escribir.
 * `getUser()` verifica contra Supabase. Es LA confusión clásica de @supabase/ssr
 * y la que convierte un panel en un colador.
 *
 * Lo que este layout NO hace es filtrar por tenant: de eso se encarga row level
 * security en la base, porque el JWT del usuario viaja en cada consulta
 * (decisión Y).
 */
export default async function LayoutDelPanel({ children }: LayoutProps<'/'>) {
  const supabase = await clienteDeServidor()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect('/login')

  return (
    <div className="flex min-h-dvh">
      {/* El sidebar son DOS ítems, y es a propósito: si crece a seis, el panel
          deja de tener un home. Las métricas van en la ficha del tenant y la
          configuración adentro del tenant. */}
      <aside className="border-line flex w-56 shrink-0 flex-col border-r p-4">
        <p className="text-muted text-xs tracking-[0.2em]">VEXTER</p>

        <nav className="mt-6 flex flex-col gap-1">
          <Link href="/bandeja" className="hover:bg-line/50 rounded px-3 py-2 text-sm">
            Bandeja
          </Link>
          <Link href="/perfil" className="hover:bg-line/50 rounded px-3 py-2 text-sm">
            Perfil
          </Link>
        </nav>

        <div className="mt-auto pt-6">
          <p className="text-muted truncate text-xs" title={user.email ?? ''}>
            {user.email}
          </p>
          <form action={salir}>
            <button type="submit" className="text-muted mt-1 text-xs underline hover:no-underline">
              Salir
            </button>
          </form>
        </div>
      </aside>

      <main className="min-w-0 flex-1">{children}</main>
    </div>
  )
}
