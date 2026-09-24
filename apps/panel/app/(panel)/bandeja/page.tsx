import { ColumnaHilos } from './columna-hilos'

/** La bandeja sin hilo elegido: la lista a la izquierda y un cartel al lado. */
export default async function Bandeja({ searchParams }: PageProps<'/bandeja'>) {
  const { tenant } = await searchParams
  const tenantSlug = typeof tenant === 'string' ? tenant : undefined

  return (
    <div className="flex h-dvh overflow-hidden">
      <ColumnaHilos tenantSlug={tenantSlug} />
      <div className="text-muted flex flex-1 items-center justify-center p-8 text-sm">
        Elegí una charla de la izquierda.
      </div>
    </div>
  )
}
