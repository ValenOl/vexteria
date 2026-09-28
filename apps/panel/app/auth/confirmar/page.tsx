import { confirmar } from './acciones'

/**
 * La página a la que lleva el link del mail de invitación (y el de "entrar con
 * un link"). La plantilla de Supabase arma:
 *
 *   {{ .SiteURL }}/auth/confirmar?token_hash={{ .TokenHash }}&type=email
 *
 * ⚠️ POR QUÉ UN BOTÓN Y NO VERIFICAR AL ABRIR.
 * Los filtros de correo (Outlook Safe Links, antivirus corporativos) ABREN los
 * links de los mails para escanearlos. Si esta página verificara el token en un
 * GET, el escáner lo gastaría antes que la persona y el link le llegaría
 * "vencido". Un GET no cambia nada; el canje es un POST, que sólo hace un humano
 * tocando el botón.
 */
export default async function Confirmar({ searchParams }: PageProps<'/auth/confirmar'>) {
  const { token_hash, type } = await searchParams
  const hash = typeof token_hash === 'string' ? token_hash : ''
  const tipo = typeof type === 'string' ? type : 'email'

  return (
    <main className="flex min-h-dvh items-center justify-center p-6">
      <div className="w-full max-w-sm">
        <p className="text-muted text-xs tracking-[0.2em]">VEXTER</p>
        {hash ? (
          <>
            <h1 className="mt-2 text-2xl">Entrá a tu panel</h1>
            <p className="text-muted mt-1 text-sm">
              Tocá el botón para entrar. Si es la primera vez, después te pedimos tu nombre y una
              contraseña.
            </p>
            <form action={confirmar} className="mt-8">
              <input type="hidden" name="token_hash" value={hash} />
              <input type="hidden" name="type" value={tipo} />
              <button
                type="submit"
                className="bg-accent w-full rounded px-3 py-2 text-white hover:opacity-90"
              >
                Entrar
              </button>
            </form>
          </>
        ) : (
          <>
            <h1 className="mt-2 text-2xl">Link incompleto</h1>
            <p className="text-muted mt-1 text-sm">
              Abrí el link completo desde el mail, o pedile a quien te invitó que te lo reenvíe.
            </p>
          </>
        )}
      </div>
    </main>
  )
}
