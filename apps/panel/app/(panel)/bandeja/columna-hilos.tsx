import Link from 'next/link'
import { haceCuanto } from '@/lib/fecha'
import { traerHilos, traerTenants } from '@/lib/datos/bandeja'

/**
 * La columna izquierda: los hilos de todos los negocios, más nuevos arriba.
 *
 * Es un componente de SERVIDOR y lo comparten las dos páginas de la bandeja
 * (la vacía y la del hilo elegido). Por qué no un layout: los layouts de App
 * Router NO reciben `searchParams`, y el filtro por tenant vive ahí. Hacerlo
 * cliente sólo para leer la URL sería mandar JavaScript al navegador para algo
 * que el servidor ya sabe.
 */
export async function ColumnaHilos({
  tenantSlug,
  activoId,
}: {
  tenantSlug?: string
  activoId?: string
}) {
  const tenants = await traerTenants()
  const elegido = tenants.find((t) => t.slug === tenantSlug)
  const hilos = await traerHilos(elegido?.id)

  const conFiltro = (slug?: string) => (slug ? `/bandeja?tenant=${slug}` : '/bandeja')

  return (
    <div className="border-line flex w-72 shrink-0 flex-col border-r">
      <div className="border-line border-b p-3">
        <div className="flex flex-wrap gap-1">
          <FiltroChip href={conFiltro()} activo={!elegido}>
            Todos
          </FiltroChip>
          {tenants.map((t) => (
            <FiltroChip key={t.id} href={conFiltro(t.slug)} activo={elegido?.id === t.id}>
              {t.name}
            </FiltroChip>
          ))}
        </div>
      </div>

      <ul className="flex-1 overflow-y-auto">
        {hilos.length === 0 ? (
          <li className="text-muted p-4 text-sm">
            {elegido ? `Todavía no hay charlas de ${elegido.name}.` : 'Todavía no hay charlas.'}
          </li>
        ) : (
          hilos.map((h) => {
            const activo = h.id === activoId
            const href = tenantSlug
              ? `/bandeja/${h.id}?tenant=${tenantSlug}`
              : `/bandeja/${h.id}`

            return (
              <li key={h.id}>
                <Link
                  href={href}
                  className={`border-line block border-b px-3 py-2.5 ${
                    activo ? 'bg-line/60' : 'hover:bg-line/30'
                  }`}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-sm">
                      {/* Sin nombre no es un error: la mayoría de las charlas son
                          de gente que preguntó y se fue sin dejar los datos. */}
                      {h.nombre ?? <span className="text-muted italic">Sin datos</span>}
                    </span>
                    <span className="text-muted shrink-0 text-xs">
                      {haceCuanto(h.ultimoMensaje)}
                    </span>
                  </div>
                  <div className="text-muted mt-0.5 flex items-center gap-1.5 text-xs">
                    <span className="truncate">{h.tenantNombre}</span>
                    {h.canal === 'whatsapp' ? <span>· WhatsApp</span> : null}
                    {h.origen ? <span className="truncate">· {h.origen}</span> : null}
                  </div>
                </Link>
              </li>
            )
          })
        )}
      </ul>
    </div>
  )
}

function FiltroChip({
  href,
  activo,
  children,
}: {
  href: string
  activo: boolean
  children: React.ReactNode
}) {
  return (
    <Link
      href={href}
      className={`rounded-full border px-2.5 py-1 text-xs ${
        activo ? 'border-accent text-accent' : 'border-line text-muted hover:border-muted'
      }`}
    >
      {children}
    </Link>
  )
}
