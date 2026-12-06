-- Precio individual por servicio de mantenimiento.
ALTER TABLE maintenance_records
  ADD COLUMN IF NOT EXISTS price NUMERIC(10, 2)
  CHECK (price IS NULL OR price >= 0);

-- El siguiente mantenimiento hereda el precio anterior como valor sugerido.
CREATE OR REPLACE FUNCTION complete_maintenance(
  p_record_id UUID,
  p_completed_at TIMESTAMPTZ DEFAULT NOW()
)
RETURNS maintenance_records
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_record maintenance_records;
  v_client clients;
  v_next_due DATE;
BEGIN
  SELECT * INTO v_record FROM maintenance_records WHERE id = p_record_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Registro de mantenimiento no encontrado: %', p_record_id; END IF;
  IF v_record.status = 'completed' THEN RAISE EXCEPTION 'El mantenimiento ya fue completado'; END IF;

  SELECT * INTO v_client FROM clients WHERE id = v_record.client_id;
  v_next_due := (
    DATE_TRUNC('day', p_completed_at AT TIME ZONE 'America/Puerto_Rico')::DATE
    + (v_client.maintenance_frequency_months || ' months')::INTERVAL
  )::DATE;

  UPDATE maintenance_records
  SET status = 'completed', completed_at = p_completed_at, updated_at = NOW()
  WHERE id = p_record_id
  RETURNING * INTO v_record;

  UPDATE clients
  SET last_maintenance_date = DATE_TRUNC('day', p_completed_at AT TIME ZONE 'America/Puerto_Rico')::DATE,
      next_maintenance_date = v_next_due, updated_at = NOW()
  WHERE id = v_client.id;

  INSERT INTO maintenance_records (client_id, due_date, status, price)
  VALUES (v_client.id, v_next_due, 'pending', v_record.price)
  ON CONFLICT DO NOTHING;

  RETURN v_record;
END;
$$;
