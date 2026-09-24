/**
 * El home del panel. Por ahora es un cartel: la bandeja de tres columnas es el
 * PASO 5 de `odd/tasks/panel-central.md`, no este.
 *
 * Un paso a la vez: el 4 es sesión y sidebar, y ya está.
 */
export default function Bandeja() {
  return (
    <div className="p-8">
      <h1 className="text-xl">Bandeja</h1>
      <p className="text-muted mt-2 max-w-prose text-sm">
        Acá van los hilos de todos tus negocios, la conversación en el medio y la ficha del contacto
        a la derecha. Es el paso 5: la sesión y el sidebar ya funcionan.
      </p>
    </div>
  )
}
