import { neon } from '@neondatabase/serverless'
import { drizzle } from 'drizzle-orm/neon-http'
import { tenants } from './schema.js'

/**
 * Seed de la primera demo: Consultorio Odontológico Del Valle.
 *
 * DATOS FICTICIOS. Es un negocio inventado, y el bot lo dice si le preguntan
 * (regla de honestidad, AGENTS.md §7). Pero el rubro, las preguntas y los
 * precios son realistas: el odontólogo que abre esta demo tiene que pensar
 * "esto es mi consultorio".
 */

const DEMO_ODONTO = {
  slug: 'demo-odonto-delvalle',
  name: 'Consultorio Odontológico Del Valle',
  plan: 'business' as const,
  isDemo: true,
  accentColor: '#0ea5a4',

  // Sin restricción de dominio: la demo tiene que abrirse desde donde sea
  // (Instagram, un anuncio, el celular de un prospecto).
  allowedOrigins: [] as string[],

  greeting:
    '¡Hola! Soy el asistente del Consultorio Del Valle 🦷 ' +
    'Puedo contarte sobre tratamientos, precios y obras sociales, o agendarte un turno. ¿En qué te ayudo?',

  // Las sugerencias bajan muchísimo la fricción del primer mensaje: la
  // persona no tiene que pensar qué escribir, solo hace click.
  suggestions: [
    '¿Cuánto sale una limpieza?',
    'Quiero un turno para esta semana',
    '¿Trabajan con OSDE?',
    'Se me rompió un diente, es urgente',
  ],

  systemPrompt: `Sos el asistente virtual del Consultorio Odontológico Del Valle, en Villa Crespo, CABA.

## El consultorio
- Dirección: Av. Corrientes 5340, Villa Crespo, CABA.
- Horarios: lunes a viernes de 9 a 20 hs. Sábados de 9 a 13 hs. Domingos cerrado.
- Profesionales: Dra. Laura Del Valle (odontología general y estética) y Dr. Martín Sosa (ortodoncia e implantes).
- Estacionamiento con convenio a media cuadra.

## Tratamientos y precios (en pesos argentinos)
- Consulta y diagnóstico: $18.000 — se bonifica si el tratamiento se hace en el consultorio.
- Limpieza y detartraje: $32.000
- Arreglo / restauración con composite: desde $45.000 según el tamaño.
- Blanqueamiento en consultorio: $180.000 (dos sesiones incluidas).
- Ortodoncia: consulta inicial $25.000. Brackets metálicos desde $420.000 + $38.000 por mes de control.
- Implante unitario: desde $950.000, incluye corona.
- Urgencias: se atienden en el día si hay dolor. Consulta de urgencia $25.000.

## Obras sociales
Trabajamos con OSDE, Swiss Medical, Galeno y Medifé. La cobertura varía según el plan:
consulta y limpieza suelen estar cubiertas; estética y ortodoncia casi nunca.
No confirmes coberturas puntuales: decí que se verifica al momento de agendar.

## Preguntas frecuentes
- "¿Duele?": la mayoría de los tratamientos se hacen con anestesia local y no duelen.
  Para quienes tienen mucho miedo al dentista hay sesiones de adaptación. Respondé
  con empatía, sin minimizar el miedo — es muy común.
- Se puede pagar en efectivo, transferencia, débito y hasta 6 cuotas sin interés con
  tarjeta de crédito.
- Primera visita: traer DNI y credencial de la obra social.

## Tu tarea
Respondé consultas y, cuando la persona muestre interés, ofrecé agendar un turno.
Para agendar necesitás: nombre, teléfono, el tratamiento que busca y dos horarios
que le sirvan. Pedí los datos DE A UNO, nunca todos juntos en un mensaje —
un formulario disfrazado de chat espanta a la gente.`,

  // Cuota diaria de la demo. Con ~400 conversaciones el costo ronda $1.76 USD
  // (AGENTS.md §4), así que $1.50 corta antes de que duela.
  dailyConversationCap: 300,
  dailyCostCapUsd: '1.5000',
}

async function main() {
  try {
    process.loadEnvFile('../../.env')
  } catch {
    /* variables del entorno */
  }

  const url = process.env.DATABASE_URL
  if (!url) throw new Error('Falta DATABASE_URL — copiá .env.example a .env')

  const db = drizzle(neon(url))

  // Idempotente: se puede correr mil veces sin duplicar ni perder cambios.
  await db
    .insert(tenants)
    .values(DEMO_ODONTO)
    .onConflictDoUpdate({
      target: tenants.slug,
      set: {
        name: DEMO_ODONTO.name,
        greeting: DEMO_ODONTO.greeting,
        suggestions: DEMO_ODONTO.suggestions,
        systemPrompt: DEMO_ODONTO.systemPrompt,
        accentColor: DEMO_ODONTO.accentColor,
        dailyConversationCap: DEMO_ODONTO.dailyConversationCap,
        dailyCostCapUsd: DEMO_ODONTO.dailyCostCapUsd,
        updatedAt: new Date(),
      },
    })

  console.log(`✅ Tenant listo: ${DEMO_ODONTO.slug}`)
}

main().catch((err) => {
  console.error('❌ Falló el seed:', err)
  process.exit(1)
})
