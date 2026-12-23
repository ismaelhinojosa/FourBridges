# Four Bridges — Manual de configuración y entrega de reservas

**Versión:** v10.2, integración de producción, correos personalizados y consulta normal. **Estado:** lista para revisión técnica y pruebas en staging; no activar reservas públicas todavía.

Este manual es para Julia o la persona administradora autorizada de Four Bridges. Ismael entrega el código y las pruebas con sus cuentas de prueba; no necesita acceder al Gmail corporativo, Google Cloud, proyecto de Vercel ni datos bancarios.

## 1. Qué incluye y qué falta

- Ya se probó en local solicitud → aprobación → transferencia simulada → evento Google Calendar/Meet → correo de confirmación → recordatorio.
- v10 conecta la base PostgreSQL, la cola de mensajes, Google Calendar, SMTP, los enlaces firmados, la protección antispam, las rutas de procesamiento y el selector de horarios. El formulario de contacto existente sigue disponible sin seleccionar una cita.
- Las reservas siguen desactivadas por defecto. Las 16 comprobaciones automatizadas de adaptadores, rutas y personalización usan servicios simulados, no credenciales reales. Falta validar la compilación del repositorio completo y ejecutar la migración y el flujo integral en staging con proveedores reales. No ejecutar el flujo comercial antes de esa validación.
- Los correos al cliente usan automáticamente el nombre indicado en la solicitud en español, inglés o portugués. En la prueba local, usar exclusivamente nombres ficticios: se guarda el nombre de prueba en SQLite para personalizar los mensajes, no se guardan el correo ingresado, teléfono ni mensaje. Los correos de pruebas siguen llegando solo a la dirección de prueba configurada.
- Una consulta normal sin horario usa el SMTP corporativo existente: un correo al equipo con los datos del formulario y Reply-To del cliente, sin crear evento, pago ni respuesta automática. En staging, con BOOKING_STAGE=staging, el formulario normal también redirige el correo al BOOKING_TEST_EMAIL y no incluye Reply-To; exige el SMTP de contacto de prueba. En local, una prueba explícita con datos ficticios envía un único correo al Gmail de prueba, sin usar la dirección ingresada como destinatario o Reply-To y sin guardar la consulta en SQLite. Si Gmail no está configurado, la prueba solo valida los datos.
- No se migran las reservas ficticias, archivos SQLite, tokens ni credenciales de las pruebas locales a producción.

### Decisiones que debe confirmar Four Bridges

1. Importe exacto, moneda e instrucciones de transferencia. Nunca solicitar pagos con datos de muestra.
2. Plazo para que la asesora apruebe una solicitud y plazo para que el cliente pague una vez aprobado (el código admite valores de 60 a 10080 minutos por etapa, limitados por la hora de consulta).
3. Protocolo para transferencias recibidas después del vencimiento, cancelaciones y cambios de fecha gestionados manualmente; una transferencia verificada **no** se vence automáticamente.
4. Tiempo de conservación de los datos de las solicitudes; revisar la información de privacidad del formulario, tratamiento de datos, proveedores y acceso.
5. Confirmar calendario exclusivo en el que estén registradas las citas y bloqueos reales. Si usan otro calendario para actividades que afectan su disponibilidad, decidir cómo incorporar esos bloqueos.
6. Elegir un servicio de tareas programadas con ejecución frecuente. Confirmar plan y costes antes de contratar.
7. Confirmar dirección corporativa remitente, buzón de la asesora y método de acceso SMTP autorizado.

Horario acordado: lunes a viernes de 13:00 a 20:00, Europe/Madrid, 50 minutos con 10 minutos de descanso, una asesora, citas hasta un mes por adelantado. Aprobación manual, pago después de aprobar, confirmación después de comprobar el ingreso, recordatorio una hora antes. La antelación mínima propuesta en el código es una hora: validar con Four Bridges.

## 2. Responsabilidades

| Ismael | Julia / Four Bridges |
|---|---|
| Código, pruebas con datos ficticios, revisión del PR | Revisar el PR y aprobar la configuración |
| Documentación de instalación, lógica y protección contra duplicados | Crear los proyectos corporativos y autorizar accesos |
| Entregar esquema SQL y pruebas reproducibles | Aplicar el esquema en una instancia de pruebas y validar |
| No recibir credenciales ni datos bancarios reales | Introducir secretos directamente en Vercel y aprobar el paso a producción |

## 3. Correo corporativo (SMTP)

La página ya tiene un formulario de contacto con su propia configuración. No reemplacen ni borren sus variables existentes. El sistema de reservas usará variables independientes, indicadas abajo.

### Opción A: cuenta de Google Workspace o Gmail autorizada

1. Iniciar sesión en la cuenta oficial, en una sesión privada gestionada por Julia.
2. Revisar la política de seguridad y el método de autenticación autorizado por la organización. Google recomienda OAuth cuando está disponible. Este adaptador usa SMTP autenticado; si la organización no admite contraseñas de aplicación, no debilitar la seguridad para habilitarlas. Utilizar un proveedor SMTP autorizado o acordar una integración OAuth de correo antes de activar.
3. Si la política permite contraseñas de aplicación, activar la verificación en dos pasos y abrir https://myaccount.google.com/apppasswords. Crear una contraseña de aplicación exclusiva, por ejemplo «Four Bridges reservas». No usar la contraseña habitual.
4. Configurar el host y puerto del proveedor: Gmail SMTP utiliza smtp.gmail.com con 465 (TLS directo) o 587 (STARTTLS obligatorio). En el adaptador se exige TLS y no se deshabilita la validación del certificado. Introducir la contraseña de aplicación sin espacios.
5. Configurar las siguientes variables de reserva, como secretos cuando proceda. El remitente debe estar autorizado por el proveedor. Buzón remitente y buzón de la asesora pueden coincidir.

| Variable | Contenido |
|---|---|
| BOOKING_SMTP_HOST | Host SMTP autorizado por el proveedor |
| BOOKING_SMTP_PORT | 465 o 587 |
| BOOKING_SMTP_USER | Cuenta SMTP autorizada |
| BOOKING_SMTP_PASS | Secreto SMTP, nunca la contraseña habitual |
| BOOKING_FROM_EMAIL | Correo corporativo remitente autorizado, sin nombre ni ángulos |
| BOOKING_ADMIN_EMAIL | Buzón corporativo donde llegan solicitudes y verificaciones de pago |

### Opción B: proveedor SMTP corporativo existente

Si Four Bridges ya usa otro proveedor SMTP, Julia puede reutilizar su servidor y autorización solo si el proveedor lo permite. Solicitar o generar credenciales exclusivas para reservas, con acceso limitado según el proveedor. No copiar los archivos gmail-test.json ni usar la cuenta personal de Ismael.

### Validaciones del correo antes de abrir reservas

- Utilizar una instancia de pruebas protegida, credenciales de prueba y destinatarios controlados por Julia; nunca enviar muestras a clientes reales.
- Verificar recepción de cada mensaje: acuse al cliente, revisión a la asesora, instrucciones de pago al cliente, revisión de transferencia a la asesora, rechazo o vencimiento cuando aplica, confirmación y recordatorio.
- Comprobar el remitente, la llegada a bandeja de entrada, enlaces correctos y funcionamiento en móvil.
- En la cuenta del dominio revisar SPF, DKIM y DMARC según las instrucciones del proveedor, sin sobrescribir registros DNS existentes a ciegas.
- Si Gmail rechaza la autenticación, revisar el estado de la contraseña de aplicación con la persona administradora. Si la entrega es incierta, revisar el buzón antes de reenviar. La aplicación no repite automáticamente una entrega incierta.
- Revocar las credenciales de prueba al cerrar las pruebas. No compartir contraseñas por chat, Git, capturas, correos ni consola.

Referencia oficial: https://support.google.com/accounts/answer/185833?hl=es

## 4. Google Calendar y Meet

1. Julia crea o utiliza un proyecto Google Cloud propiedad de Four Bridges (no FourBridges-Test de Ismael).
2. Habilitar Google Calendar API. Configurar Google Auth Platform, información de marca, público y permisos mínimos:
   - https://www.googleapis.com/auth/calendar.events.freebusy
   - https://www.googleapis.com/auth/calendar.events.owned
3. Determinar si el proyecto puede ser interno de Google Workspace según la organización. Para OAuth externo, configurar la publicación y verificación que corresponda. En modo externo «Prueba», un token con estos permisos caduca normalmente a los siete días: no es una configuración estable de producción.
4. Crear un cliente OAuth de tipo aplicación de escritorio. Descargar el JSON a una copia local privada de FourBridges en el equipo de Julia, como **.fourbridges-local/production-calendar-oauth.json**. Confirmar con git check-ignore .fourbridges-local/production-calendar-oauth.json que está excluido del repositorio.
5. En Google Calendar, seleccionar el calendario exclusivo oficial y copiar el ID exacto desde su configuración/integración. Confirmar que la cuenta que autorizará la app es propietaria del calendario y que contiene los bloqueos relevantes. No usar la palabra primary ni un calendario personal de pruebas.
6. Desde la raíz de la copia local privada de Julia, ejecutar:

~~~powershell
node scripts/fourbridges-calendar-production-auth.cjs
~~~

El comando pide confirmación explícita, el ID y muestra un enlace de autorización para que Julia lo autorice con la cuenta oficial. Esperar el final en PowerShell. No crea una cita ni escribe en Calendar; verifica la consulta de disponibilidad y guarda el refresh token localmente en **.fourbridges-local/production-calendar-token.json**. Guardar estos archivos de forma segura, no subirlos ni enviarlos a Ismael.

7. En Vercel introducir directamente los valores de ambos archivos:

| Variable | Valor del archivo |
|---|---|
| BOOKING_GOOGLE_CLIENT_ID | installed.client_id del JSON OAuth |
| BOOKING_GOOGLE_CLIENT_SECRET | installed.client_secret del JSON OAuth (Secret) |
| BOOKING_GOOGLE_REFRESH_TOKEN | refreshToken del JSON de token (Secret) |
| BOOKING_GOOGLE_CALENDAR_ID | calendarId del JSON de token |

No imprimir el contenido de los archivos ni pegar tokens en chat. Después de la configuración conservar las credenciales solo donde lo permita la política interna; revocar si se sospecha exposición. Confirmar que la cuenta oficial puede crear eventos privados y enlaces de Meet, y que un cliente externo puede solicitar acceso a la videollamada según la política del anfitrión.

Fuentes oficiales:
- https://developers.google.com/workspace/calendar/api/auth
- https://developers.google.com/identity/protocols/oauth2

## 5. Base de datos propuesta: Supabase PostgreSQL

No depende del disco de Vercel ni de la computadora de Ismael. Crear un proyecto separado, bajo la cuenta de Four Bridges, con región y condiciones aprobadas por la organización. Empezar por una instancia de staging sin datos reales.

1. Abrir **SQL Editor**, revisar y pegar db/fourbridges-booking-v1.sql. La migración crea un esquema privado, índice único de horarios activos, reservas, cola de correo y RPC protegida.
2. En la instancia vacía de staging, ejecutar db/fourbridges-booking-v1-tests.sql. Usa datos ficticios y termina con ROLLBACK. No ejecutarlo en la base de clientes reales. Confirmar que pasa y no deja filas. Los tests SQL aún no se han ejecutado en un servidor PostgreSQL real por parte de Ismael.
3. En Project Settings / API Keys, crear una secret key del servidor sb_secret_... Guardarla directamente en el proyecto Vercel de la instancia correspondiente. No publicar una clave service role/secret ni añadir prefijo NEXT_PUBLIC_.
4. Configurar BOOKING_DB_URL con la URL oficial del proyecto sin barra al final, y BOOKING_DB_SECRET con la clave secreta. La llamada de servidor usa el encabezado apikey; el navegador no tiene esa credencial.
5. Crear una instancia separada para producción solo tras aprobar staging. Revisar copias de seguridad y cómo inspeccionar cola y estados. No copiar SQLite ni datos ficticios a esa instancia.
6. Revisar las pruebas de permisos: la RPC se concede solo a service_role. El esquema privado no tiene acceso anon/authenticated. La secret key tiene privilegios elevados: rotar y mantenerla estrictamente en el servidor.

Referencias: https://supabase.com/docs/guides/getting-started/api-keys y https://supabase.com/docs/guides/database/functions.

## 6. Variables adicionales y bloqueo de lanzamiento

En Vercel, usar variables de entorno y marcar como sensibles las claves y contraseñas según corresponda. Crear un proyecto separado para staging, con acceso protegido y su propio despliegue de tipo Production de Vercel. El sistema exige NODE_ENV=production y VERCEL_ENV=production; los despliegues Preview no activan las reservas. Cada entorno necesita su propia base, calendario, origen, credenciales y secretos. En staging usar un calendario secundario de pruebas (ID terminado en @group.calendar.google.com), destinatario controlado, datos ficticios e instrucciones bancarias ficticias. Nunca enviar solicitudes de clientes reales en staging. No usar secretos oficiales en el fork de Ismael ni en la demo. El despliegue actual continúa sin reservas públicas.

| Variable | Contenido |
|---|---|
| BOOKING_ENABLED | **false** hasta terminar la validación y aprobar la apertura de nuevas solicitudes |
| BOOKING_PROCESSING_ENABLED | **false** hasta configurar el entorno correspondiente; true permite las decisiones y la cola aunque se suspendan solicitudes nuevas |
| BOOKING_STAGE | staging en el proyecto aislado de pruebas; live únicamente en el proyecto oficial al aprobar el lanzamiento |
| BOOKING_TEST_EMAIL | Solo staging: dirección controlada por Julia; todos los correos de reservas se redirigen aquí |
| BOOKING_ORIGIN | Origen HTTPS canónico de Four Bridges, sin barra final |
| BOOKING_ACTION_SECRET | Secreto aleatorio de 64 caracteres hex (enlaces firmados) |
| BOOKING_RATE_SECRET | Otro secreto aleatorio de 64 caracteres hex (limitación de solicitudes) |
| CRON_SECRET | Tercer secreto aleatorio independiente de 64 caracteres hex |
| BOOKING_PENDING_HOLD_MINUTES | Plazo aceptado por Four Bridges para aprobar |
| BOOKING_PAYMENT_HOLD_MINUTES | Plazo aceptado para verificar el pago |
| BOOKING_RETENTION_DAYS | Periodo validado de conservación |
| BOOKING_PRICE | Importe numérico exacto, p. ej. formato 80.00 (no es un precio acordado) |
| BOOKING_CURRENCY | Código de moneda acordado |
| BOOKING_TRANSFER_INSTRUCTIONS | Instrucciones bancarias reales revisadas por Julia |
| BOOKING_TURNSTILE_SITE_KEY | Clave pública del widget Turnstile |
| BOOKING_TURNSTILE_SECRET | Clave privada de la protección antispam |

Para generar cada secreto individualmente en la computadora de Julia (copiar a Vercel sin compartir el resultado):

~~~powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
~~~

Ejecutar tres veces y usar un valor diferente para cada variable. No exportar ni enviar las variables a Ismael. No incluir estas variables en un .env rastreado por Git.

Ref.: https://vercel.com/docs/environment-variables/sensitive-environment-variables.

## 7. Protección antispam y programador de recordatorios

### Protección antispam
1. Julia crea un widget de Cloudflare Turnstile en su cuenta autorizada. Agrega únicamente el hostname canónico del entorno correspondiente (sin https ni ruta).
2. Copia la site key a BOOKING_TURNSTILE_SITE_KEY y la secret key a BOOKING_TURNSTILE_SECRET; nunca comparte esta última. El servidor valida el token, hostname y acción. Si el widget falla, las reservas quedan bloqueadas y sigue disponible el formulario de contacto sin horario.
3. Probar una solicitud válida, token ausente, inválido y reutilizado. Confirmar que el navegador carga el widget. Si existe una política CSP del sitio, revisarla para permitir el dominio de Turnstile sin desactivar las demás protecciones.

Referencia: https://developers.cloudflare.com/turnstile/get-started/server-side-validation/

### Procesamiento de correo y recordatorios
El worker local no se sube como un proceso permanente. La cola PostgreSQL del servidor guarda los mensajes y su fecha de envío. Configurar un programador autorizado que invoque GET /api/booking/jobs cada minuto y GET /api/booking/maintenance diariamente, usando el origen HTTPS canónico y Authorization: Bearer seguido del valor CRON_SECRET. El primer endpoint procesa hasta un mensaje por invocación; revisar la latencia de entrega bajo carga y aumentar capacidad en una revisión técnica si fuera necesario. El segundo expira solicitudes y elimina registros vencidos según las reglas de retención. No añadir una programación de alta frecuencia sin revisar el plan y las opciones de la cuenta.

Según la documentación actual de Vercel, los Cron Jobs de Hobby tienen un mínimo de una ejecución diaria, lo que no sirve para recordatorios una hora antes. Pro/Enterprise permiten frecuencia por minuto; Vercel recomienda revisar Schedules para tareas nuevas. Si el plan no permite la precisión necesaria, contratar o configurar un programador adecuado con aprobación de Four Bridges. No crear servicios pagados sin autorización.

Si el plan y la protección de acceso del proyecto lo permiten, una opción es integrar estas entradas en el archivo vercel.json del proyecto (conservar cualquier otra configuración):
~~~json
{"crons":[{"path":"/api/booking/jobs","schedule":"* * * * *"},{"path":"/api/booking/maintenance","schedule":"0 3 * * *"}]}
~~~
El horario de mantenimiento está en UTC; no afecta la hora local de la cita. Vercel utiliza CRON_SECRET para autorizar sus invocaciones; comprobarlo en el entorno de pruebas. Si usan un programador externo, autenticar cada invocación sin exponer el secreto en la URL.

Se debe comprobar que solo el programador autorizado pueda consultar la cola, que no existan envíos antes de su hora, que una ejecución reanudada recupere tareas vencidas antes de la cita y que los mensajes ambiguos queden para revisión manual. No prometer entrega al minuto exacto; verificar la precisión real del programador y Gmail.

Ref.: https://vercel.com/docs/cron-jobs/usage-and-pricing

## 8. Checklist antes del despliegue definitivo

- [ ] PR de reservas separado del PR visual ya fusionado. Revisión por Julia.
- [x] Integración de rutas públicas y administración por enlaces implementada; estado desactivado por defecto.
- [x] 16 comprobaciones automatizadas de adaptadores, rutas y personalización simuladas.
- [ ] Pruebas SQL en staging, concurrencia dos solicitudes mismo horario, bloqueo real de Calendar.
- [ ] Pruebas del flujo con credenciales corporativas aisladas/destinatarios controlados.
- [ ] Formulario y correos en español, inglés y portugués; móvil y desktop; teléfono y Google Meet.
- [ ] Captcha/limitación, tokens no reutilizables por estado y confirmaciones explícitas POST; ninguna acción al solo abrir un enlace.
- [ ] Instrucciones, importe, plazo de transferencia y conservación aprobados.
- [ ] Ninguna credencial, archivos SQLite, datos personales ni scripts de instalación descargados rastreados por Git.
- [ ] Programador real probado, incluida entrega del recordatorio con la computadora apagada.
- [ ] Plan de contingencia aprobado para pago recibido sin cita, caída de Google/SMTP, duplicados y cambios de fecha manuales.
- [ ] Compilación, lint y pruebas del repositorio completo; deploy protegido y prueba de regresión del formulario de contacto.
- [ ] Activación expresamente aprobada por Julia. Solo entonces configurar el flag y redeploy según el código integrado.

## 9. Prueba integral y operación de Julia

1. Revisar la compilación y el PR. Configurar staging aislado con todas las variables (BOOKING_STAGE=staging, BOOKING_PROCESSING_ENABLED=true, BOOKING_ENABLED=true). No copiar las variables de staging al proyecto oficial. Verificar el programador y desplegar.
2. Desde el sitio protegido elegir un horario, completar datos ficticios y captcha. Verificar acuse y correo de revisión en BOOKING_TEST_EMAIL. Abrir el enlace HTTPS de revisión. La página solicita una acción explícita; solo abrir el enlace no modifica la solicitud. Si se recarga la página de gestión, reabrir el enlace original del correo.
3. Aprobar horario: debe llegar instrucción de pago ficticia y correo para verificar transferencia. Marcar la verificación solo cuando corresponda a la prueba; comprobar que crea un único evento de 50 minutos con Meet, sin invitados automáticos. Probar también el modo teléfono, rechazo, vencimiento y bloqueos en el calendario.
4. Verificar que llega la confirmación y un recordatorio aproximadamente una hora antes, sin tener la computadora encendida. No usar un correo real de cliente ni transferir dinero.
5. Revisar bandeja y la cola privada, incluyendo estados uncertain. No reenviar automáticamente un correo de entrega incierta: comprobar la bandeja primero. Si un evento fue modificado, eliminado o su enlace cambió, el sistema evita enviar confirmación o recordatorio obsoleto; Julia debe gestionar el cambio y el aviso manualmente. Cualquier pago verificado sin evento confirmado requiere revisión inmediata.
6. Mantener el importe, moneda e instrucciones estables mientras existan solicitudes activas o pagadas. La v10 usa los valores vigentes de la configuración; si se necesitan tarifas variables, implementar registro del precio acordado por cita antes de cambiarlos.
7. Una vez aprobadas todas las pruebas, preparar el entorno oficial con base y secretos propios, primero con BOOKING_ENABLED=false. Confirmar origen, cuentas oficiales, privacidad, precio y programador. Con aprobación expresa, activar BOOKING_PROCESSING_ENABLED=true y BOOKING_ENABLED=true, BOOKING_STAGE=live y volver a desplegar. Revisar inmediatamente sitio, formularios y cola.

Para suspender nuevas solicitudes, desactivar BOOKING_ENABLED y volver a desplegar conservando BOOKING_PROCESSING_ENABLED=true y el resto de las variables válidas: las decisiones y la cola de citas ya recibidas siguen disponibles. En caso de incidente que exija detener también decisiones y envíos, desactivar BOOKING_PROCESSING_ENABLED y acordar seguimiento manual de todos los pagos y citas. No eliminar la base ni revocar credenciales en medio de una cita sin plan de continuidad.

**Diagnóstico técnico (solo personal autorizado):** en el SQL Editor de la base correspondiente, consultar los estados de la cola sin exponer datos del cliente:
~~~sql
SELECT state, count(*) FROM fb_booking.outbox GROUP BY state;
SELECT id, reservation_id, state FROM fb_booking.outbox WHERE state='uncertain';
~~~
Revisar cada estado incierto antes de tomar decisiones; no editar filas ni reenviar sin confirmar el resultado del proveedor. La reprogramación, conciliación especial, contabilidad y reembolsos no se automatizan en v10.

**Entrega:** este documento no contiene secretos. Actualizarlo junto con el PR final. Solo Julia o una persona administradora autorizada debe configurar cuentas y aprobar la activación.
