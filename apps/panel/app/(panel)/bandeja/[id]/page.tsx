import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ColumnaHilos } from '../columna-hilos'
import { CajaRespuesta } from '../caja-respuesta'
import { clienteDeServidor } from '@/lib/supabase/servidor'
import { jwksDelProyecto } from '@/lib/supabase/claves'
import { fechaYHora, haceCuanto } from '@/lib/fecha'
import {
  datosDeLaLista,
  leerEstado,
  traerFicha,
  traerHilo,
  traerMensajes,
} from '@/lib/datos/bandeja'

/** Las tres columnas: los hilos, la conversación y la ficha del contacto. */
export default async function Hilo({ params, searchParams }: PageProps<'/bandeja/[id]'>) {
  const { id } = await params
  const { tenant, estado } = await searchParams
  const tenantSlug = typeof tenant === 'string' ? tenant : undefined
  const filtroEstado = leerEstado(estado)

  /* TODO LO QUE NO DEPENDE DE NADA ARRANCA ACÁ, JUNTO Y SIN ESPERAR. Es el
     arreglo de rendimiento del 2026-09-25: antes esto eran cuatro etapas en fila
     india y ~1,5s. Dos de las esperas eran falsas:

       · la columna izquierda no depende del hilo elegido, le alcanza la URL;
       · `traerMensajes` sólo necesita el id de la conversación, y ese id ES el
         de la URL. Esperaba a `traerHilo` para pedirle algo que ya teníamos.

     El `catch` vacío es para el caso en que `notFound()` corte abajo: sin él
     quedarían promesas rechazadas sin dueño. No se pierde ningún error, porque el
     `await` de más abajo tiene su propio manejo. */
  const datos = datosDeLaLista(tenantSlug, filtroEstado)
  const pMensajes = traerMensajes(id)
  datos.catch(() => {})
  pMensajes.catch(() => {})

  /* Quién está mirando, para que el hilo diga "Vos" y no "Otra persona".
     Es verificación LOCAL del JWT, no sale a la red, así que no suma latencia
     a la cadena (ver lib/supabase/claves.ts). */
  const supabase = await clienteDeServidor()
  const pYo = supabase.auth.getClaims(undefined, { jwks: (await jwksDelProyecto()) ?? undefined })
  pYo.catch(() => {})

  const hilo = await traerHilo(id)
  /* Si RLS no deja ver este hilo, `traerHilo` devuelve null y acá sale un 404.
     Es lo correcto: un id de otro cliente tiene que ser indistinguible de un id
     que no existe. Decir "existe pero no podés verlo" ya es filtrar información. */
  if (!hilo) notFound()

  /* `traerFicha` sí depende del hilo de verdad: necesita el `session_id`. */
  const [mensajes, ficha, yo] = await Promise.all([
    pMensajes,
    traerFicha(hilo.sessionId, hilo.empezo),
    pYo,
  ])
  const miId = typeof yo.data?.claims?.sub === 'string' ? yo.data.claims.sub : null

  return (
    <div className="flex h-dvh overflow-hidden">
      <ColumnaHilos
        datos={datos}
        tenantSlug={tenantSlug}
        estado={filtroEstado}
        activoId={hilo.id}
      />

      {/* ── el medio: la conversación ── */}
      <section className="flex min-w-0 flex-1 flex-col">
        <header className="border-line border-b px-5 py-3">
          <h1 className="text-sm">{ficha.nombre ?? 'Sin datos'}</h1>
          <p className="text-muted text-xs">
            <Link
              href={`/negocio/${hilo.tenantSlug}`}
              className="underline hover:no-underline"
              title="Ver la ficha del negocio: números y cartera"
            >
              {hilo.tenantNombre}
            </Link>{' '}
            · {hilo.canal === 'whatsapp' ? 'WhatsApp' : 'Web'} ·{' '}
            {hilo.estado === 'humano'
              ? 'espera que conteste una persona'
              : hilo.estado === 'cerrada'
                ? 'cerrada'
                : 'la atiende el bot'}
            {hilo.origen ? ` · llegó de ${hilo.origen}` : ''}
          </p>
        </header>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {mensajes.length === 0 ? (
            <p className="text-muted text-sm">Esta charla no tiene mensajes guardados.</p>
          ) : (
            mensajes.map((m) => <Burbuja key={m.id} mensaje={m} miId={miId} />)
          )}
        </div>

        <CajaRespuesta conversacionId={hilo.id} />
      </section>

      {/* ── la derecha: la ficha. ESTE ES EL CRM ── */}
      <aside className="border-line w-72 shrink-0 overflow-y-auto border-l p-5">
        <h2 className="text-sm">{ficha.nombre ?? 'Sin datos'}</h2>

        {ficha.contacto ? (
          <a
            href={enlaceDeContacto(ficha.contacto)}
            className="text-accent mt-1 block text-sm break-all hover:underline"
          >
            {ficha.contacto}
          </a>
        ) : (
          <p className="text-muted mt-1 text-sm">No dejó contacto.</p>
        )}

        <dl className="text-muted mt-5 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-xs">
          <dt>Negocio</dt>
          <dd className="text-foreground">
            <Link href={`/negocio/${hilo.tenantSlug}`} className="underline hover:no-underline">
              {hilo.tenantNombre}
            </Link>
          </dd>

          {ficha.rubro ? (
            <>
              <dt>Rubro</dt>
              <dd className="text-foreground">{ficha.rubro}</dd>
            </>
          ) : null}

          {ficha.scoring ? (
            <>
              <dt>Scoring</dt>
              <dd className="text-foreground">{ficha.scoring}</dd>
            </>
          ) : null}

          <dt>Pedidos</dt>
          <dd className="text-foreground">{ficha.pedidos.length}</dd>

          <dt>Primera vez</dt>
          <dd className="text-foreground">{haceCuanto(ficha.primeraVez)}</dd>
        </dl>

        {ficha.pedidos.length > 0 ? (
          <div className="mt-6">
            <p className="text-muted text-xs">Lo que pidió</p>
            <ul className="mt-2 space-y-2">
              {ficha.pedidos.map((p, i) => (
                <li key={i} className="border-line rounded border p-2.5 text-xs">
                  <p className="text-foreground">{p.servicio}</p>
                  {/* `preferencia` es texto libre a propósito: es lo que la
                      persona dijo, no un slot de una agenda. El bot ANOTA el
                      pedido, el negocio confirma (decisión T). */}
                  <p className="text-muted mt-0.5">Prefiere: {p.preferencia}</p>
                  <p className="text-muted mt-0.5">{fechaYHora(p.creado)}</p>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {ficha.notas ? (
          <div className="mt-6">
            <p className="text-muted text-xs">Notas</p>
            <p className="mt-1 text-xs whitespace-pre-wrap">{ficha.notas}</p>
          </div>
        ) : null}
      </aside>
    </div>
  )
}

function Burbuja({
  mensaje,
  miId,
}: {
  mensaje: { role: string; content: string; creado: string; autorId: string | null }
  miId: string | null
}) {
  /* `tool` son las llamadas a herramientas del bot (anotar un pedido, guardar un
     lead). No son parte de la charla pero sirven para entender qué pasó, así que
     se muestran distintas y en chico. */
  if (mensaje.role === 'tool') {
    return (
      <p className="text-muted border-line mx-auto max-w-md rounded border border-dashed px-3 py-1.5 text-center text-xs">
        {mensaje.content}
      </p>
    )
  }

  const esPersona = mensaje.role === 'user'
  /* `autorId` es lo ÚNICO que distingue una respuesta del bot de una escrita a
     mano: las dos son `role: 'assistant'`, porque en las dos habla el negocio. */
  const loEscribioAlguien = mensaje.autorId !== null

  return (
    <div className={esPersona ? 'flex justify-start' : 'flex justify-end'}>
      <div className="max-w-[min(42rem,80%)]">
        <div
          className={`rounded-lg px-3.5 py-2 text-sm whitespace-pre-wrap ${
            esPersona ? 'bg-line/60' : 'bg-accent text-white'
          }`}
        >
          {mensaje.content}
        </div>
        <p className="text-muted mt-1 text-[11px]">
          {esPersona
            ? 'La persona'
            : loEscribioAlguien
              ? mensaje.autorId === miId
                ? 'Vos'
                : 'Alguien del equipo'
              : 'El bot'}{' '}
          · {fechaYHora(mensaje.creado)}
        </p>
      </div>
    </div>
  )
}

/** Si el contacto tiene pinta de mail, `mailto:`; si no, `tel:`. Es lo que hace
    que la ficha sirva: el negocio llama o escribe desde acá. */
function enlaceDeContacto(contacto: string): string {
  return contacto.includes('@')
    ? `mailto:${contacto}`
    : `tel:${contacto.replace(/[^\d+]/g, '')}`
}
