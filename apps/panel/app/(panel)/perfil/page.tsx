import Link from 'next/link'
import { redirect } from 'next/navigation'
import { ROLES, etiquetaDeRol, traerGenteDeMisNegocios, traerYo } from '@/lib/datos/perfil'
import { FilaInvitacion, FilaMiembro, FormContrasena, FormInvitar, FormNombre } from './formularios'

/**
 * PERFIL: tus datos, tu contraseña, y quién trabaja en tus negocios.
 *
 * Es el paso 7 del panel, y va acá y no en un ítem nuevo del sidebar a
 * propósito: el sidebar son DOS ítems, y si crece a seis el panel deja de
 * tener un home (ver `odd/tasks/panel-central.md`).
 *
 * TODO PASA POR RLS. `profiles` deja ver el tuyo y el de la gente con la que
 * compartís un negocio; `tenant_members` filtra por `tenants_visibles()`; y
 * sólo el dueño puede cambiar roles o sacar gente. Acá no hay un solo control
 * de permisos escrito a mano, y es a propósito: el día que alguien se olvide de
 * uno, la base sigue diciendo que no.
 *
 * INVITAR a alguien sin cuenta: el dueño anota un mail en `invitaciones` y el
 * panel le manda el link de acceso de Supabase. La persona hace clic
 * (/auth/confirmar), un trigger la suma al negocio dejando constancia de quién
 * la invitó, y en /bienvenida pone su nombre y su contraseña. El panel no toca
 * `auth.users` ni tiene la clave de servicio (ver `lib/supabase/entorno.ts`).
 * El razonamiento está en `supabase/migrations/*_invitaciones*.sql`.
 */
export default async function Perfil() {
  const yo = await traerYo()
  if (!yo) redirect('/login')

  const negocios = await traerGenteDeMisNegocios(yo.id)

  return (
    <div className="max-w-3xl space-y-10 p-8">
      <section>
        <h1 className="text-xl">Perfil</h1>

        <dl className="mt-5 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
          <dt className="text-muted">Mail</dt>
          <dd>{yo.email}</dd>

          <dt className="text-muted">Tipo</dt>
          <dd>{yo.esStaff ? 'Staff de Vexter' : 'Cliente'}</dd>
        </dl>

        <div className="mt-6 space-y-6">
          <FormNombre nombre={yo.nombre} />
          <FormContrasena />
        </div>
      </section>

      <section>
        <h2 className="text-sm">Los usuarios del panel</h2>
        <p className="text-muted mt-1 text-xs">
          La gente que entra a cada negocio. Sólo el dueño puede cambiar roles o sacar a alguien.
        </p>

        <dl className="text-muted mt-3 space-y-1 text-xs">
          {ROLES.map((r) => (
            <div key={r.valor} className="flex gap-2">
              <dt className="text-foreground w-20 shrink-0">{r.etiqueta}</dt>
              <dd>{r.explica}</dd>
            </div>
          ))}
        </dl>

        <div className="mt-6 space-y-10">
          {negocios.length === 0 ? (
            <p className="text-muted text-sm">No estás en ningún negocio todavía.</p>
          ) : (
            negocios.map((n) => {
              /* El dueño manda. El staff de Vexter también: `rol_en` le devuelve
                 'owner' en todos los negocios, así que si acá se mostrara
                 deshabilitado estaríamos mintiendo sobre lo que la base sí le
                 permite. */
              const puedoMandar = n.miRol === 'owner' || yo.esStaff

              return (
                <div key={n.tenantId}>
                  <div className="flex items-baseline justify-between gap-4">
                    <h3 className="text-sm">
                      <Link
                        href={`/negocio/${n.slug}`}
                        className="underline hover:no-underline"
                        title="Ver la ficha del negocio: números y cartera"
                      >
                        {n.nombre}
                      </Link>
                    </h3>
                    <span className="text-muted shrink-0 text-xs">
                      {n.miRol ? `sos ${etiquetaDeRol(n.miRol)}` : 'no sos miembro'}
                    </span>
                  </div>

                  {n.miembros.length === 0 ? (
                    <p className="text-muted border-line mt-2 border-t pt-3 text-xs">
                      Nadie tiene acceso a este negocio todavía.
                    </p>
                  ) : (
                    <ul className="border-line mt-2 border-t">
                      {n.miembros.map((m) => (
                        <FilaMiembro
                          key={m.userId}
                          miembro={m}
                          tenantId={n.tenantId}
                          puedoMandar={puedoMandar}
                        />
                      ))}
                    </ul>
                  )}

                  {n.invitaciones.length > 0 ? (
                    <div className="mt-4">
                      <h4 className="text-muted text-xs">Invitaciones pendientes</h4>
                      <ul className="border-line mt-1 border-t">
                        {n.invitaciones.map((i) => (
                          <FilaInvitacion key={i.id} invitacion={i} />
                        ))}
                      </ul>
                    </div>
                  ) : null}

                  {puedoMandar ? <FormInvitar tenantId={n.tenantId} /> : null}
                </div>
              )
            })
          )}
        </div>
      </section>
    </div>
  )
}
