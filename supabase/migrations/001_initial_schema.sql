-- ============================================================
-- HVAC Maintenance Manager — Migración 001: Schema inicial
-- Zona horaria: America/Puerto_Rico (UTC-4, sin DST)
-- ============================================================

-- Extensión para UUIDs
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ─────────────────────────────────────────
-- ENUM: estado de mantenimiento
-- ─────────────────────────────────────────
CREATE TYPE maintenance_status AS ENUM (
  'pending',    -- Amarillo: pendiente de confirmación
  'scheduled',  -- Azul:    confirmado y agendado en GCal
  'completed',  -- Verde:   realizado
  'cancelled'   -- Rojo:    cancelado
);

-- ─────────────────────────────────────────
-- TABLA: clients
-- ─────────────────────────────────────────
CREATE TABLE clients (
  id                            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                       UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name                     TEXT NOT NULL CHECK (char_length(full_name) BETWEEN 2 AND 200),
  phone                         TEXT NOT NULL CHECK (char_length(phone) BETWEEN 7 AND 20),
  email                         TEXT CHECK (email ~* '^[^@]+@[^@]+\.[^@]+$'),
  address                       TEXT NOT NULL CHECK (char_length(address) >= 5),
  equipment_count               INTEGER NOT NULL CHECK (equipment_count BETWEEN 1 AND 50),
  maintenance_frequency_months  INTEGER NOT NULL CHECK (maintenance_frequency_months BETWEEN 1 AND 24),
  last_maintenance_date         DATE NOT NULL,
  next_maintenance_date         DATE NOT NULL,
  notes                         TEXT,
  is_active                     BOOLEAN NOT NULL DEFAULT true,
  created_at                    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at                    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ─────────────────────────────────────────
-- TABLA: maintenance_records
-- ─────────────────────────────────────────
CREATE TABLE maintenance_records (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id            UUID NOT NULL REFERENCES clients(id) ON DELETE RESTRICT,
  due_date             DATE NOT NULL,
  scheduled_at         TIMESTAMPTZ,
  completed_at         TIMESTAMPTZ,
  status               maintenance_status NOT NULL DEFAULT 'pending',
  google_event_id      TEXT,
  google_calendar_id   TEXT,
  cancellation_reason  TEXT,
  notes                TEXT,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  -- Evitar registros duplicados: un cliente solo puede tener un
  -- mantenimiento pending o scheduled para una fecha determinada
  CONSTRAINT unique_client_active_due_date
    UNIQUE NULLS NOT DISTINCT (client_id, due_date, status)
    -- Nota: PostgreSQL 15+ soporta NULLS NOT DISTINCT; para 14 usar índice parcial abajo
);

-- Índice parcial para PG < 15 (Supabase usa PG 15 pero lo dejamos como respaldo)
CREATE UNIQUE INDEX IF NOT EXISTS idx_client_pending_due_date
  ON maintenance_records (client_id, due_date)
  WHERE status IN ('pending', 'scheduled');

-- ─────────────────────────────────────────
-- TABLA: settings
-- ─────────────────────────────────────────
CREATE TABLE settings (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                  UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  business_name            TEXT NOT NULL DEFAULT 'HVAC Manager',
  report_email             TEXT CHECK (report_email ~* '^[^@]+@[^@]+\.[^@]+$'),
  timezone                 TEXT NOT NULL DEFAULT 'America/Puerto_Rico',
  monthly_report_enabled   BOOLEAN NOT NULL DEFAULT true,
  reminder_days            INTEGER[] NOT NULL DEFAULT '{7,1}',
  selected_calendar_id     TEXT,
  created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at               TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ─────────────────────────────────────────
-- TABLA: google_credentials (almacenamiento seguro server-side)
-- Solo accesible via service_role desde Edge Functions
-- ─────────────────────────────────────────
CREATE TABLE google_credentials (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  refresh_token TEXT NOT NULL,
  access_token  TEXT,
  expires_at    TIMESTAMPTZ,
  scope         TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ─────────────────────────────────────────
-- TABLA: execution_logs (idempotencia de automatizaciones)
-- ─────────────────────────────────────────
CREATE TABLE execution_logs (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_name     TEXT NOT NULL,
  executed_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  status       TEXT NOT NULL CHECK (status IN ('success', 'error', 'skipped')),
  details      JSONB,
  CONSTRAINT unique_job_day UNIQUE (job_name, (executed_at::DATE))
);

-- ─────────────────────────────────────────
-- ÍNDICES de rendimiento
-- ─────────────────────────────────────────
CREATE INDEX idx_clients_user_id       ON clients(user_id);
CREATE INDEX idx_clients_is_active     ON clients(user_id, is_active);
CREATE INDEX idx_clients_next_maint    ON clients(next_maintenance_date) WHERE is_active = true;

CREATE INDEX idx_maint_client_id       ON maintenance_records(client_id);
CREATE INDEX idx_maint_status          ON maintenance_records(status);
CREATE INDEX idx_maint_due_date        ON maintenance_records(due_date);
CREATE INDEX idx_maint_client_status   ON maintenance_records(client_id, status);
CREATE INDEX idx_maint_google_event    ON maintenance_records(google_event_id) WHERE google_event_id IS NOT NULL;

-- ─────────────────────────────────────────
-- FUNCIÓN: updated_at automático
-- ─────────────────────────────────────────
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_clients_updated_at
  BEFORE UPDATE ON clients
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER trg_maintenance_records_updated_at
  BEFORE UPDATE ON maintenance_records
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER trg_settings_updated_at
  BEFORE UPDATE ON settings
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER trg_google_credentials_updated_at
  BEFORE UPDATE ON google_credentials
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ─────────────────────────────────────────
-- FUNCIÓN: completar mantenimiento (transacción atómica)
-- Registra completado + genera siguiente registro + actualiza cliente
-- ─────────────────────────────────────────
CREATE OR REPLACE FUNCTION complete_maintenance(
  p_record_id    UUID,
  p_completed_at TIMESTAMPTZ DEFAULT NOW()
)
RETURNS maintenance_records
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_record   maintenance_records;
  v_client   clients;
  v_next_due DATE;
  v_new_rec  maintenance_records;
BEGIN
  -- Obtener el registro y bloquearlo
  SELECT * INTO v_record
  FROM maintenance_records
  WHERE id = p_record_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Registro de mantenimiento no encontrado: %', p_record_id;
  END IF;

  IF v_record.status = 'completed' THEN
    RAISE EXCEPTION 'El mantenimiento ya fue completado';
  END IF;

  -- Obtener cliente
  SELECT * INTO v_client
  FROM clients
  WHERE id = v_record.client_id;

  -- Calcular próxima fecha: completado_at + frecuencia meses
  -- Maneja correctamente días inválidos (ej: 31 ene + 1 mes = 28 feb en año no bisiesto)
  v_next_due := (
    DATE_TRUNC('day', p_completed_at AT TIME ZONE 'America/Puerto_Rico')::DATE
    + (v_client.maintenance_frequency_months || ' months')::INTERVAL
  )::DATE;

  -- Actualizar el registro actual a completado
  UPDATE maintenance_records
  SET
    status       = 'completed',
    completed_at = p_completed_at,
    updated_at   = NOW()
  WHERE id = p_record_id
  RETURNING * INTO v_record;

  -- Actualizar cliente: last_maintenance_date y next_maintenance_date
  UPDATE clients
  SET
    last_maintenance_date = DATE_TRUNC('day', p_completed_at AT TIME ZONE 'America/Puerto_Rico')::DATE,
    next_maintenance_date = v_next_due,
    updated_at            = NOW()
  WHERE id = v_client.id;

  -- Crear el siguiente registro de mantenimiento (si no existe)
  INSERT INTO maintenance_records (client_id, due_date, status)
  VALUES (v_client.id, v_next_due, 'pending')
  ON CONFLICT DO NOTHING
  RETURNING * INTO v_new_rec;

  RETURN v_record;
END;
$$;
