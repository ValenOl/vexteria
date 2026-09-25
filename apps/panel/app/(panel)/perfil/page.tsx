import { redirect } from 'next/navigation'
import { ROLES, etiquetaDeRol, traerGenteDeMisNegocios, traerYo } from '@/lib/datos/perfil'
import { FilaMiembro, FormContrasena, FormNombre } from './formularios'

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
 * ⚠️ LO QUE FALTA: INVITAR a alguien que todavía no tiene cuenta.
 * `tenant_members.user_id` apunta a `auth.users`, así que sólo se puede agregar
 * a quien YA existe, y crear un usuario necesita la clave de servicio, que el
 * panel deliberadamente no tiene (ver `lib/supabase/entorno.ts`). Hoy los
 * usuarios se crean desde el dashboard de Supabase.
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

        <div className="mt-6 space-y-6">
          {negocios.length === 0 ? (
            <p className="text-muted text-sm">No estás en ningún negocio todavía.</p>
          ) : (
            negocios.map((n) => (
              <div key={n.tenantId}>
                <div className="flex items-baseline justify-between gap-4">
                  <h3 className="text-sm">{n.nombre}</h3>
                  <span className="text-muted shrink-0 text-xs">
                    {n.miRol ? `sos ${etiquetaDeRol(n.miRol)}` : 'no sos miembro'}
                  </span>
                </div>

                {n.miembros.length === 0 ? (
                  <p className="text-muted border-line mt-2 border-t pt-3 text-xs">
                    Nadie tiene acceso a este negocio todavía.
                    {yo.esStaff ? ' Los usuarios se crean desde el dashboard de Supabase.' : ''}
                  </p>
                ) : (
                  <ul className="border-line mt-2 border-t">
                    {n.miembros.map((m) => (
                      <FilaMiembro
                        key={m.userId}
                        miembro={m}
                        tenantId={n.tenantId}
                        /* El dueño manda. El staff de Vexter también: `rol_en`
                           le devuelve 'owner' en todos los negocios, así que si
                           acá se mostrara deshabilitado estaríamos mintiendo
                           sobre lo que la base sí le permite. */
                        puedoMandar={n.miRol === 'owner' || yo.esStaff}
                      />
                    ))}
                  </ul>
                )}
              </div>
            ))
          )}
        </div>

        <p className="text-muted mt-8 text-xs">
          <strong className="text-foreground">Todavía no se puede invitar desde acá.</strong> Para
          sumar a alguien que no tiene cuenta hay que crearla en el dashboard de Supabase. Las
          invitaciones por mail son lo que falta del paso 7.
        </p>
      </section>
    </div>
  )
}
