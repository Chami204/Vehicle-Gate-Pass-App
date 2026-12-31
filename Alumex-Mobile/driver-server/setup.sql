BEGIN;
ALTER TABLE public.driver_accounts ADD COLUMN IF NOT EXISTS session_version uuid DEFAULT gen_random_uuid();
CREATE TABLE IF NOT EXISTS public.driver_login_sessions(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 driver_id uuid NOT NULL REFERENCES public.driver_accounts(id) ON DELETE CASCADE,
 token_hash text UNIQUE NOT NULL,device_name text,created_at timestamptz NOT NULL DEFAULT now(),
 last_used_at timestamptz NOT NULL DEFAULT now(),expires_at timestamptz NOT NULL DEFAULT now()+interval '30 days',
 revoked_at timestamptz, CHECK(expires_at>created_at AND expires_at<=created_at+interval '30 days'));
ALTER TABLE public.driver_login_sessions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.driver_login_sessions FROM PUBLIC,anon,authenticated;
CREATE SCHEMA IF NOT EXISTS gate_private;
REVOKE ALL ON SCHEMA gate_private FROM PUBLIC,anon,authenticated;
CREATE TABLE IF NOT EXISTS gate_private.attempts(
 name text PRIMARY KEY, started timestamptz NOT NULL, attempts integer NOT NULL);
CREATE OR REPLACE FUNCTION gate_private.driver_reset() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NEW.password_hash IS DISTINCT FROM OLD.password_hash OR NEW.username IS DISTINCT FROM OLD.username
 OR (OLD.is_active AND NOT NEW.is_active) OR (NEW.must_change_password AND NOT OLD.must_change_password) THEN
 NEW.session_version:=gen_random_uuid();
 END IF;
 IF NEW.session_version IS DISTINCT FROM OLD.session_version THEN
 UPDATE public.driver_login_sessions SET revoked_at=now() WHERE driver_id=OLD.id AND revoked_at IS NULL;
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS gate_driver_reset ON public.driver_accounts;
CREATE TRIGGER gate_driver_reset BEFORE UPDATE ON public.driver_accounts FOR EACH ROW EXECUTE FUNCTION gate_private.driver_reset();
COMMIT;
