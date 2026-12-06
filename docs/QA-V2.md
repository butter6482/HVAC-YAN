# HVAC YAN V2 — evidencia y límites

## Alcance

Revisión de React/Auth/CRUD/agenda/estados/Calendar/reportes/PWA/Edge Functions, dos temas y CI. Se conservaron framework, datos y RLS. La guía Karpathy limitó los cambios al pedido; las guías de depuración y verificación exigieron reproducciones y resultados antes de afirmar éxito.

## Defectos confirmados y correcciones

| Hallazgo | Corrección verificable |
| --- | --- |
| PATCH día completo conservaba date al añadir dateTime | Campos incompatibles se envían como null; regresión de contrato Google |
| scheduled_at sin offset y duración no persistida | RFC3339 PR, columna duration_hours, reprogramación del mismo evento |
| Dos inserciones de cliente/visita y errores parciales | RPC atómica, UUID estable, advertencia sin invitar a registrar de nuevo |
| Reintentos podían insertar otro evento | ID determinista, 409 → PATCH, deduplicación de solicitudes concurrentes |
| Cambios de estado ignoraban errores DB | Error visible; intenta restaurar el color anterior si DB rechaza |
| Dirección obligatoria y fallos al buscar null | Columna nullable y normalización en formulario/hook/Calendar |
| Mes/fecha dependían del dispositivo | Límites PR; ingresos por fecha efectiva de completado y suma en centavos |
| complete_maintenance podía saltarse RLS | SECURITY INVOKER, propietario explícito y repetición idempotente |
| calendar-sync mezclaba filas entre usuarios | Filtro clients!inner(user_id) del usuario autenticado y token renovado |
| Reporte mezclaba usuarios y calculaba mes actual | Mes anterior, consulta por propietario, ingresos y envío comprobado |
| Logs con totales legibles por cualquier autenticado | Política de lectura pública retirada; acceso operativo service-role |
| OAuth imprimía code/state y podía canjear dos veces | Sin logs sensibles; intercambio compartido en StrictMode |
| Configuración mostraba éxito aunque fallara | Verificación real de calendarios y errores de guardado visibles |
| SW devolvía HTML para JS/CSS fallidos | HTML solo para navegación offline, APIs externas fuera del SW |
| Iconos PWA referenciados pero ausentes | PNG generados a partir del icono vectorial existente |
| Sin ruta para guardar contraseña recuperada | Pantalla de nueva contraseña y guardado con Auth |
| Error de render podía dejar root vacío | ErrorBoundary con recuperación, además del fallback de configuración |
| npm audit advertía vulnerabilidades | Actualización compatible de herramientas/router; audit sin avisos |

## Pruebas reproducibles

- Vitest: 74 casos, incluyendo calendario, fechas inválidas, medianoche, precios, token refresh, reportes, temas, SW offline y creación de próxima visita con ambas formas de respuesta RPC.
- PostgreSQL/WASM aislado: 23 comprobaciones de migración, RLS entre propietarios, dirección vacía, atomicidad ante precio inválido, duración, finalización repetida y permisos anónimos. No certifica un stack Supabase nuevo completo.
- Playwright: 20 escenarios; cuatro pantallas a 360/390/768/1024/1440/1920 en claro y oscuro; sistema/reduced-motion, login y recuperación, CRUD con desactivación, foco/Escape/Tab, confirmación/reprogramación, colores, fallos de Google/DB y print.
- Playwright intercepta todos los servicios en un host ficticio; SW bloqueado para que no eluda las intercepciones. Los contratos Google no son pruebas de creación real en Google.
- TypeScript estricto, build Vite y Deno check de las cuatro funciones.
- Capturas inspeccionadas de escritorio/móvil en ambos temas. Los estados conservan texto además de color; impresión usa fondo sólido y oculta navegación.

## Despliegue controlado

Migración 20261206060359 revisada, probada localmente, previsualizada con db push --remote --dry-run y aplicada manualmente al proyecto mgydybjgeupywvvmoyot. Catálogo remoto confirma address nullable, duration_hours NOT NULL y ambas RPC SECURITY INVOKER. No se modificaron migraciones históricas ni se borraron filas.

google-auth, calendar-sync, daily-check y monthly-report se desplegaron manualmente después de Deno check. Conservan validación de identidad dentro de las funciones y verify_jwt=false del entorno existente. Los jobs no se invocaron para pruebas en producción.

Cron remoto confirmado activo: daily-check a 12:00 UTC y monthly-report a 11:00 UTC el día 1.

## Smoke real, solo lectura de negocio

Ambas cuentas suministradas inician sesión. Aleja tiene 3 clientes/3 registros, credenciales Google válidas y calendario seleccionado accesible. Dos eventos enlazados están presentes y sus fechas coinciden; un tercer enlace, todavía confirmado en la app, apunta a un evento que Google no devuelve. No se recreó automáticamente ni se alteró esa cita real sin determinar si fue eliminada/movida intencionalmente.

Yan inicia sesión, no tiene clientes/registros y no tiene credenciales Google activas. Requiere conectar y consentir su propia cuenta de Google desde Configuración.

No se crearon clientes, eventos ni correos de prueba en producción. La renovación de credenciales y sesiones de smoke usa los flujos normales de autenticación; al terminar se cierra solo la sesión del smoke.

## Límites y pendientes reales

1. Ver en el teléfono exige que esa cuenta/calendario esté visible y sincronizada. No hay acceso al teléfono; la presencia allí no está certificada.
2. Revisar con el dueño el evento enlazado ausente antes de recrearlo. La sincronización detecta eventos eliminados sin generar copias silenciosas.
3. Falta RESEND_API_KEY y un remitente autorizado si se desea correo automático. El reporte de pantalla/PDF no depende de ello.
4. Un bootstrap vacío requiere reconciliar el baseline histórico inválido de execution_logs; no se reescribió historia SQL. El esquema desplegado utiliza job_date y está soportado por los jobs actuales.
5. Revisión independiente automatizada no disponible por límite de los agentes auxiliares; se hizo revisión local, regresiones y comprobación remota del esquema. No se presenta como revisión humana externa.
6. CI no certifica nuevas autorizaciones Google ni envíos reales de correo. No hay secretos privados en Actions; frontend y backend se publican por vías separadas.

La configuración efectiva de protección, resultado de Actions y despliegue final deben comprobarse después de publicar los commits; no basta con que exista el YAML.

main quedó protegido con PR obligatorio, Quality checks requerido, rama actualizada y protección también para administradores; force-push y borrado desactivados. El frontend se libera mediante el merge del PR después de CI, no por push directo.
