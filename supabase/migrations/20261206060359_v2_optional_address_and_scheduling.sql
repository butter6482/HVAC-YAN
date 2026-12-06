-- V2: additive changes; no row is deleted or rewritten.
ALTER TABLE public.clients ALTER COLUMN address DROP NOT NULL;
ALTER TABLE public.clients DROP CONSTRAINT IF EXISTS clients_address_check;
-- Job details contain per-user report totals; only service-role operators need access.
DROP POLICY IF EXISTS exec_logs_select_authenticated ON public.execution_logs;
ALTER TABLE public.maintenance_records ADD COLUMN IF NOT EXISTS duration_hours NUMERIC(4,1) NOT NULL DEFAULT 1
  CHECK (duration_hours BETWEEN 0.5 AND 12 AND MOD(duration_hours, 0.5) = 0);

-- One transaction creates both records. The request UUID permits safe retries.
CREATE OR REPLACE FUNCTION public.create_client_with_maintenance(p_client JSONB, p_price NUMERIC, p_request_id UUID)
RETURNS JSONB LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp AS $$
DECLARE v_client public.clients; v_record public.maintenance_records;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sesión requerida' USING ERRCODE = '42501'; END IF;
  INSERT INTO public.clients (id,user_id,full_name,phone,email,address,equipment_count,maintenance_frequency_months,last_maintenance_date,next_maintenance_date,notes)
  VALUES (p_request_id,auth.uid(),p_client->>'full_name',p_client->>'phone',NULLIF(p_client->>'email',''),
    NULLIF(BTRIM(p_client->>'address'),''),(p_client->>'equipment_count')::INTEGER,
    (p_client->>'maintenance_frequency_months')::INTEGER,(p_client->>'last_maintenance_date')::DATE,
    (p_client->>'next_maintenance_date')::DATE,NULLIF(p_client->>'notes',''))
  ON CONFLICT (id) DO NOTHING;
  SELECT * INTO v_client FROM public.clients WHERE id=p_request_id AND user_id=auth.uid();
  IF NOT FOUND THEN RAISE EXCEPTION 'Cliente no autorizado' USING ERRCODE='42501'; END IF;
  INSERT INTO public.maintenance_records(client_id,due_date,status,price)
  VALUES(v_client.id,v_client.next_maintenance_date,'pending',p_price)
  ON CONFLICT DO NOTHING;
  SELECT * INTO v_record FROM public.maintenance_records
    WHERE client_id=v_client.id AND due_date=v_client.next_maintenance_date AND status='pending' LIMIT 1;
  RETURN jsonb_build_object('client',to_jsonb(v_client),'maintenance',to_jsonb(v_record));
END; $$;
REVOKE ALL ON FUNCTION public.create_client_with_maintenance(JSONB,NUMERIC,UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_client_with_maintenance(JSONB,NUMERIC,UUID) TO authenticated;

-- Completion must obey owner policies, not bypass RLS via SECURITY DEFINER.
CREATE OR REPLACE FUNCTION public.complete_maintenance(p_record_id UUID,p_completed_at TIMESTAMPTZ DEFAULT NOW())
RETURNS public.maintenance_records LANGUAGE plpgsql SECURITY INVOKER SET search_path=public,pg_temp AS $$
DECLARE v_record public.maintenance_records; v_client public.clients; v_next DATE;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sesión requerida' USING ERRCODE='42501'; END IF;
  SELECT m.* INTO v_record FROM public.maintenance_records m
    WHERE m.id=p_record_id AND EXISTS (SELECT 1 FROM public.clients c WHERE c.id=m.client_id AND c.user_id=auth.uid()) FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Mantenimiento no encontrado o no autorizado' USING ERRCODE='42501'; END IF;
  IF v_record.status='completed' THEN RETURN v_record; END IF;
  IF v_record.status='cancelled' THEN RAISE EXCEPTION 'Primero vuelve el mantenimiento a pendiente'; END IF;
  IF p_completed_at IS NULL THEN RAISE EXCEPTION 'Fecha de finalización requerida'; END IF;
  SELECT * INTO v_client FROM public.clients WHERE id=v_record.client_id FOR UPDATE;
  v_next := ((p_completed_at AT TIME ZONE 'America/Puerto_Rico')::DATE + make_interval(months=>v_client.maintenance_frequency_months))::DATE;
  UPDATE public.maintenance_records SET status='completed',completed_at=p_completed_at WHERE id=p_record_id RETURNING * INTO v_record;
  UPDATE public.clients SET last_maintenance_date=(p_completed_at AT TIME ZONE 'America/Puerto_Rico')::DATE,next_maintenance_date=v_next WHERE id=v_client.id;
  INSERT INTO public.maintenance_records(client_id,due_date,status,price,duration_hours)
    VALUES(v_client.id,v_next,'pending',v_record.price,v_record.duration_hours) ON CONFLICT DO NOTHING;
  RETURN v_record;
END; $$;
REVOKE ALL ON FUNCTION public.complete_maintenance(UUID,TIMESTAMPTZ) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.complete_maintenance(UUID,TIMESTAMPTZ) TO authenticated;
