-- Run after the previously supplied table creation queries.
ALTER TABLE public.authorized_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.driver_accounts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.authorized_roles, public.driver_accounts FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.authorized_roles, public.driver_accounts TO service_role;
ALTER TABLE public.driver_accounts ADD COLUMN IF NOT EXISTS must_change_password boolean NOT NULL DEFAULT true;
ALTER TABLE public.driver_accounts ADD COLUMN IF NOT EXISTS password_changed_at timestamptz;
