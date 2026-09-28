import Link from 'next/link'
import { haceCuanto } from '@/lib/fecha'
import { ESTADOS, type DatosLista, type Estado } from '@/lib/datos/bandeja'

/**
 * La columna izquierda: los hilos de todos los negocios, más nuevos arriba, con
 * filtro por negocio y por estado.
 *
 * Es un componente de SERVIDOR y lo comparten las dos páginas de la bandeja (la
 * vacía y la del hilo elegido). Por qué no un layout: los layouts de App Router
 * NO reciben `searchParams`, y los filtros viven ahí. Hacerlo cliente sólo para
 * leer la URL sería mandar JavaScript al navegador para algo que el servidor ya
 * sabe.
 *
 * ⚠️ RECIBE UNA PROMESA, NO LOS DATOS, y no es capricho: es el arreglo de
 * rendimiento del 2026-09-25. Si este componente pidiera sus datos él mismo, no
 * arrancaría hasta que la página terminara de pedir los suyos, y eran ~700ms
 * esperando de gusto (la lista no depende del hilo elegido). La página arranca
 * `datosDeLaLista(...)` sin esperarla y la promesa se espera acá adentro, así las
 * dos cadenas corren superpuestas. Ver el comentario de `datosDeLaLista`.
 */
export async function ColumnaHilos({
  datos,
  tenantSlug,
  estado,
  activoId,
}: {
  datos: Promise<DatosLista>
  tenantSlug?: string
  estado?: Estado
  activoId?: string
}) {
  const { tenants, hilos, elegido } = await datos

  /* Los filtros se combinan, así que cada link mantiene el otro. */
  const url = (cambios: { tenant?: string | null; estado?: string | null }) => {
    const p = new URLSearchParams()
    const t = cambios.tenant === undefined ? tenantSlug : cambios.tenant
    const e = cambios.estado === undefined ? estado : cambios.estado
    if (t) p.set('tenant', t)
    if (e) p.set('estado', e)
    const qs = p.toString()
    return qs ? `/bandeja?${qs}` : '/bandeja'
  }

  return (
    <div className="border-line flex w-72 shrink-0 flex-col border-r">
      <div className="border-line space-y-2 border-b p-3">
        <div className="flex flex-wrap gap-1">
          <Chip href={url({ tenant: null })} activo={!elegido}>
            Todos
          </Chip>
          {tenants.map((t) => (
            <Chip key={t.id} href={url({ tenant: t.slug })} activo={elegido?.id === t.id}>
              {t.name}
            </Chip>
          ))}
        </div>

        <div className="flex flex-wrap gap-1">
          <Chip href={url({ estado: null })} activo={!estado}>
            Todas
          </Chip>
          {ESTADOS.map((e) => (
            <Chip key={e.valor} href={url({ estado: e.valor })} activo={estado === e.valor}>
              {e.etiqueta}
            </Chip>
          ))}
        </div>

        {/* Con un negocio elegido, el acceso a su ficha (números y cartera de
            leads y pedidos). Antes sólo se llegaba desde adentro de una charla. */}
        {elegido && tenantSlug ? (
          <Link href={`/negocio/${tenantSlug}`} className="block text-xs underline">
            Ver la ficha de {elegido.name} →
          </Link>
        ) : null}
      </div>

      <ul className="flex-1 overflow-y-auto">
        {hilos.length === 0 ? (
          <li className="text-muted p-4 text-sm">No hay charlas con ese filtro.</li>
        ) : (
          hilos.map((h) => {
            const activo = h.id === activoId
            const p = new URLSearchParams()
            if (tenantSlug) p.set('tenant', tenantSlug)
            if (estado) p.set('estado', estado)
            const qs = p.toString()

            return (
              <li key={h.id}>
                <Link
                  href={qs ? `/bandeja/${h.id}?${qs}` : `/bandeja/${h.id}`}
                  className={`border-line block border-b px-3 py-2.5 ${
                    activo ? 'bg-line/60' : 'hover:bg-line/30'
                  }`}
                >
                  <div className="flex items-baseline gap-2">
                    <Punto estado={h.estado} />
                    <span className="min-w-0 flex-1 truncate text-sm">
                      {/* Sin nombre no es un error: la mayoría de las charlas son
                          de gente que preguntó y se fue sin dejar los datos. */}
                      {h.nombre ?? <span className="text-muted italic">Sin datos</span>}
                    </span>
                    <span className="text-muted shrink-0 text-xs">
                      {haceCuanto(h.ultimoMensaje)}
                    </span>
                  </div>
                  <div className="text-muted mt-0.5 flex items-center gap-1.5 pl-3.5 text-xs">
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

/** El estado, en un punto. `humano` es el urgente: alguien está esperando que
    contestemos, y por eso es el único con color. */
function Punto({ estado }: { estado: Estado }) {
  const clase =
    estado === 'humano'
      ? 'bg-accent'
      : estado === 'abierta'
        ? 'border border-muted'
        : 'bg-line'

  const titulo =
    estado === 'humano' ? 'Espera que conteste una persona' : estado === 'abierta' ? 'Abierta' : 'Cerrada'

  return <span title={titulo} className={`mt-1.5 size-2 shrink-0 self-start rounded-full ${clase}`} />
}

function Chip({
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
