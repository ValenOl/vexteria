'use client'

import { useRef, useState, useTransition } from 'react'
import { ROLES, etiquetaDeRol, type Invitacion, type Miembro, type Rol } from '@/lib/datos/roles'
import {
  cambiarContrasena,
  cambiarRol,
  cancelarInvitacion,
  guardarNombre,
  invitar,
  mandarAcceso,
  reenviarInvitacion,
  sacarDelNegocio,
} from './acciones'

/** Un aviso que se borra solo a los 4 segundos si salió bien, y se queda si
    falló: un error hay que poder leerlo con calma. */
function useAviso() {
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null)
  function mostrar(ok: boolean, texto: string) {
    setAviso({ ok, texto })
    if (ok) setTimeout(() => setAviso(null), 4000)
  }
  return { aviso, mostrar }
}

function Aviso({ aviso }: { aviso: { ok: boolean; texto: string } | null }) {
  if (!aviso) return null
  return (
    <p role="alert" className={`mt-2 text-xs ${aviso.ok ? 'text-muted' : 'text-accent'}`}>
      {aviso.texto}
    </p>
  )
}

/* ─────────────────────────────── tu nombre ─────────────────────────────── */

export function FormNombre({ nombre }: { nombre: string | null }) {
  const caja = useRef<HTMLInputElement>(null)
  const [guardando, empezar] = useTransition()
  const { aviso, mostrar } = useAviso()

  return (
    <div>
      <label htmlFor="nombre" className="text-muted text-xs">
        Tu nombre
      </label>
      <p className="text-muted mt-1 text-xs">
        Es lo que van a ver tus compañeros en la lista de abajo, en vez de tu mail.
      </p>
      <div className="mt-2 flex gap-2">
        <input
          id="nombre"
          ref={caja}
          defaultValue={nombre ?? ''}
          disabled={guardando}
          maxLength={80}
          className="border-line focus:border-muted max-w-xs flex-1 rounded border bg-transparent px-3 py-2 text-sm outline-none disabled:opacity-50"
        />
        <button
          type="button"
          disabled={guardando}
          onClick={() =>
            empezar(async () => {
              const r = await guardarNombre(caja.current?.value ?? '')
              mostrar(r.ok, r.ok ? (r.mensaje ?? 'Listo.') : r.error)
            })
          }
          className="border-line hover:border-muted shrink-0 rounded border px-4 py-2 text-sm disabled:opacity-50"
        >
          {guardando ? 'Guardando...' : 'Guardar'}
        </button>
      </div>
      <Aviso aviso={aviso} />
    </div>
  )
}

/* ──────────────────────────── tu contraseña ────────────────────────────── */

export function FormContrasena() {
  const caja = useRef<HTMLInputElement>(null)
  const [cambiando, empezar] = useTransition()
  const { aviso, mostrar } = useAviso()

  return (
    <div>
      <label htmlFor="clave" className="text-muted text-xs">
        Cambiar tu contraseña
      </label>
      <div className="mt-2 flex gap-2">
        <input
          id="clave"
          ref={caja}
          type="password"
          autoComplete="new-password"
          placeholder="Mínimo 10 caracteres"
          disabled={cambiando}
          className="border-line focus:border-muted max-w-xs flex-1 rounded border bg-transparent px-3 py-2 text-sm outline-none disabled:opacity-50"
        />
        <button
          type="button"
          disabled={cambiando}
          onClick={() =>
            empezar(async () => {
              const r = await cambiarContrasena(caja.current?.value ?? '')
              if (r.ok && caja.current) caja.current.value = ''
              mostrar(r.ok, r.ok ? (r.mensaje ?? 'Listo.') : r.error)
            })
          }
          className="border-line hover:border-muted shrink-0 rounded border px-4 py-2 text-sm disabled:opacity-50"
        >
          {cambiando ? 'Cambiando...' : 'Cambiar'}
        </button>
      </div>
      <Aviso aviso={aviso} />
    </div>
  )
}

/* ───────────────────────────── invitar gente ───────────────────────────── */

export function FormInvitar({ tenantId }: { tenantId: string }) {
  const caja = useRef<HTMLInputElement>(null)
  const rolElegido = useRef<HTMLSelectElement>(null)
  const [invitando, empezar] = useTransition()
  const { aviso, mostrar } = useAviso()

  return (
    <div className="border-line mt-4 border-t pt-4">
      <label htmlFor={`invitar-${tenantId}`} className="text-muted text-xs">
        Invitar a alguien
      </label>
      <div className="mt-2 flex flex-wrap gap-2">
        <input
          id={`invitar-${tenantId}`}
          ref={caja}
          type="email"
          autoComplete="off"
          placeholder="mail@ejemplo.com"
          disabled={invitando}
          className="border-line focus:border-muted min-w-52 flex-1 rounded border bg-transparent px-3 py-2 text-sm outline-none disabled:opacity-50"
        />
        <select
          ref={rolElegido}
          defaultValue="agent"
          disabled={invitando}
          aria-label="Rol de la persona invitada"
          className="border-line rounded border bg-transparent px-2 py-2 text-xs disabled:opacity-50"
        >
          {ROLES.map((r) => (
            <option key={r.valor} value={r.valor}>
              {r.etiqueta}
            </option>
          ))}
        </select>
        <button
          type="button"
          disabled={invitando}
          onClick={() =>
            empezar(async () => {
              const r = await invitar(
                tenantId,
                caja.current?.value ?? '',
                (rolElegido.current?.value ?? 'agent') as Rol,
              )
              if (r.ok && caja.current) caja.current.value = ''
              mostrar(r.ok, r.ok ? (r.mensaje ?? 'Listo.') : r.error)
            })
          }
          className="border-line hover:border-muted shrink-0 rounded border px-4 py-2 text-sm disabled:opacity-50"
        >
          {invitando ? 'Invitando...' : 'Invitar'}
        </button>
      </div>
      <p className="text-muted mt-2 text-xs">
        Le llega un mail con un link para entrar. La primera vez pone su nombre y su contraseña.
      </p>
      <Aviso aviso={aviso} />
    </div>
  )
}

/** Una invitación pendiente. Se puede cancelar mientras nadie la haya usado. */
export function FilaInvitacion({ invitacion }: { invitacion: Invitacion }) {
  const [trabajando, empezar] = useTransition()
  const { aviso, mostrar } = useAviso()

  return (
    <li className="border-line flex flex-wrap items-center gap-x-4 gap-y-1 border-b py-3 last:border-b-0">
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm">{invitacion.email}</p>
        <p className="text-muted text-xs">
          {etiquetaDeRol(invitacion.rol)} ·{' '}
          {invitacion.vencida ? `venció el ${invitacion.vence}` : `vence el ${invitacion.vence}`}
        </p>
        <Aviso aviso={aviso} />
      </div>
      <span className="text-muted shrink-0 text-xs">{invitacion.vencida ? 'Vencida' : 'Pendiente'}</span>
      {invitacion.vencida ? null : (
        <button
          type="button"
          disabled={trabajando}
          onClick={() =>
            empezar(async () => {
              const r = await reenviarInvitacion(invitacion.id)
              mostrar(r.ok, r.ok ? (r.mensaje ?? 'Listo.') : r.error)
            })
          }
          className="text-muted hover:text-foreground shrink-0 text-xs underline disabled:opacity-50"
        >
          Reenviar
        </button>
      )}
      <button
        type="button"
        disabled={trabajando}
        onClick={() =>
          empezar(async () => {
            const r = await cancelarInvitacion(invitacion.id)
            if (!r.ok) mostrar(false, r.error)
          })
        }
        className="text-muted hover:text-accent shrink-0 text-xs underline disabled:opacity-50"
      >
        Cancelar
      </button>
    </li>
  )
}

/* ─────────────────────────── la gente del negocio ──────────────────────── */

export function FilaMiembro({
  miembro,
  tenantId,
  puedoMandar,
}: {
  miembro: Miembro
  tenantId: string
  puedoMandar: boolean
}) {
  const [trabajando, empezar] = useTransition()
  const { aviso, mostrar } = useAviso()

  /* Sobre uno mismo no se puede actuar aunque seas dueño: bajarte el rol o
     sacarte dejaría al negocio sin dueño y sin forma de arreglarlo. */
  const editable = puedoMandar && !miembro.soyYo

  return (
    <li className="border-line flex flex-wrap items-center gap-x-4 gap-y-2 border-b py-3 last:border-b-0">
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm">
          {miembro.nombre ?? miembro.email ?? 'Sin nombre'}
          {miembro.soyYo ? <span className="text-muted"> · vos</span> : null}
        </p>
        {miembro.nombre && miembro.email ? (
          <p className="text-muted truncate text-xs">{miembro.email}</p>
        ) : null}
        {miembro.entro ? (
          <p className="text-muted truncate text-xs">
            Entró el {miembro.entro}
            {miembro.invitadoPor ? `, invitado por ${miembro.invitadoPor}` : ''}
          </p>
        ) : null}
        {miembro.ingresos.length ? (
          <details className="text-muted text-xs">
            <summary className="cursor-pointer">
              Último ingreso: {miembro.ingresos[0]!.cuando} · {miembro.ingresos[0]!.dispositivo}
            </summary>
            <ul className="mt-1 space-y-0.5 pl-3">
              {miembro.ingresos.map((i, n) => (
                <li key={n}>
                  {i.cuando} · {i.dispositivo}
                </li>
              ))}
            </ul>
          </details>
        ) : null}
        <Aviso aviso={aviso} />
      </div>

      {editable ? (
        <>
          <select
            defaultValue={miembro.rol}
            disabled={trabajando}
            aria-label={`Rol de ${miembro.nombre ?? miembro.email ?? 'esta persona'}`}
            onChange={(e) => {
              const rol = e.target.value as Rol
              empezar(async () => {
                const r = await cambiarRol(miembro.userId, tenantId, rol)
                mostrar(r.ok, r.ok ? (r.mensaje ?? 'Listo.') : r.error)
              })
            }}
            className="border-line rounded border bg-transparent px-2 py-1 text-xs disabled:opacity-50"
          >
            {ROLES.map((r) => (
              <option key={r.valor} value={r.valor}>
                {r.etiqueta}
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={trabajando}
            onClick={() =>
              empezar(async () => {
                const r = await sacarDelNegocio(miembro.userId, tenantId)
                if (!r.ok) mostrar(false, r.error)
              })
            }
            className="text-muted hover:text-accent shrink-0 text-xs underline disabled:opacity-50"
          >
            Sacar
          </button>

          <button
            type="button"
            disabled={trabajando}
            title="Le llega un mail para poner una contraseña nueva. Vos no ves el link."
            onClick={() =>
              empezar(async () => {
                const r = await mandarAcceso(miembro.userId, tenantId)
                mostrar(r.ok, r.ok ? (r.mensaje ?? 'Listo.') : r.error)
              })
            }
            className="text-muted hover:text-foreground shrink-0 text-xs underline disabled:opacity-50"
          >
            Mandar link de acceso
          </button>
        </>
      ) : (
        <span className="text-muted shrink-0 text-xs">
          {ROLES.find((r) => r.valor === miembro.rol)?.etiqueta ?? miembro.rol}
        </span>
      )}
    </li>
  )
}
