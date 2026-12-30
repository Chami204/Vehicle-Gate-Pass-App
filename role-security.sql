begin;
create table if not exists public.authorized_roles (
 id uuid primary key default gen_random_uuid(),
 email text unique not null check (email=lower(trim(email))),
 role text not null, is_active boolean not null default true,
 created_at timestamptz default now()
);
alter table public.authorized_roles drop constraint if exists authorized_roles_role_check;
update public.authorized_roles set role='HR Manager' where role='HR';
alter table public.authorized_roles add constraint authorized_roles_role_check check
 (role in ('Administrator','Requisitioner','Department Manager','Vehicle Allocator','HR Manager','Security'));
create table if not exists public.driver_accounts (
 id uuid primary key default gen_random_uuid(), driver_name text not null,
 username text unique not null check (username=lower(trim(username))),
 password_hash text not null, phone_number text, is_active boolean not null default true,
 created_at timestamptz default now()
);
alter table public.authorized_roles add column if not exists updated_at timestamptz default now();
alter table public.driver_accounts add column if not exists updated_at timestamptz default now();
ALTER TABLE public.authorized_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.driver_accounts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.authorized_roles, public.driver_accounts FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.authorized_roles, public.driver_accounts TO service_role;
ALTER TABLE public.driver_accounts ADD COLUMN IF NOT EXISTS must_change_password boolean NOT NULL DEFAULT true;
ALTER TABLE public.driver_accounts ADD COLUMN IF NOT EXISTS password_changed_at timestamptz;
commit;
