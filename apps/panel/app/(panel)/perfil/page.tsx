import { clienteDeServidor } from '@/lib/supabase/servidor'

/**
 * Tus datos. Los usuarios del panel y las invitaciones son el paso 7.
 *
 * El `profiles` que se lee acá pasa por RLS: la política "veo mi perfil" sólo
 * deja ver la fila cuyo `id` es `auth.uid()`. O sea que si esto trajera el
 * perfil de otro, la política estaría mal, no el código.
 */
export default async function Perfil() {
  const supabase = await clienteDeServidor()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  const { data: perfil, error } = await supabase
    .from('profiles')
    .select('id, es_staff')
    .single()

  return (
    <div className="p-8">
      <h1 className="text-xl">Perfil</h1>

      <dl className="mt-6 grid max-w-md grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
        <dt className="text-muted">Mail</dt>
        <dd>{user?.email}</dd>

        <dt className="text-muted">Tipo</dt>
        <dd>{perfil?.es_staff ? 'Staff de Vexter' : 'Cliente'}</dd>
      </dl>

      {error ? (
        <p role="alert" className="mt-6 max-w-prose text-sm text-red-600">
          No se pudo leer el perfil: {error.message}. Si dice que no hay filas, el trigger
          `crear_perfil` no corrió para este usuario.
        </p>
      ) : null}

      <p className="text-muted mt-8 max-w-prose text-sm">
        Cambiar la contraseña y administrar los usuarios del panel es el paso 7.
      </p>
    </div>
  )
}
