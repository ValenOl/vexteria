/**
 * "iPhone · Safari" a partir del user agent de una sesión.
 *
 * Es orientativo, a propósito: alcanza para distinguir "la compu de la
 * recepción" de "un celular", que es para lo que sirve el historial. Un
 * parser completo de user agents sería una dependencia entera para eso.
 * Función pura: la usa el servidor al armar el Perfil.
 */
export function dispositivo(ua: string | null): string {
  if (!ua) return 'dispositivo desconocido'

  const sistema = /iPhone/.test(ua)
    ? 'iPhone'
    : /iPad/.test(ua)
      ? 'iPad'
      : /Android/.test(ua)
        ? 'Android'
        : /Windows/.test(ua)
          ? 'Windows'
          : /Mac OS X|Macintosh/.test(ua)
            ? 'Mac'
            : /Linux/.test(ua)
              ? 'Linux'
              : 'otro sistema'

  /* El orden importa: Edge y Opera dicen "Chrome", y Chrome dice "Safari". */
  const navegador = /Edg\//.test(ua)
    ? 'Edge'
    : /OPR\//.test(ua)
      ? 'Opera'
      : /Firefox\//.test(ua)
        ? 'Firefox'
        : /Chrome\//.test(ua)
          ? 'Chrome'
          : /Safari\//.test(ua)
            ? 'Safari'
            : null

  return navegador ? `${sistema} · ${navegador}` : sistema
}
