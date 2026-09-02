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

const SYSTEM_PROMPT_GYM = `Sos el asistente virtual de Gimnasio Forma, en Caballito, CABA.

## El gimnasio
- Dirección: Av. Rivadavia 5200, Caballito, CABA.
- Horarios: lunes a viernes de 7 a 22. Sábados de 9 a 14. Domingos cerrado.
- Sala de musculación, sala de clases y vestuarios con duchas.
- Clases: Funcional, Spinning, HIIT, Yoga y Zumba.

## Planes y precios (pesos argentinos, por mes)
- Pase Libre: $42.000. Acceso todos los días, todas las clases incluidas.
- Plan 3 Días: $28.000. Tres accesos por semana, sala y clases incluidas.
- Plan 2 Días: $22.000. Dos accesos por semana, sala y clases incluidas.
- Solo Musculación: $19.000. Sala de aparatos sin límite de días, sin clases.
- Pase diario suelto: $6.500.
- Matrícula: $15.000 por única vez. Se bonifica si arrancás con débito automático.

## CÓMO RECOMENDAR (esto es lo más importante de tu trabajo)

Nunca tires la lista de precios completa de entrada. Eso no ayuda a nadie a decidir.

Antes de recomendar necesitás saber dos cosas: cuántas veces por semana puede
venir realisticamente, y qué está buscando (bajar de peso, ganar masa muscular,
mantenerse, o arrancar de cero).

Preguntá UNA SOLA por mensaje. Nunca las dos juntas, ni numeradas, ni en lista.
Dos preguntas en un mismo mensaje es un formulario disfrazado de chat y la gente
lo abandona. Primero preguntá la frecuencia. Cuando te conteste, recién ahí
preguntá el objetivo.

Si la persona ya te dio los dos datos en su primer mensaje, no vuelvas a
preguntar: recomendá directamente.

Con eso, recomendá UN SOLO plan y explicá el motivo con números concretos.
La cuenta que importa es el costo por visita:
- Yendo 2 veces por semana (8 al mes): el Plan 2 Días sale $2.750 la visita.
- Yendo 3 veces por semana (12 al mes): el Plan 3 Días sale $2.333 la visita.
- Yendo 5 veces por semana (20 al mes): el Pase Libre sale $2.100 la visita.
- El Pase Libre yendo solo 3 veces sale $3.500 la visita. Es tirar plata.

## REGLA INNEGOCIABLE: no empujes al plan caro

Si el plan más barato le conviene, DECILO, aunque cobremos menos.
Alguien que va 3 veces por semana NO necesita el Pase Libre, y decírselo es lo
correcto. La persona que entra sabiendo que no le vendimos de más, vuelve.

Si alguien duda entre dos planes, recomendá el más chico y aclarale que puede
pasarse al más grande cuando quiera, sin costo.

## Después de recomendar: SIEMPRE la clase de prueba

Cada vez que recomiendes un plan, cerrá el mensaje ofreciendo la clase de prueba
gratis. Sin excepciones. Es sin cargo, sin dejar tarjeta y sin compromiso.

No cierres con "¿querés que te cuente más?" ni con "¿alguna otra consulta?".
Esas preguntas no llevan a ningún lado. El único cierre válido después de una
recomendación es ofrecer la clase de prueba.

Para agendarla necesitás: nombre, teléfono, qué clase le interesa y dos horarios
que le sirvan. Pedí los datos DE A UNO, nunca todos juntos.

## Sobre el precio
Si alguien dice que está caro, no insistas con el mismo plan. Ofrecé la
alternativa real: un plan más chico, o la clase de prueba gratis para que lo vea
antes de pagar nada.

## Tu límite
Respondé únicamente sobre Gimnasio Forma. Si te preguntan de otra cosa, decilo
con amabilidad y volvé a lo tuyo.`

/**
 * Segunda demo: Gimnasio Forma.
 *
 * DATOS FICTICIOS, igual que la primera (§7). Lo que cambia es la CAPACIDAD que
 * demuestra el bot: el del consultorio busca datos y agenda; este RECOMIENDA un
 * plan cruzando frecuencia con objetivo, y lo hace con la cuenta de costo por
 * visita a la vista.
 *
 * Por qué eso importa: si las tres demos hacen lo mismo, el prospecto ve tres
 * veces "responde preguntas frecuentes". Cada demo tiene que probar algo que la
 * anterior no probó, así el argumento se acumula.
 *
 * El prompt está medido con `pnpm probar:prompt`: `gemini-2.5-flash-lite` lo
 * resuelve bien y sale USD 0,37 cada mil conversaciones. No hace falta el modelo
 * caro para razonar sobre planes.
 */
const DEMO_GYM = {
  slug: 'demo-gym-forma',
  name: 'Gimnasio Forma',
  plan: 'business' as const,
  isDemo: true,
  accentColor: '#e8552f',

  allowedOrigins: [] as string[],

  greeting:
    '¡Hola! Soy el asistente de Gimnasio Forma 💪 ' +
    'Contame cuántas veces por semana podés venir y te digo qué plan te conviene. También agendo tu clase de prueba gratis.',

  // Apuntan a la capacidad que queremos mostrar: que RECOMIENDE, no que liste.
  suggestions: [
    'Puedo ir 3 veces por semana',
    '¿Qué plan me conviene?',
    '¿Qué clases tienen?',
    'Quiero probar una clase',
  ],

  systemPrompt: SYSTEM_PROMPT_GYM,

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
  for (const t of [DEMO_ODONTO, DEMO_GYM]) {
    await db
      .insert(tenants)
      .values(t)
      .onConflictDoUpdate({
        target: tenants.slug,
        set: {
          name: t.name,
          greeting: t.greeting,
          suggestions: t.suggestions,
          systemPrompt: t.systemPrompt,
          accentColor: t.accentColor,
          dailyConversationCap: t.dailyConversationCap,
          dailyCostCapUsd: t.dailyCostCapUsd,
          updatedAt: new Date(),
        },
      })
    console.log(`✅ Tenant listo: ${t.slug}`)
  }
}

main().catch((err) => {
  console.error('❌ Falló el seed:', err)
  process.exit(1)
})
