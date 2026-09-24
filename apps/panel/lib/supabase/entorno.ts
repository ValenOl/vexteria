/**
 * Las dos variables que necesita el panel, con un error que se entiende.
 *
 * Van con prefijo `NEXT_PUBLIC_` a propósito: la anon key ES pública, viaja al
 * navegador y no da acceso a nada por sí sola. Lo que autoriza es el JWT del
 * usuario, y lo que protege es row level security (decisión Y).
 *
 * ⚠️ ACÁ NO ENTRA `DATABASE_URL`. Esa es la credencial de servicio del core:
 * entra como dueño de las tablas y RLS NO se aplica. Si el panel la usara, las
 * políticas de las 9 tablas quedarían decorativas y un olvido pasaría a ser una
 * fuga de datos entre clientes. Ver la trampa de RLS en
 * `odd/tasks/panel-central.md`.
 */
const pedir = (nombre: string): string => {
  const v = process.env[nombre]
  if (!v) {
    throw new Error(
      `Falta ${nombre}. Va en el .env de la RAÍZ del monorepo (no en apps/panel). ` +
        `Se saca del panel de Supabase, en Project Settings → API.`,
    )
  }
  return v
}

export const SUPABASE_URL = () => pedir('NEXT_PUBLIC_SUPABASE_URL')
export const SUPABASE_ANON_KEY = () => pedir('NEXT_PUBLIC_SUPABASE_ANON_KEY')
