import Link from 'next/link'
import { redirect } from 'next/navigation'
import { clienteDeServidor } from '@/lib/supabase/servidor'
import { jwksDelProyecto } from '@/lib/supabase/claves'
import { salir } from './acciones'

/**
 * EL LAYOUT PROTEGIDO. Acá está la verificación de verdad.
 *
 * `proxy.ts` ya redirigió al login si el token no verificaba, pero ese chequeo
 * corre antes del render y no decide permisos. Acá se verifica de nuevo, pegado
 * a los datos, que es donde tiene que estar.
 *
 * POR QUÉ `getClaims()` Y NO `getUser()` (2026-09-25, cambio de rendimiento).
 * Esta era la SEGUNDA llamada de red por request, escondida adentro del
 * "application-code" de las mediciones: el proxy pagaba una y este layout otra.
 * `getClaims()` verifica la firma del JWT localmente con la clave asimétrica del
 * proyecto, así que sigue siendo verificación real y cuesta cero red.
 *
 * ⚠️ LO QUE NO HAY QUE HACER ES `getSession()`, que lee la cookie y la cree. En
 * el servidor eso es confiar en algo que el cliente puede escribir, y es LA
 * confusión clásica de @supabase/ssr, la que convierte un panel en un colador.
 * `getClaims()` no tiene ese problema: si la firma no cierra, no pasa.
 *
 * El email sale del JWT, no de una consulta: viaja firmado adentro del token.
 *
 * Lo que este layout NO hace es filtrar por tenant: de eso se encarga row level
 * security en la base, porque el JWT del usuario viaja en cada consulta
 * (decisión Y).
 */
export default async function LayoutDelPanel({ children }: LayoutProps<'/'>) {
  const supabase = await clienteDeServidor()
  const { data } = await supabase.auth.getClaims(undefined, {
    jwks: (await jwksDelProyecto()) ?? undefined,
  })

  if (!data?.claims?.sub) redirect('/login')

  const email = typeof data.claims.email === 'string' ? data.claims.email : ''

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
          <p className="text-muted truncate text-xs" title={email}>
            {email}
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
