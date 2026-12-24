-- Additive rollout gate: empty enrollment changes no existing account writes.
-- Only the server may enroll an account and execute the validated CAS.
create table public.spenddesk_validated_accounts (
  user_id uuid primary key,
  enrolled_at timestamptz not null default now()
);
alter table public.spenddesk_validated_accounts enable row level security;
revoke all on public.spenddesk_validated_accounts from public, anon, authenticated;
grant select on public.spenddesk_validated_accounts to authenticated;
grant select,insert,delete on public.spenddesk_validated_accounts to service_role;
create policy spenddesk_read_own_enrollment on public.spenddesk_validated_accounts
  for select to authenticated using ((select auth.uid())=user_id);

-- Existing permissive ownership policies remain in force. The restrictive
-- policies block legacy browser writes ONLY for explicitly enrolled accounts.
create policy spenddesk_validated_insert on public.user_workspaces as restrictive
  for insert to authenticated with check (
    not exists(select 1 from public.spenddesk_validated_accounts e where e.user_id=(select auth.uid()))
  );
create policy spenddesk_validated_update on public.user_workspaces as restrictive
  for update to authenticated using (
    not exists(select 1 from public.spenddesk_validated_accounts e where e.user_id=(select auth.uid()))
  ) with check (
    not exists(select 1 from public.spenddesk_validated_accounts e where e.user_id=(select auth.uid()))
  );
create policy spenddesk_validated_delete on public.user_workspaces as restrictive
  for delete to authenticated using (
    not exists(select 1 from public.spenddesk_validated_accounts e where e.user_id=(select auth.uid()))
  );

create function public.spenddesk_compare_save_validated(
  p_user_id uuid, p_email text, p_expected jsonb, p_next jsonb
) returns text language plpgsql security invoker set search_path = '' as $$
declare actual jsonb;
begin
  -- The Edge handler verifies user identity; browser roles cannot call this RPC.
  if current_user <> 'service_role' or p_user_id is null
     or p_email is null or p_email = '' or p_email <> lower(trim(p_email))
     or not exists(select 1 from public.spenddesk_validated_accounts where user_id=p_user_id)
  then raise exception 'Validated workspace unavailable' using errcode='42501'; end if;
  if p_next is null or jsonb_typeof(p_next) is distinct from 'object'
     or p_next->>'version' is distinct from '1'
     or p_next->>'owner' is distinct from p_email
     or jsonb_typeof(p_next->'transactions') is distinct from 'array'
     or jsonb_typeof(p_next->'lendItems') is distinct from 'array'
     or jsonb_typeof(p_next->'categories') is distinct from 'array'
     or jsonb_typeof(p_next->'budgetConfig') is distinct from 'object'
     or pg_column_size(p_next)>2000000
  then raise exception 'Invalid workspace' using errcode='22023'; end if;
  if p_expected is null then
    insert into public.user_workspaces(user_id,workspace,updated_at)
    values(p_user_id,p_next,clock_timestamp()) on conflict(user_id) do nothing;
  else
    update public.user_workspaces set workspace=p_next,updated_at=clock_timestamp()
    where user_id=p_user_id and workspace=p_expected;
  end if;
  if found then return 'saved'; end if;
  select workspace into actual from public.user_workspaces where user_id=p_user_id;
  if found and actual=p_next then return 'already_saved'; end if;
  return 'conflict';
end;
$$;
revoke all on function public.spenddesk_compare_save_validated(uuid,text,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.spenddesk_compare_save_validated(uuid,text,jsonb,jsonb) to service_role;
-- Enrollment and release flags must remain disabled until live auth and
-- legacy integration compatibility checks pass. No enrollment is performed here.
