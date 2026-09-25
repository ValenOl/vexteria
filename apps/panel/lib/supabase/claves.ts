import { SUPABASE_URL } from './entorno'

/**
 * EL JWKS DEL PROYECTO, CACHEADO A NIVEL DE MÓDULO.
 *
 * POR QUÉ EXISTE ESTE ARCHIVO. `getClaims()` valida el JWT localmente con la
 * clave pública del proyecto, sin salir a la red, y por eso reemplaza al
 * `getUser()` que costaba 200 a 400ms por request. Pero tiene una trampa: si no
 * se le pasa el JWKS, lo busca él solo y lo cachea **en la instancia del
 * cliente** (`this.jwks` de GoTrueClient). Y nosotros creamos un cliente NUEVO
 * en cada request, tanto en `proxy.ts` como en `clienteDeServidor()`. O sea que
 * ese cache nunca se reusa y `getClaims()` terminaría pidiendo el JWKS en cada
 * petición: cambiábamos una llamada de red por otra y no ganábamos nada.
 *
 * La salida es la opción `jwks` de `getClaims()`, que tiene precedencia sobre el
 * cache del cliente. El cache vive acá, en el módulo, que sí sobrevive entre
 * requests del mismo proceso. Con eso la validación queda 100% local.
 *
 * QUÉ PASA SI FALLA. Devuelve `null` y `getClaims()` se arregla solo: busca el
 * JWKS por su cuenta, y si tampoco puede, se cae a `getUser()` contra la red.
 * Más lento, pero nunca deja pasar a alguien sin verificar. Un problema de red
 * acá no es un agujero de seguridad, es una pérdida de velocidad.
 */

/** La clave del proyecto es asimétrica (ES256) y no rota seguido. 10 minutos es
    corto para una rotación y largo para que no se note en el request. */
const TTL_MS = 10 * 60 * 1000

type Jwks = { keys: { kty: string; key_ops: string[]; [k: string]: unknown }[] }

let cache: Jwks | null = null
let traidoEn = 0
/* Si llegan varias peticiones juntas con el cache frío, comparten UN pedido en
   vez de disparar uno cada una. */
let enVuelo: Promise<Jwks | null> | null = null

export async function jwksDelProyecto(): Promise<Jwks | null> {
  if (cache && Date.now() - traidoEn < TTL_MS) return cache
  if (enVuelo) return enVuelo

  enVuelo = (async () => {
    try {
      const r = await fetch(`${SUPABASE_URL()}/auth/v1/.well-known/jwks.json`, {
        /* Lo cachea este módulo, no el fetch de Next: el TTL de acá es el que
           manda y así el comportamiento es el mismo en dev que en producción. */
        cache: 'no-store',
      })
      if (!r.ok) return null

      const datos = (await r.json()) as Jwks
      /* Un JWKS vacío significa que el proyecto firma con el secreto HS256
         legacy. No se cachea: no sirve para validar nada. */
      if (!datos?.keys?.length) return null

      cache = datos
      traidoEn = Date.now()
      return cache
    } catch {
      return null
    } finally {
      enVuelo = null
    }
  })()

  return enVuelo
}
