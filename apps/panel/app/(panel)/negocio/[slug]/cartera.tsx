'use client'

import Link from 'next/link'
import { useState, useTransition } from 'react'
import { contactoHref, whatsappNumero } from '@/lib/datos/contacto'
import type { Cartera, LeadEnCartera, PedidoEnCartera } from '@/lib/datos/cartera'
import { marcarContactado } from './acciones'

/**
 * La cartera en la ficha del negocio: leads y pedidos para trabajar.
 *
 * Las acciones van a la vista y no escondidas: se responde desde el celular,
 * en el momento, sin abrir nada (mismo criterio que `/admin`). La charla no se
 * copia acá: "Ver la charla" lleva a la bandeja, que ya la muestra entera.
 */
export function VistaCartera({ cartera, slug }: { cartera: Cartera; slug: string }) {
  const [pestana, setPestana] = useState<'leads' | 'pedidos' | 'sinDatos'>(
    cartera.leads.length || !cartera.pedidos.length ? 'leads' : 'pedidos',
  )
  const [busqueda, setBusqueda] = useState('')
  const q = busqueda.trim().toLowerCase()

  const leads = q ? cartera.leads.filter((l) => l.buscable.includes(q)) : cartera.leads
  const pedidos = q ? cartera.pedidos.filter((p) => p.buscable.includes(q)) : cartera.pedidos
  const sinDatos = q ? cartera.sinDatos.filter((c) => c.buscable.includes(q)) : cartera.sinDatos
  const visibles = pestana === 'leads' ? leads : pestana === 'pedidos' ? pedidos : sinDatos
  const pendientes = (xs: { contactado: unknown }[]) => xs.filter((x) => !x.contactado).length

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <Pestana
          activa={pestana === 'leads'}
          onClick={() => setPestana('leads')}
          texto={`Leads · ${pendientes(cartera.leads)} por contactar`}
        />
        <Pestana
          activa={pestana === 'pedidos'}
          onClick={() => setPestana('pedidos')}
          texto={`Pedidos · ${pendientes(cartera.pedidos)} por confirmar`}
        />
        <Pestana
          activa={pestana === 'sinDatos'}
          onClick={() => setPestana('sinDatos')}
          texto={`Sin datos · ${cartera.sinDatos.length}`}
        />
        <input
          type="search"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          placeholder="Buscar nombre, contacto, rubro..."
          aria-label="Buscar en la cartera"
          className="border-line focus:border-muted ml-auto min-w-48 flex-1 rounded border bg-transparent px-3 py-1.5 text-sm outline-none sm:flex-none"
        />
      </div>

      {!cartera.puedoMarcar ? (
        <p className="text-muted mt-3 text-xs">Tu rol en este negocio es de sólo mirar: no podés marcar.</p>
      ) : null}

      {pestana === 'sinDatos' ? (
        <p className="text-muted mt-3 text-xs">
          Charlas donde la persona preguntó y se fue sin dejar contacto ni pedido. Sirven para ver
          qué busca la gente y dónde el bot no logró cerrar.
        </p>
      ) : null}

      <ul className="border-line mt-3 border-t">
        {pestana === 'leads'
          ? leads.map((l) => (
              <Fila key={l.id} tabla="leads" item={l} slug={slug} puedoMarcar={cartera.puedoMarcar} />
            ))
          : pestana === 'pedidos'
            ? pedidos.map((p) => (
                <Fila key={p.id} tabla="pedidos" item={p} slug={slug} puedoMarcar={cartera.puedoMarcar} />
              ))
            : sinDatos.map((c) => (
                <li key={c.conversacionId} className="border-line border-b py-3 last:border-b-0">
                  <p className="text-sm">
                    {c.pregunta ? `“${c.pregunta.slice(0, 160)}${c.pregunta.length > 160 ? '…' : ''}”` : 'Sin mensaje de la persona'}
                  </p>
                  <div className="text-muted mt-1 flex flex-wrap items-center gap-x-3 text-xs">
                    <span>{c.mensajes} mensajes</span>
                    {c.origen ? <span>llegó de {c.origen}</span> : null}
                    <span>{c.ultimo}</span>
                    <Link href={`/bandeja/${c.conversacionId}`} className="text-foreground ml-auto underline">
                      Ver la charla
                    </Link>
                  </div>
                </li>
              ))}
      </ul>

      {visibles.length === 0 ? (
        <p className="text-muted mt-3 text-sm">
          {q
            ? 'Nada coincide con la búsqueda.'
            : pestana === 'leads'
              ? 'Todavía no hay leads.'
              : pestana === 'pedidos'
                ? 'Todavía no hay pedidos.'
                : 'Ninguna charla quedó sin datos.'}
        </p>
      ) : null}
    </div>
  )
}

function Pestana({ activa, onClick, texto }: { activa: boolean; onClick: () => void; texto: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={activa}
      className={`rounded border px-3 py-1.5 text-xs ${activa ? 'border-foreground' : 'border-line text-muted hover:border-muted'}`}
    >
      {texto}
    </button>
  )
}

function Fila({
  tabla,
  item,
  slug,
  puedoMarcar,
}: {
  tabla: 'leads' | 'pedidos'
  item: LeadEnCartera | PedidoEnCartera
  slug: string
  puedoMarcar: boolean
}) {
  const [trabajando, empezar] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const wa = whatsappNumero(item.contacto)
  const esLead = tabla === 'leads'
  const lead = item as LeadEnCartera
  const pedido = item as PedidoEnCartera
  const hecho = Boolean(item.contactado)

  return (
    <li className={`border-line border-b py-3 last:border-b-0 ${hecho ? 'opacity-60' : ''}`}>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <label className="flex items-center gap-2" title={esLead ? 'Ya lo contacté' : 'Ya llamé para confirmar'}>
          <input
            type="checkbox"
            checked={hecho}
            disabled={!puedoMarcar || trabajando}
            aria-label={`${esLead ? 'Contactado' : 'Confirmado'}: ${item.nombre}`}
            onChange={(e) => {
              const marcado = e.target.checked
              setError(null)
              empezar(async () => {
                const r = await marcarContactado(tabla, item.id, marcado, slug)
                if (!r.ok) setError(r.error)
              })
            }}
          />
          <strong className={`text-sm ${hecho ? 'line-through' : ''}`}>{item.nombre}</strong>
        </label>
        {esLead ? (
          <span
            className={`rounded-full border px-2 text-[11px] ${
              lead.scoring === 'caliente' ? 'border-accent text-accent' : 'border-line text-muted'
            }`}
          >
            {lead.scoring}
          </span>
        ) : (
          <span className="border-line rounded-full border px-2 text-[11px]">{pedido.servicio}</span>
        )}
        <span className="text-muted ml-auto text-xs">{item.creado}</span>
      </div>

      <p className="text-muted mt-1 text-xs">
        {item.contacto}
        {esLead
          ? ` · ${lead.rubro} · ${lead.volumen} · ${lead.tieneWeb ? 'tiene web' : 'sin web'}`
          : ` · 🕑 ${pedido.preferencia}`}
      </p>
      {item.notas ? <p className="mt-1 text-xs">{item.notas}</p> : null}

      <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
        {wa ? (
          <a href={`https://wa.me/${wa}`} target="_blank" rel="noopener" className="underline">
            WhatsApp
          </a>
        ) : null}
        <a href={contactoHref(item.contacto)} className="underline">
          {item.contacto.includes('@') ? 'Mail' : 'Llamar'}
        </a>
        <button
          type="button"
          onClick={() => navigator.clipboard?.writeText(item.contacto).catch(() => {})}
          className="underline"
        >
          Copiar
        </button>
        {item.conversacionId ? (
          <Link href={`/bandeja/${item.conversacionId}`} className="underline">
            Ver la charla
          </Link>
        ) : null}
        {item.contactado ? (
          <span className="text-muted ml-auto">
            {esLead ? 'Contactado' : 'Confirmado'} por {item.contactado.quien} · {item.contactado.cuando}
          </span>
        ) : null}
      </div>
      {error ? (
        <p role="alert" className="text-accent mt-1 text-xs">
          {error}
        </p>
      ) : null}
    </li>
  )
}
