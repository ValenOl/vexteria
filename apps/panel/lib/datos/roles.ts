/**
 * LOS ROLES DEL PANEL. Constantes puras, sin una sola importación de servidor.
 *
 * ⚠️ POR QUÉ ESTÁ SEPARADO DE `perfil.ts` Y NO HAY QUE VOLVER A JUNTARLO.
 * Esto lo usan componentes CLIENTE. Si viviera en `perfil.ts`, que importa
 * `clienteDeServidor` y por ahí `next/headers`, importar `ROLES` arrastraría
 * todo el módulo de servidor al bundle del navegador y el build falla con
 * «You're importing a module that depends on "next/headers"».
 *
 * La trampa es que el typecheck y el lint pasan igual: un `import type` se
 * borra al compilar, pero `ROLES` es un valor de runtime y se lleva el módulo
 * entero. Sólo lo agarra `next build`.
 */

export type Rol = 'owner' | 'agent' | 'viewer'

export const ROLES: { valor: Rol; etiqueta: string; explica: string }[] = [
  { valor: 'owner', etiqueta: 'Dueño', explica: 'Ve todo lo suyo, contesta, e invita gente.' },
  { valor: 'agent', etiqueta: 'Contesta', explica: 'Contesta en la bandeja. No invita ni configura.' },
  { valor: 'viewer', etiqueta: 'Sólo mira', explica: 'Lee la bandeja y no toca nada.' },
]

export function etiquetaDeRol(rol: Rol): string {
  return ROLES.find((r) => r.valor === rol)?.etiqueta ?? rol
}

/** Una invitación pendiente: alguien a quien el dueño anotó y que todavía no
    confirmó su mail. Sólo la ve el dueño del negocio (RLS). */
export type Invitacion = {
  id: string
  email: string
  rol: Rol
  /** Ya formateada en el servidor ("5 oct"): formatear una fecha en el cliente
      con la zona del navegador desfasa el HTML y rompe la hidratación. */
  vence: string
  vencida: boolean
}

export type Miembro = {
  userId: string
  nombre: string | null
  email: string | null
  rol: Rol
  /** Sos vos. Se usa para no dejarte sacarte a vos mismo del negocio. */
  soyYo: boolean
  /** La auditoría: quién la sumó (nombre o mail) y cuándo entró, ya formateado.
      Null en las membresías anteriores al 2026-09-28 o creadas a mano. */
  invitadoPor: string | null
  entro: string | null
  /** Los últimos ingresos, del más nuevo al más viejo, ya formateados. Vacío si
      RLS no te deja verlos (no sos su dueño ni staff) o si nunca entró. */
  ingresos: { cuando: string; dispositivo: string }[]
}
