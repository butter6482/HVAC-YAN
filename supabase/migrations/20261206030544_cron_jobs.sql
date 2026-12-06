-- Registrar cron jobs (ejecutar en el SQL Editor de Supabase con extensión pg_cron habilitada)
-- Habilitar extensión si no está: CREATE EXTENSION IF NOT EXISTS pg_cron;

-- Chequeo diario a las 6 AM UTC (2 AM Puerto Rico, UTC-4)
SELECT cron.schedule(
  'daily-check',
  '0 6 * * *',
  $$
  SELECT net.http_post(
    url := current_setting('app.supabase_url') || '/functions/v1/daily-check',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || current_setting('app.service_role_key')
    ),
    body := '{}'::jsonb
  );
  $$
);

-- Reporte mensual el 1ro de cada mes a las 11 AM UTC (7 AM Puerto Rico)
SELECT cron.schedule(
  'monthly-report',
  '0 11 1 * *',
  $$
  SELECT net.http_post(
    url := current_setting('app.supabase_url') || '/functions/v1/monthly-report',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || current_setting('app.service_role_key')
    ),
    body := '{}'::jsonb
  );
  $$
);

-- Verificar jobs registrados:
-- SELECT * FROM cron.job;
