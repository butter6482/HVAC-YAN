-- ============================================================
-- HVAC Maintenance Manager — Migración 002: Row Level Security
-- ============================================================

-- ─────────────────────────────────────────
-- Habilitar RLS en todas las tablas
-- ─────────────────────────────────────────
ALTER TABLE clients             ENABLE ROW LEVEL SECURITY;
ALTER TABLE maintenance_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE settings            ENABLE ROW LEVEL SECURITY;
ALTER TABLE google_credentials  ENABLE ROW LEVEL SECURITY;
ALTER TABLE execution_logs      ENABLE ROW LEVEL SECURITY;

-- ─────────────────────────────────────────
-- POLÍTICAS: clients
-- Solo el dueño (auth.uid()) puede acceder a sus clientes
-- ─────────────────────────────────────────
CREATE POLICY "clients_select_own" ON clients
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "clients_insert_own" ON clients
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "clients_update_own" ON clients
  FOR UPDATE USING (auth.uid() = user_id);

-- No DELETE: usar is_active = false para desactivar
-- Si el cliente tiene historial, no se puede eliminar (FK RESTRICT en maintenance_records)

-- ─────────────────────────────────────────
-- POLÍTICAS: maintenance_records
-- El usuario solo ve registros de sus propios clientes
-- ─────────────────────────────────────────
CREATE POLICY "maint_select_own" ON maintenance_records
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM clients c
      WHERE c.id = client_id AND c.user_id = auth.uid()
    )
  );

CREATE POLICY "maint_insert_own" ON maintenance_records
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM clients c
      WHERE c.id = client_id AND c.user_id = auth.uid()
    )
  );

CREATE POLICY "maint_update_own" ON maintenance_records
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM clients c
      WHERE c.id = client_id AND c.user_id = auth.uid()
    )
  );

-- ─────────────────────────────────────────
-- POLÍTICAS: settings
-- ─────────────────────────────────────────
CREATE POLICY "settings_select_own" ON settings
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "settings_insert_own" ON settings
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "settings_update_own" ON settings
  FOR UPDATE USING (auth.uid() = user_id);

-- ─────────────────────────────────────────
-- POLÍTICAS: google_credentials
-- BLOQUEADO desde el frontend — solo Edge Functions via service_role
-- ─────────────────────────────────────────
CREATE POLICY "google_credentials_no_access" ON google_credentials
  FOR ALL USING (false);
-- Las Edge Functions usan service_role key que bypasea RLS

-- ─────────────────────────────────────────
-- POLÍTICAS: execution_logs
-- Solo lectura para el admin autenticado; escritura solo service_role
-- ─────────────────────────────────────────
CREATE POLICY "exec_logs_select_authenticated" ON execution_logs
  FOR SELECT USING (auth.role() = 'authenticated');

-- INSERT/UPDATE solo vía service_role (Edge Functions)
-- No se crean políticas de escritura aquí intencionalmente

-- ─────────────────────────────────────────
-- FUNCIÓN helper: inicializar settings para nuevo usuario
-- Se llama una vez al crear la cuenta del admin
-- ─────────────────────────────────────────
CREATE OR REPLACE FUNCTION initialize_user_settings()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  INSERT INTO settings (user_id, business_name, timezone)
  VALUES (NEW.id, 'HVAC Manager', 'America/Puerto_Rico')
  ON CONFLICT (user_id) DO NOTHING;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_init_user_settings
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION initialize_user_settings();
