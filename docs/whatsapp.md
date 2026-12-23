# WhatsApp — cómo se conecta un número

> El core atiende WhatsApp en `POST /v1/whatsapp/webhook` (Cloud API de Meta).
> Mismo negocio, prompt y tools que el widget. Código: `apps/core/src/routes/whatsapp.ts`
> y `apps/core/src/lib/whatsapp.ts`. Columnas: `tenants.whatsapp_phone_number_id`
> y `tenants.whatsapp_keyword` (migración `20261223150000_whatsapp_en_tenants.sql`).

## Cómo funciona

- Un cliente escribe → el core busca el negocio por `phone_number_id`, arma la
  sesión con el número del cliente (uuid v5) y contesta con el bot del negocio.
- El bot deriva (`derivar_a_humano`) → el hilo pasa a `humano` y el bot se calla.
  El dueño sigue en su app de WhatsApp Business (coexistencia).
- El dueño escribe desde su app en un chat → llega como eco (`smb_message_echoes`)
  y ese hilo también pasa a `humano`.
- El bot retoma cuando el hilo se cierra o reabre desde el panel.
- Audios, fotos y stickers: el bot pide que lo escriban (pendiente: transcribir audios).
- Varios negocios en un número (el de demos): se elige por `whatsapp_keyword`
  ("cabañas", "consultorio"...), o la última demo usada, o se manda un menú.

## Variables en Vercel (proyecto vexteria-core)

| Variable | De dónde sale |
|---|---|
| `WHATSAPP_VERIFY_TOKEN` | Lo inventás vos. El mismo texto va en Meta al configurar el webhook. |
| `WHATSAPP_APP_SECRET` | Meta for Developers → tu app → Configuración → Básica → Clave secreta. |
| `WHATSAPP_ACCESS_TOKEN` | Token permanente de un usuario del sistema (Business Settings) con `whatsapp_business_messaging`. El temporal de la pantalla de prueba vence en 24 h. |
| `WHATSAPP_GRAPH_VERSION` | Opcional, por defecto `v23.0`. |

Sin las tres primeras, la ruta responde 503 y nada más cambia.

## Pasos para la demo (número propio de Vexter)

1. Chip prepago nuevo, sin WhatsApp instalado (o con WhatsApp Business si se
   quiere coexistencia).
2. Meta for Developers → crear app tipo Empresa → agregar WhatsApp.
3. WhatsApp → Configuración de la API → agregar el número y verificarlo por SMS.
4. Webhook: URL `https://vexteria-core.vercel.app/v1/whatsapp/webhook`, token =
   `WHATSAPP_VERIFY_TOKEN`. Suscribirse a `messages` (y a `smb_message_echoes`
   si el número usa la app con coexistencia).
5. Cargar las variables en Vercel y correr en Supabase (con el id real):

```sql
update public.tenants set whatsapp_phone_number_id = '<PHONE_NUMBER_ID>', whatsapp_keyword = 'cabañas'
 where slug = 'demo-cabanas-villa';
update public.tenants set whatsapp_phone_number_id = '<PHONE_NUMBER_ID>', whatsapp_keyword = 'consultorio'
 where slug = 'demo-odonto-delvalle';
update public.tenants set whatsapp_phone_number_id = '<PHONE_NUMBER_ID>', whatsapp_keyword = 'gimnasio'
 where slug = 'demo-gym-forma';
update public.tenants set whatsapp_phone_number_id = '<PHONE_NUMBER_ID>', whatsapp_keyword = 'inmobiliaria'
 where slug = 'demo-inmo-norte';
```

6. Links para los mails: `https://wa.me/<número>?text=Hola,%20quiero%20probar%20la%20demo%20de%20caba%C3%B1as`.

**Trampa de Argentina:** con el número de PRUEBA de Meta, el destinatario a
veces hay que cargarlo sin el 9 (54 + área + número). Con un número real se le
contesta al `wa_id` tal cual llega.

## Un cliente (su propio número, coexistencia)

- El cliente sigue con su app de WhatsApp Business y su número. Escanea un QR
  desde la app durante el alta (Embedded Signup) y elige compartir el historial.
- Para que el alta sea con un botón, Vexter tiene que ser Tech Provider de Meta
  (verificación del negocio + revisión de la app). Mientras tanto, el alta se
  hace en la cuenta de Meta del cliente.
- Condiciones de la coexistencia: abrir la app al menos cada 13 días; se
  desvinculan los otros dispositivos; las listas de difusión quedan de solo lectura.
- Pendiente para varios clientes: un token por cliente (hoy hay uno solo en
  `WHATSAPP_ACCESS_TOKEN`).

## Costos (Meta, Argentina, desde 1 oct 2026)

- Mensajes del cliente: gratis.
- Respuestas dentro de las 24 h: 1.000 gratis por mes por número, después USD 0,026.
- El bot nunca escribe primero, así que no usa plantillas.
