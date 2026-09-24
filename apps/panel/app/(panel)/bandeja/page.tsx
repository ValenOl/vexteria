import { ColumnaHilos } from './columna-hilos'
import { leerEstado } from '@/lib/datos/bandeja'

/** La bandeja sin hilo elegido: la lista a la izquierda y un cartel al lado. */
export default async function Bandeja({ searchParams }: PageProps<'/bandeja'>) {
  const { tenant, estado } = await searchParams

  return (
    <div className="flex h-dvh overflow-hidden">
      <ColumnaHilos
        tenantSlug={typeof tenant === 'string' ? tenant : undefined}
        estado={leerEstado(estado)}
      />
      <div className="text-muted flex flex-1 items-center justify-center p-8 text-sm">
        Eleg\u00ed una charla de la izquierda.
      </div>
    </div>
  )
}
