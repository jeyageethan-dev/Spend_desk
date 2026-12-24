-- REVIEW CANDIDATE ONLY. Not a migration; do not run in production without
-- compatibility and authenticated cross-account tests.
-- SECURITY INVOKER: existing workspace RLS remains the database authority.
create function public.spenddesk_compare_save_candidate(
  p_user_id uuid, p_expected jsonb, p_next jsonb
) returns text
language plpgsql
security invoker
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  email text := lower(trim(coalesce(auth.jwt()->>'email','')));
  actual jsonb;
begin
  if uid is null or uid is distinct from p_user_id or email = ''
     or coalesce(auth.jwt()->>'is_anonymous','false') = 'true' then
    raise exception 'Account required' using errcode = '42501';
  end if;
  if p_next is null
     or jsonb_typeof(p_next) is distinct from 'object'
     or p_next->>'version' is distinct from '1'
     or p_next->>'owner' is distinct from email
     or jsonb_typeof(p_next->'transactions') is distinct from 'array'
     or jsonb_typeof(p_next->'lendItems') is distinct from 'array'
     or jsonb_typeof(p_next->'categories') is distinct from 'array'
     or jsonb_typeof(p_next->'budgetConfig') is distinct from 'object'
     or pg_column_size(p_next) > 2000000 then
    raise exception 'Invalid workspace' using errcode = '22023';
  end if;
  if p_expected is null then
    insert into public.user_workspaces(user_id,workspace,updated_at)
    values(uid,p_next,clock_timestamp()) on conflict(user_id) do nothing;
  else
    update public.user_workspaces set workspace=p_next,updated_at=clock_timestamp()
    where user_id=uid and workspace=p_expected;
  end if;
  if found then return 'saved'; end if;
  select workspace into actual from public.user_workspaces where user_id=uid;
  if found and actual=p_next then return 'already_saved'; end if;
  return 'conflict';
end;
$$;
revoke all on function public.spenddesk_compare_save_candidate(uuid,jsonb,jsonb) from public, anon;
grant execute on function public.spenddesk_compare_save_candidate(uuid,jsonb,jsonb) to authenticated;
-- Legacy direct table writes and direct RPC execution are not prevented by
-- Edge validation. A future exclusive write-path migration must address them.
