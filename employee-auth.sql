-- Run on a dedicated Supabase project, then enable this function as
-- Authentication > Hooks > Before User Created.
create or replace function public.alumex_before_user_created(event jsonb)
returns jsonb language plpgsql stable set search_path = '' as $$
declare
  email text := lower(coalesce(event->'user'->>'email', ''));
begin
  if email !~ '^[^@[:space:]]+@alumexgroup[.]com$' then
    return jsonb_build_object('error',jsonb_build_object(
      'http_code',403,'message','Use your Alumex work email.'));
  end if;
  return '{}'::jsonb;
end;
$$;
revoke execute on function public.alumex_before_user_created(jsonb) from public, anon, authenticated;
grant usage on schema public to supabase_auth_admin;
grant execute on function public.alumex_before_user_created(jsonb) to supabase_auth_admin;
