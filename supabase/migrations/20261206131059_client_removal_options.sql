-- Owner-scoped deletion; all database changes are one transaction.
CREATE POLICY maint_delete_own ON public.maintenance_records FOR DELETE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.clients c WHERE c.id=client_id AND c.user_id=(SELECT auth.uid())));
CREATE POLICY clients_delete_own ON public.clients FOR DELETE TO authenticated
  USING (user_id=(SELECT auth.uid()));
GRANT DELETE ON public.clients, public.maintenance_records TO authenticated;

CREATE FUNCTION public.remove_client(p_client_id UUID, p_mode TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY INVOKER SET search_path=public,pg_temp AS $$
DECLARE v_removed JSONB := '[]'::JSONB;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sesión requerida' USING ERRCODE='42501'; END IF;
  IF p_mode IS NULL OR p_mode NOT IN ('keep','future','past','all') THEN RAISE EXCEPTION 'Opción de borrado no válida'; END IF;
  PERFORM 1 FROM public.clients WHERE id=p_client_id AND user_id=auth.uid() FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Cliente no encontrado o no autorizado' USING ERRCODE='42501'; END IF;
  UPDATE public.clients SET is_active=false WHERE id=p_client_id;
  WITH removed AS (
    DELETE FROM public.maintenance_records m WHERE m.client_id=p_client_id AND (
      p_mode='all' OR
      (p_mode='future' AND m.status<>'completed' AND
        CASE WHEN m.scheduled_at IS NOT NULL THEN m.scheduled_at>=NOW()
          ELSE m.due_date>=(NOW() AT TIME ZONE 'America/Puerto_Rico')::DATE END) OR
      (p_mode='past' AND (m.status='completed' OR
        CASE WHEN m.scheduled_at IS NOT NULL THEN m.scheduled_at<NOW()
          ELSE m.due_date<(NOW() AT TIME ZONE 'America/Puerto_Rico')::DATE END))
    ) RETURNING google_calendar_id,google_event_id
  ) SELECT COALESCE(jsonb_agg(to_jsonb(removed)),'[]'::JSONB) INTO v_removed FROM removed;
  IF p_mode='all' THEN DELETE FROM public.clients WHERE id=p_client_id; END IF;
  RETURN v_removed;
END; $$;
REVOKE ALL ON FUNCTION public.remove_client(UUID,TEXT) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.remove_client(UUID,TEXT) TO authenticated;

-- Conserved visits can be completed, but must not restart recurrence.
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
  IF v_client.is_active THEN
  INSERT INTO public.maintenance_records(client_id,due_date,status,price,duration_hours)
    VALUES(v_client.id,v_next,'pending',v_record.price,v_record.duration_hours) ON CONFLICT DO NOTHING;
  END IF;
  RETURN v_record;
END; $$;
REVOKE ALL ON FUNCTION public.complete_maintenance(UUID,TIMESTAMPTZ) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.complete_maintenance(UUID,TIMESTAMPTZ) TO authenticated;
