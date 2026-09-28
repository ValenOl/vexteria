import { notFound, redirect } from 'next/navigation'
import Link from 'next/link'
import { traerNegocio, traerNumeros } from '@/lib/datos/negocio'
import { traerCartera } from '@/lib/datos/cartera'
import { traerYo } from '@/lib/datos/perfil'
import { traerCostos, usd } from '@/lib/datos/costos'
import { VistaCartera } from './cartera'

/**
 * LA FICHA DEL NEGOCIO: el paso 8 del panel.
 *
 * `odd/tasks/panel-central.md` dice que las métricas "viven en la ficha del
 * tenant", no en el sidebar (que son DOS ítems y no crece). Esta es esa ficha.
 * Retirar `/admin` del core necesita que el panel haga todo lo que `/admin`
 * hace hoy: esto cubre la sección "Números" y la cartera (leads y pedidos en
 * lista, con el tilde de "ya lo contacté" compartido por el equipo).
 *
 * Se llega tocando el nombre del negocio desde la bandeja.
 */
export default async function Negocio({ params }: PageProps<'/negocio/[slug]'>) {
  const { slug } = await params

  const [negocio, yo] = await Promise.all([traerNegocio(slug), traerYo()])
  if (!yo) redirect('/login')
  /* Mismo argumento que en la bandeja: si RLS no te deja ver este negocio,
     tiene que ser indistinguible de un slug que no existe. */
  if (!negocio) notFound()

  const [numeros, cartera, costos] = await Promise.all([
    traerNumeros(negocio.id),
    traerCartera(negocio.id, yo.id, yo.esStaff),
    /* Sólo se pide si sos staff. Si un cliente lo pidiera igual, la base le
       contesta 42501: esto ahorra la llamada, no es el control. */
    yo.esStaff ? traerCostos(negocio.id) : Promise.resolve(null),
  ])
  const techo = Math.max(1, ...numeros.charlasPorDia.map((d) => d.charlas))

  return (
    <div className="max-w-3xl space-y-10 p-8">
      <div>
        <Link href="/bandeja" className="text-muted text-xs hover:underline">
          ← Bandeja
        </Link>
        <h1 className="mt-1 text-xl">{negocio.name}</h1>
      </div>

      <section>
        <h2 className="text-sm">La cartera</h2>
        <p className="text-muted mt-1 mb-3 text-xs">
          La gente que dejó sus datos. Marcá cuando ya la contactaste: lo ve todo el equipo, con
          quién y cuándo.
        </p>
        <VistaCartera cartera={cartera} slug={negocio.slug} />
      </section>

      <section>
        <h2 className="text-sm">Últimos 30 días</h2>
        <dl className="mt-3 grid grid-cols-3 gap-4 text-sm">
          <div className="border-line rounded border p-3">
            <dt className="text-muted text-xs">Charlas</dt>
            <dd className="mt-1 text-lg">{numeros.charlas30d}</dd>
          </div>
          <div className="border-line rounded border p-3">
            <dt className="text-muted text-xs">Leads</dt>
            <dd className="mt-1 text-lg">{numeros.leads30d}</dd>
          </div>
          <div className="border-line rounded border p-3">
            <dt className="text-muted text-xs">Pedidos</dt>
            <dd className="mt-1 text-lg">{numeros.pedidos30d}</dd>
          </div>
        </dl>
      </section>

      <section>
        <h2 className="text-sm">Charlas por día · 14 días</h2>
        <div className="mt-3 flex h-32 items-end gap-1">
          {numeros.charlasPorDia.map((d) => {
            /* Piso del 6% para que un día con 1 charla se vea como una barra y
               no como una raya invisible; 2% para el cero, que igual marca el
               lugar del día en el eje. */
            const alto = d.charlas
              ? Math.max(6, Math.round((d.charlas / techo) * 100))
              : 2
            return (
              <div
                key={d.dia}
                title={`${d.dia}: ${d.charlas}`}
                className="flex h-full flex-1 flex-col justify-end"
              >
                <div
                  className={`rounded-t ${d.charlas ? 'bg-accent' : 'bg-line'}`}
                  style={{ height: `${alto}%` }}
                />
                <span className="text-muted mt-1 text-center text-[10px]">
                  {d.dia.slice(8)}
                </span>
              </div>
            )
          })}
        </div>
      </section>

      <section>
        <h2 className="text-sm">Por dónde llegaron · 30 días</h2>
        <p className="text-muted mt-1 text-xs">
          Lo que llega de la publicidad aparece con su nombre de origen. <strong>directo</strong>{' '}
          entró sin que nadie lo mandara. <strong>sin dato</strong> son charlas anteriores a esta
          medición.
        </p>
        {numeros.porOrigen.length === 0 ? (
          <p className="text-muted mt-3 text-sm">Sin movimiento en estos 30 días.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-line text-muted border-b text-left text-xs">
                  <th className="py-1.5 font-normal">Origen</th>
                  <th className="py-1.5 text-right font-normal">Charlas</th>
                  <th className="py-1.5 text-right font-normal">Leads</th>
                </tr>
              </thead>
              <tbody>
                {numeros.porOrigen.map((o) => (
                  <tr key={o.origen} className="border-line border-b last:border-b-0">
                    <td className="py-1.5">{o.origen}</td>
                    <td className="py-1.5 text-right">{o.charlas}</td>
                    <td className="py-1.5 text-right">{o.leads}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section>
        <h2 className="text-sm">Temperatura de los leads · 30 días</h2>
        <div className="mt-3 flex gap-2">
          <Pill etiqueta="caliente" valor={numeros.temperatura.caliente} clase="border-accent text-accent" />
          <Pill etiqueta="tibio" valor={numeros.temperatura.tibio} clase="border-line text-foreground" />
          <Pill etiqueta="frío" valor={numeros.temperatura.frio} clase="border-line text-muted" />
        </div>
      </section>

      {costos ? (
        <section className="border-line rounded border border-dashed p-4">
          <h2 className="text-sm">
            Costos y margen <span className="text-muted">· sólo Vexter, el cliente no lo ve</span>
          </h2>
          <p className="mt-2 text-sm">
            {usd(costos.costoUsd)} gastados en {costos.dias} días · {usd(costos.porCharla)} por charla ·{' '}
            {costos.mensajes} mensajes.
          </p>
          <p className="mt-2 text-sm">
            Un cliente con 500 charlas por mes costaría <strong>{usd(costos.costoCliente)}</strong>.
            Contra los <strong>USD {costos.precio}</strong> que paga, el margen es{' '}
            <strong className={costos.margen > 0.5 ? '' : 'text-accent'}>
              {(costos.margen * 100).toFixed(0)}%
            </strong>
            .
          </p>
          <p className="text-muted mt-2 text-xs">
            La proyección sale del promedio de hoy: {costos.mensajesPorCharla.toFixed(1)} mensajes por
            charla. Modelo {costos.modelo ?? 'sin dato'}
            {costos.topeDiarioUsd != null ? ` · tope diario ${usd(costos.topeDiarioUsd)}` : ''}.
          </p>
        </section>
      ) : null}
    </div>
  )
}

function Pill({ etiqueta, valor, clase }: { etiqueta: string; valor: number; clase: string }) {
  return (
    <span className={`rounded-full border px-3 py-1 text-xs ${clase}`}>
      {etiqueta} {valor}
    </span>
  )
}
