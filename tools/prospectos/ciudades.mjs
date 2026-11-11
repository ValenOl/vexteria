/**
 * La rotación: un día por ciudad, en este orden, y vuelve a empezar.
 * Para sumar una ciudad, agregala acá. El centro se saca de Google Maps
 * (clic derecho sobre el centro de la ciudad, copia "lat, lng").
 *
 * `radio` en metros: alcanza la ciudad sin meterse en la de al lado.
 */
export const CIUDADES = [
  { nombre: 'Córdoba', pais: 'AR', centro: [-31.4201, -64.1888], radio: 15000 },
  { nombre: 'Buenos Aires', pais: 'AR', centro: [-34.6037, -58.3816], radio: 12000 },
  { nombre: 'San Miguel de Tucumán', pais: 'AR', centro: [-26.8083, -65.2176], radio: 10000 },
  { nombre: 'Rosario', pais: 'AR', centro: [-32.9442, -60.6505], radio: 12000 },
  { nombre: 'Mendoza', pais: 'AR', centro: [-32.8895, -68.8458], radio: 12000 },
  { nombre: 'La Plata', pais: 'AR', centro: [-34.9215, -57.9545], radio: 10000 },
  { nombre: 'Mar del Plata', pais: 'AR', centro: [-38.0055, -57.5426], radio: 10000 },
  { nombre: 'Salta', pais: 'AR', centro: [-24.7821, -65.4232], radio: 10000 },
  { nombre: 'Santa Fe', pais: 'AR', centro: [-31.6107, -60.6973], radio: 10000 },
  { nombre: 'Neuquén', pais: 'AR', centro: [-38.9516, -68.0591], radio: 10000 },
  { nombre: 'Montevideo', pais: 'UY', centro: [-34.9011, -56.1645], radio: 12000 },
  { nombre: 'Asunción', pais: 'PY', centro: [-25.2637, -57.5759], radio: 12000 },
  { nombre: 'Santiago', pais: 'CL', centro: [-33.4489, -70.6693], radio: 12000 },
]

/* Rubros donde el asistente rinde: les preguntan lo mismo todo el día y
   trabajan con turnos o visitas. El nombre exacto elige la demo del mail. */
export const RUBROS = ['inmobiliaria', 'clinica odontologica', 'clinica de estetica', 'clinica veterinaria']
