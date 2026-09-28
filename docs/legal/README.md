# Documentos legales de Vexter

**Estado: BORRADORES para revisión de un abogado** (armados el 2026-09-28). No
se publican ni se firman hasta esa revisión.

| Documento | Para quién |
|---|---|
| [`politica-de-privacidad.md`](politica-de-privacidad.md) | Visitantes que chatean, usuarios del panel, y quien chatea en la web de un cliente |
| [`terminos-y-condiciones.md`](terminos-y-condiciones.md) | El negocio que contrata Vexter. Incluye la cláusula de encargado del tratamiento y un texto modelo para la web del cliente |

## Decisiones tomadas (Valentín, 2026-09-28)

- Titular: **persona física con monotributo** (Valentín Olivero).
- Retención de charlas y contactos: **12 meses** desde la última actividad.
- Contrato: **mensual, sin permanencia**; la baja rige al final del mes pagado.
- Jurisdicción: **tribunales de Córdoba**.

## Qué hay que hacer antes de publicar

Legal (con el abogado):
1. Revisar los dos borradores y resolver los `[REVISAR]`: transferencia a
   Estados Unidos (instrumento), datos de salud en consultorios, menores,
   limitación de responsabilidad, contrato de encargo firmado o no.
2. Inscribir las bases de datos en el Registro Nacional de Bases de Datos de la
   AAIP (artículo 21 de la Ley 25.326). Verificado en argentina.gob.ar el
   2026-09-28: **gratis, online por Trámites a Distancia (TAD) con clave
   fiscal nivel 2 o más, y no vence** (sólo se actualiza si cambia algo).
   Dos pasos: (a) "Inscribir un responsable de bases de datos personales
   privadas", que da el número de responsable; (b) "Inscripción de bases de
   datos privadas", una por base, que da el certificado con el número de
   inscripción (va en el punto 13 de la política). A confirmar con el abogado:
   cuántas bases declarar (en principio, los contactos del asistente propio de
   Vexter y las cuentas del panel) y si Vexter, como encargado, tiene que
   declarar algo de los datos de los visitantes de sus clientes (en principio
   los inscribe cada cliente, que es el responsable).

Valentín:
3. Completar los `[COMPLETAR]`: CUIT, domicilio, precio y topes del plan, medio
   de pago, plazos.
4. Un **mail de contacto que reciba correo**: vexter.com.ar no tiene MX.

Técnico (lo que prometen los textos y hoy no existe):
5. ~~**Borrado automático a los 12 meses**~~ **HECHO** (2026-09-28):
   `borrar_datos_vencidos()` corre con pg_cron todos los días a las 06:00 UTC,
   borra charla + lead + pedido de cada sesión sin actividad en 12 meses, el
   historial de ingresos de más de 12 meses y las invitaciones vencidas hace
   más de 30 días, y deja una fila en `borrados`. `pnpm probar:borrado`.
   Falta: el borrado a los 30 días de la baja de un cliente.
6. **Exportar los datos de un cliente** al darse de baja.
7. Publicar `/privacidad` y `/terminos` en vexter.com.ar y linkearlos desde el
   pie del sitio y desde el panel.
8. Un aviso de IA y el link a la privacidad **en el widget** (ojo: le quedan
   0,9 KB de presupuesto).
9. Opcional: pedir a Google el opt-out del registro de abuso de 30 días.
