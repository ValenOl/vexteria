import { ColumnaHilos } from './columna-hilos'
import { datosDeLaLista, leerEstado } from '@/lib/datos/bandeja'

/** La bandeja sin hilo elegido: la lista a la izquierda y un cartel al lado. */
export default async function Bandeja({ searchParams }: PageProps<'/bandeja'>) {
  const { tenant, estado } = await searchParams
  const tenantSlug = typeof tenant === 'string' ? tenant : undefined
  const filtroEstado = leerEstado(estado)

  return (
    <div className="flex h-dvh overflow-hidden">
      <ColumnaHilos
        datos={datosDeLaLista(tenantSlug, filtroEstado)}
        tenantSlug={tenantSlug}
        estado={filtroEstado}
      />
      <div className="text-muted flex flex-1 items-center justify-center p-8 text-sm">
        Elegí una charla de la izquierda.
      </div>
    </div>
  )
}
