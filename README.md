# HVAC YAN

Gestión de clientes y servicios HVAC en Puerto Rico. Producción: https://hvac-yan.vercel.app

## Arquitectura real

React 18 + TypeScript, Vite 6, Tailwind 3, React Router 7 en modo SPA.
Supabase Auth y PostgreSQL con RLS por propietario; cuatro Edge Functions Deno.
Google Calendar OAuth con renovación de tokens en el servidor. Vercel publica la SPA mediante su integración Git con GitHub.
Vitest, Playwright y PostgreSQL/WASM (PGlite) solo para desarrollo/pruebas.

Los incrementos de Vite/Vitest/Router corrigen avisos de seguridad detectados por npm audit. No se cambió de framework ni se agregó un servicio de pago.

## Desarrollo

Node 24 LTS y npm. En Windows usa los ejecutables .cmd si PowerShell bloquea los wrappers .ps1; no necesitas debilitar la política del equipo.

```powershell
npm.cmd ci
Copy-Item .env.example .env.local
npm.cmd run dev
```

Completa las tres variables públicas de [.env.example](.env.example):
VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, VITE_GOOGLE_CLIENT_ID.
No uses la clave service_role, client_secret ni refresh tokens en variables VITE_*: Vite las incluye en el navegador.
El acceso público no permite crear cuentas desde la app; crea/invita usuarios desde Supabase.

## Flujos y reglas

- Cliente: nombre, teléfono, cantidad y frecuencia requeridos; email, dirección, notas y precio opcionales.
- Se elige **último** o **próximo** mantenimiento. Solo una fecha es editable; la otra se calcula con meses de calendario.
- El cliente y su primera visita se crean en una transacción. Un UUID por formulario permite reintentar sin crear otro cliente.
- Pendiente amarillo (Google color 5), confirmado azul (1), completado verde (2), cancelado rojo (4).
- Una visita pendiente nueva se envía como evento de día completo. Al confirmar se pide fecha, llegada, duración (0.5–12 h en pasos de 30 min) y precio; se muestra la hora de fin.
- Confirmados permiten **Estado → Cambiar fecha y hora**. Cambiar a pendiente conserva el evento y su hora, cambiando a amarillo.
- Horario siempre America/Puerto_Rico (UTC−04:00), aunque el dispositivo use otra zona. Cruces de medianoche conservan la fecha final correcta.
- Cambiar día completo ↔ horario borra explícitamente los campos incompatibles del PATCH.
- Nuevos eventos usan ID derivado del mantenimiento. Un POST repetido con 409 repara el mismo evento mediante PATCH.
- Un fallo de Google después de guardar el cliente muestra advertencia; no pide registrar el cliente otra vez.
- Al completar se actualiza cliente, se crea la próxima visita atómicamente y se intenta enviarla al calendario.
- Los ingresos mensuales suman solo completados por **completed_at en PR**, no por la fecha originalmente programada. Cada servicio tiene su precio.
- Desactivar conserva historial. Reportes conservan registros de clientes inactivos; Inicio oculta sus visitas abiertas.
- Ice Glass / Midnight Glass / Sistema se guardan en el navegador, con seguimiento del sistema, foco visible, ventanas accesibles y estilos sólidos al imprimir.

## Calendar: conexión y teléfono

En Configuración conecta Google, luego **Verificar / elegir calendario**. La app verifica credenciales y lista calendarios con permiso de escritura; un ID guardado por sí solo no se presenta como conexión verificada.
Selecciona el mismo calendario que tienes visible/sincronizado en Google Calendar del teléfono.
Las citas sin hora aparecen arriba, como eventos de día completo. No se puede comprobar desde esta app si el teléfono tiene desactivado un calendario.

**Traer cambios de Google** actualiza fecha/hora/duración de eventos ya enlazados, solo del propietario autenticado. Eventos eliminados se marcan cancelados manteniendo el enlace, para no recrearlos silenciosamente.
Los eventos personales no enlazados no se modifican. Una duración externa fuera de los intervalos admitidos produce error visible.
Desconectar revoca las credenciales; no borra eventos existentes.
Los eventos anteriores conservan su calendario original al seleccionar otro para nuevas citas.

Google Cloud debe permitir:
- https://hvac-yan.vercel.app/auth/google/callback
- El callback exacto del entorno local/preview cuando se use OAuth allí.

Supabase Auth debe permitir /reset-password en el origen utilizado. Nunca registres códigos OAuth ni tokens en consola.

## Base de datos y funciones: despliegue manual

Proyecto existente: mgydybjgeupywvvmoyot. No ejecutar seed ni crear clientes/eventos de prueba en producción.
La migración V2 añade dirección opcional, duración, RPC atómica y verificación de propietario al completar; elimina acceso de usuarios a logs de automatización que contienen totales privados.
No modifica migraciones históricas ni borra datos.

```powershell
supabase.cmd login
supabase.cmd link --project-ref mgydybjgeupywvvmoyot
supabase.cmd db push --remote --dry-run
# Revisa que SOLO aparezcan las migraciones previstas, destino y SQL; después:
supabase.cmd db push --remote
supabase.cmd functions deploy google-auth calendar-sync daily-check monthly-report --remote=mgydybjgeupywvvmoyot --use-api --no-verify-jwt
```

Se conserva verify_jwt=false del despliegue existente: google-auth/calendar-sync validan el JWT con auth.getUser dentro de la función; los jobs requieren la clave de servicio. No son endpoints sin autenticación.
No uses --prune. CI nunca aplica migraciones, ejecuta cron ni despliega funciones.

Para un proyecto **nuevo**, el baseline histórico tiene una constraint de execution_logs con expresión inválida en CREATE TABLE. El proyecto existente usa la equivalente job_date. No ejecutar ese baseline sin revisión en un proyecto vacío; obtener primero un baseline SQL válido del esquema desplegado y reconciliar su historial manualmente. La suite PGlite adapta esa única diferencia en memoria y no pretende certificar un bootstrap Supabase completo.

## Secretos y automatización

Solo en Supabase Secrets:
- GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET.
- SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY los proporciona Supabase.
- RESEND_API_KEY y REPORT_FROM_EMAIL únicamente si se desea email; no hacen falta para ver/imprimir reportes en la app. El remitente debe estar autorizado por el proveedor.

Cron existente: daily-check diario; monthly-report el día 1 a las 11:00 UTC (7 a. m. PR).
daily-check conserva visitas abiertas, incluso vencidas. monthly-report calcula el **mes anterior y cada propietario por separado**, escapa HTML y verifica el envío. Usa una clave de idempotencia por usuario/mes y logs de éxito; no promete entrega al buzón.
Si falta RESEND_API_KEY el job devuelve skipped, no un falso éxito de envío. Actualmente esa clave no está configurada.
No se envían recordatorios por WhatsApp/SMS: los enlaces abren la conversación/llamada del usuario.

## Verificación reproducible

```powershell
npm.cmd ci
npm.cmd run lint
npm.cmd test
npm.cmd run test:db
npm.cmd audit --audit-level=high
npm.cmd run build
npx.cmd playwright install chromium
npm.cmd run test:e2e
```

lint es el chequeo TypeScript estricto existente (no se presenta como ESLint).
test:db usa PostgreSQL/WASM temporal, prueba la migración/RLS/RPC y nunca conecta al servidor.
test:e2e inicia un servidor separado con host Supabase ficticio; intercepta Auth, PostgREST, Edge y Google, bloquea service workers y cualquier destino inesperado.
Cubre las cuatro pantallas a 360/390/768/1024/1440/1920 en claro/oscuro, sistema/reduced-motion, confirmación/reprogramación/estados/precio, fallos, dirección opcional, teclado, preferencias y print.
Capturas y trazas quedan en artifacts/ y test-results/, ignorados por Git. No son pruebas de entrega a un teléfono.

El smoke opcional scripts/smoke-readonly.mjs requiere variables SMOKE_EMAIL/SMOKE_PASSWORD y VITE_* en el entorno; inicia sesión, lee datos propios/lista Google/eventos existentes y cierra solo esa sesión. No guarda credenciales, crea visitas ni envía correos. No lo ejecuta CI.

## CI/CD y protección

[CI](.github/workflows/ci.yml) corre en push main, PR a main y manual: Node 24 LTS, npm ci, TypeScript, Vitest, PostgreSQL aislado, audit, build y Chromium. Permisos contents:read, timeout y cancelación de runs antiguos. El artefacto dist usa claves ficticias; **no es el deploy de producción**.

Vercel ya está conectado a este repositorio y main. No se añade un segundo publicador.
main está protegido: requiere PR y el check **Quality checks**, con rama actualizada antes del merge, incluso para administradores. Force-push y borrado desactivados. Los previews pueden construirse en paralelo a CI.
La integración Git de Vercel NO espera por sí sola a GitHub Actions cuando alguien hace push directo a main. Si se permite ese bypass, configurar [Deployment Checks](https://vercel.com/docs/deployment-checks) en Vercel o eliminar el bypass; no afirmar que existe un bloqueo que no está configurado.
No hacen falta secretos de despliegue de Vercel en GitHub Actions para esta arquitectura.

Variables públicas de producción se configuran en Vercel; secretos de servidor solo en Supabase. Para revertir frontend, usar rollback de Vercel a un deployment conocido; para SQL no borrar columnas/datos, preparar una migración correctiva revisada.

## Problemas comunes

- **Pantalla blanca:** confirmar variables públicas y build de Vercel; recargar para actualizar bundles/SW. La SPA tiene rewrites para rutas directas, fallback de configuración y ErrorBoundary. Sin sesión debe mostrar login.
- **Invalid start time:** verificar fecha/hora válidas y conversión día completo → horario; no enviar simultáneamente date y dateTime. Los errores se traducen al español.
- **No veo la cita:** verificar cuenta/calendario, fecha PR, sección de día completo y aviso de sincronización. Reintentar usa el mismo ID. No reconectar a ciegas ni crear el cliente otra vez.
- **Cambios no guardados:** no se muestra Guardado si Supabase devolvió error; revisar sesión/red y reintentar.
- **Reporte no llega:** revisar RESEND_API_KEY, remitente, report_email, preferencia y logs de ejecución del usuario/mes.
- **PowerShell bloquea scripts:** usar npm.cmd/supabase.cmd, sin cambiar políticas globales.


## Client removal options

Apply `supabase/migrations/20261206131059_client_removal_options.sql` before releasing this frontend (the new `remove_client` RPC is required).
Clients > Eliminar offers keep all, delete future / keep history (default), delete history / keep future, or delete all. Completed visits are always history; other visits use their scheduled instant, or the due date in Puerto Rico (today without an hour is future).
Partial removal deactivates the client and retains its identity for the remaining visits and reports; delete all also removes the client row. Neither daily-check nor completing a retained visit creates new recurring visits for an inactive client.
Database changes are atomic and owner-scoped. Calendar deletion runs after database success; external failures show a warning to remove the remaining Google events manually. This is not a distributed transaction.


## Weekly reminders

New Calendar events and rescheduled visits explicitly use email + popup reminders 10080 minutes (7 days) before the event starts. Status changes clear reminders for completed/cancelled visits and restore them for pending/scheduled visits. Reminder delivery is handled by Google Calendar, to the connected Google account (not report_email). Phone alerts require Calendar notifications and account sync enabled; these are not SMS or WhatsApp. No Resend key or new database migration is needed.
Existing linked events require a one-time reminder-only backfill; changing application code does not retroactively modify Google events. Do not recreate events or send invitations for this backfill. Events created less than a week in advance cannot receive a reminder retroactively.

## Pending yellow events

Creation writes a pending yellow Google event immediately when a calendar is selected. If Google is not configured or rejects the request, the client remains saved and a visible warning explains the missing synchronization.
Opening Inicio, verifying an existing Google connection, or selecting a calendar repairs retained unlinked pending visits across all months, not only the month displayed. Retry uses the visit's deterministic event ID, without changing its pending status or duplicating it. Confirmation changes that same event to blue, waiting for any in-flight pending insert so it cannot overwrite the confirmed visit.
Pending visits without an arrival time are all-day events: check the scheduled date and the Todo el día section in Google Calendar, including future months.
