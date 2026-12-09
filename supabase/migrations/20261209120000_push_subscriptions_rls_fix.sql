-- Defense-in-depth: auto-set user_id from JWT if client omits it.
-- Also revokes INSERT/UPDATE/DELETE from anon role (anon users have no business
-- writing push subscriptions; the existing ALL policy already blocks them via
-- auth.uid() = NULL, but explicit REVOKE removes ambiguity).

CREATE OR REPLACE FUNCTION public.push_subscription_set_user_id()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  IF NEW.user_id IS NULL THEN
    NEW.user_id := auth.uid();
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_push_subscription_set_user_id ON push_subscriptions;
CREATE TRIGGER trg_push_subscription_set_user_id
  BEFORE INSERT ON push_subscriptions
  FOR EACH ROW EXECUTE FUNCTION public.push_subscription_set_user_id();

-- Restrict anon role: push subscriptions are for authenticated users only.
REVOKE INSERT, UPDATE, DELETE ON push_subscriptions FROM anon;
