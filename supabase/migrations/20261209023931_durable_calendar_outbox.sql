-- Durable, owner-scoped Calendar outbox. No business rows are deleted.
ALTER TABLE public.maintenance_records
  ADD COLUMN google_sync_state TEXT NOT NULL DEFAULT 'pending' CHECK(google_sync_state IN ('pending','synced','needs_attention')),
  ADD COLUMN google_sync_error TEXT,
  ADD COLUMN google_synced_at TIMESTAMPTZ,
  ADD COLUMN google_sync_version BIGINT NOT NULL DEFAULT 0;

CREATE TABLE public.calendar_sync_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  maintenance_id UUID NOT NULL UNIQUE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  operation TEXT NOT NULL CHECK(operation IN ('upsert','delete')),
  state TEXT NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','synced','needs_attention')),
  revision BIGINT NOT NULL DEFAULT 1,
  payload JSONB NOT NULL DEFAULT '{}'::JSONB,
  google_calendar_id TEXT,
  google_event_id TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  lease_token UUID,
  locked_until TIMESTAMPTZ,
  last_error TEXT,
  synced_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
-- No maintenance FK: tombstones must outlive appointment/client deletion.
CREATE INDEX calendar_jobs_due ON public.calendar_sync_jobs(next_attempt_at) WHERE state='pending';
CREATE INDEX calendar_jobs_owner ON public.calendar_sync_jobs(user_id,state);
ALTER TABLE public.calendar_sync_jobs ENABLE ROW LEVEL SECURITY;
CREATE POLICY calendar_jobs_select_own ON public.calendar_sync_jobs FOR SELECT TO authenticated USING(user_id=(SELECT auth.uid()));
REVOKE ALL ON public.calendar_sync_jobs FROM PUBLIC,anon,authenticated;
GRANT SELECT(id,maintenance_id,user_id,operation,state,revision,google_calendar_id,google_event_id,attempts,next_attempt_at,last_error,synced_at,created_at,updated_at)
  ON public.calendar_sync_jobs TO authenticated;
GRANT ALL ON public.calendar_sync_jobs TO service_role;
-- Only server-side functions may acknowledge synchronization.
REVOKE UPDATE ON public.maintenance_records FROM authenticated;
GRANT UPDATE(client_id,due_date,scheduled_at,completed_at,status,google_event_id,google_calendar_id,cancellation_reason,notes,price,duration_hours)
  ON public.maintenance_records TO authenticated;

CREATE FUNCTION public.enqueue_calendar_visit(p_record_id UUID) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE r public.maintenance_records; c public.clients; j public.calendar_sync_jobs; v_calendar TEXT; v_revision BIGINT;
BEGIN
  SELECT * INTO r FROM public.maintenance_records WHERE id=p_record_id FOR UPDATE;
  IF NOT FOUND THEN RETURN; END IF;
  SELECT * INTO c FROM public.clients WHERE id=r.client_id;
  SELECT * INTO j FROM public.calendar_sync_jobs WHERE maintenance_id=r.id;
  SELECT selected_calendar_id INTO v_calendar FROM public.settings WHERE user_id=c.user_id;
  INSERT INTO public.calendar_sync_jobs(maintenance_id,user_id,operation,payload,google_calendar_id,google_event_id)
  VALUES(r.id,c.user_id,'upsert',jsonb_build_object('full_name',c.full_name,'address',c.address,'due_date',r.due_date,
    'scheduled_at',r.scheduled_at,'duration_hours',r.duration_hours,'status',r.status,'notes',r.notes,
    'had_event',r.google_event_id IS NOT NULL OR COALESCE((j.payload->>'had_event')::BOOLEAN,false)),
    COALESCE(r.google_calendar_id,j.google_calendar_id,v_calendar),
    COALESCE(r.google_event_id,j.google_event_id,'hvac'||replace(r.id::TEXT,'-','')))
  ON CONFLICT(maintenance_id) DO UPDATE SET
    user_id=EXCLUDED.user_id,operation='upsert',payload=EXCLUDED.payload,
    google_calendar_id=EXCLUDED.google_calendar_id,google_event_id=EXCLUDED.google_event_id,
    revision=calendar_sync_jobs.revision+1,state='pending',attempts=0,next_attempt_at=NOW(),last_error=NULL,updated_at=NOW()
    -- Preserve any active lease: the prior HTTP write must finish before another starts.
  RETURNING revision INTO v_revision;
  UPDATE public.maintenance_records SET google_sync_state='pending',google_sync_error=NULL,google_sync_version=v_revision WHERE id=r.id;
END; $$;
REVOKE ALL ON FUNCTION public.enqueue_calendar_visit(UUID) FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.calendar_record_changed() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE v_owner UUID; j public.calendar_sync_jobs;
BEGIN
  IF TG_OP='DELETE' THEN
    SELECT user_id INTO v_owner FROM public.clients WHERE id=OLD.client_id;
    SELECT * INTO j FROM public.calendar_sync_jobs WHERE maintenance_id=OLD.id;
    IF OLD.google_event_id IS NULL AND j.id IS NULL THEN RETURN OLD; END IF;
    INSERT INTO public.calendar_sync_jobs(maintenance_id,user_id,operation,payload,google_calendar_id,google_event_id)
    VALUES(OLD.id,v_owner,'delete','{}'::JSONB,COALESCE(OLD.google_calendar_id,j.google_calendar_id),
      COALESCE(OLD.google_event_id,j.google_event_id,'hvac'||replace(OLD.id::TEXT,'-','')))
    ON CONFLICT(maintenance_id) DO UPDATE SET operation='delete',payload='{}'::JSONB,
      revision=calendar_sync_jobs.revision+1,state='pending',attempts=0,next_attempt_at=NOW(),last_error=NULL,updated_at=NOW();
    RETURN OLD;
  END IF;
  IF current_setting('app.calendar_import',true)=NEW.id::TEXT THEN RETURN NEW; END IF;
  IF TG_OP='UPDATE' THEN
    IF ROW(NEW.client_id,NEW.due_date,NEW.scheduled_at,NEW.status,NEW.duration_hours,NEW.notes,NEW.price)
      IS NOT DISTINCT FROM ROW(OLD.client_id,OLD.due_date,OLD.scheduled_at,OLD.status,OLD.duration_hours,OLD.notes,OLD.price)
      THEN RETURN NEW; END IF;
  END IF;
  PERFORM public.enqueue_calendar_visit(NEW.id);
  RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION public.calendar_record_changed() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER calendar_record_enqueue AFTER INSERT OR UPDATE ON public.maintenance_records FOR EACH ROW EXECUTE FUNCTION public.calendar_record_changed();
CREATE TRIGGER calendar_record_delete BEFORE DELETE ON public.maintenance_records FOR EACH ROW EXECUTE FUNCTION public.calendar_record_changed();

CREATE FUNCTION public.calendar_new_record() RETURNS TRIGGER LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
BEGIN
  NEW.google_sync_state:='pending'; NEW.google_sync_error:=NULL; NEW.google_synced_at:=NULL; NEW.google_sync_version:=0;
  RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION public.calendar_new_record() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER calendar_initial_state BEFORE INSERT ON public.maintenance_records FOR EACH ROW EXECUTE FUNCTION public.calendar_new_record();

CREATE FUNCTION public.calendar_client_changed() RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE r RECORD;
BEGIN
  IF ROW(NEW.full_name,NEW.address) IS DISTINCT FROM ROW(OLD.full_name,OLD.address) THEN
    FOR r IN SELECT id FROM public.maintenance_records WHERE client_id=NEW.id ORDER BY id LOOP
      PERFORM public.enqueue_calendar_visit(r.id);
    END LOOP;
  END IF;
  RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION public.calendar_client_changed() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER calendar_client_enqueue AFTER UPDATE ON public.clients FOR EACH ROW EXECUTE FUNCTION public.calendar_client_changed();

CREATE FUNCTION public.calendar_settings_changed() RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE r RECORD;
BEGIN
  IF TG_OP='UPDATE' THEN
    IF NEW.selected_calendar_id IS NOT DISTINCT FROM OLD.selected_calendar_id THEN RETURN NEW; END IF;
  END IF;
  FOR r IN SELECT m.id FROM public.maintenance_records m JOIN public.clients c ON c.id=m.client_id
    WHERE c.user_id=NEW.user_id AND m.google_calendar_id IS NULL ORDER BY m.id LOOP
    PERFORM public.enqueue_calendar_visit(r.id);
  END LOOP;
  RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION public.calendar_settings_changed() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER calendar_settings_enqueue AFTER INSERT OR UPDATE ON public.settings FOR EACH ROW EXECUTE FUNCTION public.calendar_settings_changed();

CREATE FUNCTION public.claim_calendar_sync_jobs(p_user_id UUID DEFAULT NULL,p_limit INTEGER DEFAULT 10)
RETURNS SETOF public.calendar_sync_jobs LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
  RETURN QUERY WITH due AS (
    SELECT id FROM public.calendar_sync_jobs WHERE state='pending' AND next_attempt_at<=NOW()
      AND (locked_until IS NULL OR locked_until<NOW()) AND (p_user_id IS NULL OR user_id=p_user_id)
    ORDER BY next_attempt_at,id LIMIT LEAST(GREATEST(p_limit,1),20) FOR UPDATE SKIP LOCKED
  ) UPDATE public.calendar_sync_jobs j SET lease_token=gen_random_uuid(),locked_until=NOW()+INTERVAL '120 seconds',
    attempts=j.attempts+1,updated_at=NOW() FROM due WHERE j.id=due.id RETURNING j.*;
END; $$;
REVOKE ALL ON FUNCTION public.claim_calendar_sync_jobs(UUID,INTEGER) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.claim_calendar_sync_jobs(UUID,INTEGER) TO service_role;

CREATE FUNCTION public.calendar_sync_lease_valid(p_job_id UUID,p_lease_token UUID,p_revision BIGINT)
RETURNS BOOLEAN LANGUAGE SQL SECURITY DEFINER SET search_path=public,pg_temp AS $$
 SELECT EXISTS(SELECT 1 FROM public.calendar_sync_jobs WHERE id=p_job_id AND lease_token=p_lease_token
   AND revision=p_revision AND locked_until>NOW() AND state='pending');
$$;
REVOKE ALL ON FUNCTION public.calendar_sync_lease_valid(UUID,UUID,BIGINT) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.calendar_sync_lease_valid(UUID,UUID,BIGINT) TO service_role;

CREATE FUNCTION public.finish_calendar_sync_job(p_job_id UUID,p_lease_token UUID,p_revision BIGINT,p_success BOOLEAN,
 p_error TEXT DEFAULT NULL,p_retry_seconds INTEGER DEFAULT NULL)
RETURNS BOOLEAN LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE j public.calendar_sync_jobs; v_id UUID; v_state TEXT;
BEGIN
  -- Match writer lock order (appointment -> outbox), avoiding an acknowledgement/edit deadlock.
  SELECT maintenance_id INTO v_id FROM public.calendar_sync_jobs WHERE id=p_job_id;
  PERFORM 1 FROM public.maintenance_records WHERE id=v_id FOR UPDATE;
  SELECT * INTO j FROM public.calendar_sync_jobs WHERE id=p_job_id FOR UPDATE;
  IF NOT FOUND OR j.lease_token IS DISTINCT FROM p_lease_token OR j.locked_until<=NOW() THEN RETURN false; END IF;
  IF p_success AND j.operation='upsert' THEN
    UPDATE public.maintenance_records SET google_event_id=j.google_event_id,google_calendar_id=j.google_calendar_id
      WHERE id=j.maintenance_id;
  END IF;
  IF j.revision<>p_revision THEN
    UPDATE public.calendar_sync_jobs SET lease_token=NULL,locked_until=NULL,next_attempt_at=NOW(),updated_at=NOW() WHERE id=j.id;
    RETURN false;
  END IF;
  v_state:=CASE WHEN p_success THEN 'synced' WHEN p_retry_seconds IS NULL THEN 'needs_attention' ELSE 'pending' END;
  UPDATE public.calendar_sync_jobs SET state=v_state,last_error=CASE WHEN p_success THEN NULL ELSE LEFT(p_error,500) END,
    synced_at=CASE WHEN p_success THEN NOW() ELSE synced_at END,
    next_attempt_at=CASE WHEN p_retry_seconds IS NULL THEN NOW() ELSE NOW()+make_interval(secs=>LEAST(GREATEST(p_retry_seconds,0),86400)) END,
    lease_token=NULL,locked_until=NULL,updated_at=NOW() WHERE id=j.id;
  UPDATE public.maintenance_records SET google_sync_state=v_state,google_sync_error=CASE WHEN p_success THEN NULL ELSE LEFT(p_error,500) END,
    google_synced_at=CASE WHEN p_success THEN NOW() ELSE google_synced_at END
    WHERE id=j.maintenance_id AND google_sync_version=p_revision;
  RETURN true;
END; $$;
REVOKE ALL ON FUNCTION public.finish_calendar_sync_job(UUID,UUID,BIGINT,BOOLEAN,TEXT,INTEGER) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.finish_calendar_sync_job(UUID,UUID,BIGINT,BOOLEAN,TEXT,INTEGER) TO service_role;

CREATE FUNCTION public.retry_calendar_sync_jobs(p_user_id UUID) RETURNS INTEGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE r RECORD; v_revision BIGINT; v_count INTEGER:=0;
BEGIN
  IF p_user_id IS NULL THEN RAISE EXCEPTION 'Owner required'; END IF;
  FOR r IN SELECT id,maintenance_id FROM public.calendar_sync_jobs WHERE user_id=p_user_id AND state='needs_attention' ORDER BY maintenance_id LOOP
    PERFORM 1 FROM public.maintenance_records WHERE id=r.maintenance_id FOR UPDATE;
    UPDATE public.calendar_sync_jobs SET revision=revision+1,state='pending',attempts=0,next_attempt_at=NOW(),last_error=NULL,updated_at=NOW()
      WHERE id=r.id AND state='needs_attention' RETURNING revision INTO v_revision;
    IF FOUND THEN
      UPDATE public.maintenance_records SET google_sync_state='pending',google_sync_error=NULL,google_sync_version=v_revision WHERE id=r.maintenance_id;
      v_count:=v_count+1;
    END IF;
  END LOOP;
  RETURN v_count;
END; $$;
REVOKE ALL ON FUNCTION public.retry_calendar_sync_jobs(UUID) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.retry_calendar_sync_jobs(UUID) TO service_role;

CREATE FUNCTION public.calendar_credentials_changed() RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE r RECORD;
BEGIN
  IF TG_OP='UPDATE' THEN
    IF NEW.refresh_token IS NOT DISTINCT FROM OLD.refresh_token THEN RETURN NEW; END IF;
  END IF;
  FOR r IN SELECT m.id FROM public.maintenance_records m JOIN public.clients c ON c.id=m.client_id
    WHERE c.user_id=NEW.user_id AND m.google_sync_state<>'synced' ORDER BY m.id LOOP
    PERFORM public.enqueue_calendar_visit(r.id);
  END LOOP;
  PERFORM public.retry_calendar_sync_jobs(NEW.user_id);
  RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION public.calendar_credentials_changed() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER calendar_credentials_enqueue AFTER INSERT OR UPDATE ON public.google_credentials FOR EACH ROW EXECUTE FUNCTION public.calendar_credentials_changed();

CREATE FUNCTION public.apply_google_calendar_update(p_record_id UUID,p_version BIGINT,p_patch JSONB)
RETURNS BOOLEAN LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE r public.maintenance_records;
BEGIN
  SELECT * INTO r FROM public.maintenance_records WHERE id=p_record_id FOR UPDATE;
  IF NOT FOUND OR r.google_sync_state<>'synced' OR r.google_sync_version<>p_version THEN RETURN false; END IF;
  IF (p_patch - ARRAY['status','scheduled_at','due_date','duration_hours'])<>'{}'::JSONB THEN RAISE EXCEPTION 'Invalid calendar import fields'; END IF;
  IF p_patch ? 'status' AND p_patch->>'status'<>'cancelled' THEN RAISE EXCEPTION 'Invalid calendar status'; END IF;
  PERFORM set_config('app.calendar_import',r.id::TEXT,true);
  UPDATE public.maintenance_records SET status=CASE WHEN p_patch ? 'status' THEN p_patch->>'status' ELSE status END,
    scheduled_at=CASE WHEN p_patch ? 'scheduled_at' THEN (p_patch->>'scheduled_at')::TIMESTAMPTZ ELSE scheduled_at END,
    due_date=CASE WHEN p_patch ? 'due_date' THEN (p_patch->>'due_date')::DATE ELSE due_date END,
    duration_hours=CASE WHEN p_patch ? 'duration_hours' THEN (p_patch->>'duration_hours')::NUMERIC ELSE duration_hours END
    WHERE id=r.id;
  PERFORM set_config('app.calendar_import','',true);
  RETURN true;
END; $$;
REVOKE ALL ON FUNCTION public.apply_google_calendar_update(UUID,BIGINT,JSONB) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.apply_google_calendar_update(UUID,BIGINT,JSONB) TO service_role;

-- Bootstrap existing records without changing appointments or assuming an ID proves synchronization.
DO $$ DECLARE r RECORD; BEGIN
 FOR r IN SELECT id FROM public.maintenance_records ORDER BY id LOOP PERFORM public.enqueue_calendar_visit(r.id); END LOOP;
END; $$;

CREATE FUNCTION public.dispatch_calendar_sync() RETURNS BIGINT LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE v_token TEXT; v_url TEXT; v_request BIGINT;
BEGIN
  SELECT decrypted_secret INTO v_token FROM vault.decrypted_secrets WHERE name='hvac_calendar_worker_token';
  SELECT decrypted_secret INTO v_url FROM vault.decrypted_secrets WHERE name='hvac_calendar_worker_url';
  IF v_token IS NULL OR v_url IS NULL THEN RETURN NULL; END IF;
  SELECT net.http_post(url:=v_url,headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||v_token),
    body:='{}'::JSONB,timeout_milliseconds:=60000) INTO v_request;
  RETURN v_request;
END; $$;
REVOKE ALL ON FUNCTION public.dispatch_calendar_sync() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.dispatch_calendar_sync() TO service_role;
DO $$ BEGIN
 IF to_regnamespace('cron') IS NOT NULL THEN
  PERFORM cron.schedule('hvac-calendar-outbox','* * * * *','SELECT public.dispatch_calendar_sync();');
 END IF;
END; $$;
