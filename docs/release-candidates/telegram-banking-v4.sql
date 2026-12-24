-- Private delivery-only comparison state, never modify financial records.
alter table private.spenddesk_qa_delivery add column if not exists telegram_baseline jsonb;
create or replace function private.spenddesk_telegram_snapshot(w jsonb)
returns jsonb language sql immutable security invoker set search_path = pg_catalog as $$
 select jsonb_build_object(
 'transactions',coalesce((select jsonb_agg((select coalesce(jsonb_object_agg(k,v),'{}'::jsonb) from jsonb_each(x) as e(k,v) where k in ('id','date','time','type','category','amount','paymentMethod','notes','isCarryForward','salarySource','salaryMovement','salaryCashAmount') and v <> 'null'::jsonb))
 from jsonb_array_elements(case when jsonb_typeof(w->'transactions')='array' then w->'transactions' else '[]'::jsonb end) x
 where jsonb_typeof(x)='object' and not coalesce(w->'deletedTxIds','[]'::jsonb) ? (x->>'id')),'[]'::jsonb),
 'lendItems',coalesce((select jsonb_agg((select coalesce(jsonb_object_agg(k,v),'{}'::jsonb) from jsonb_each(x) as e(k,v) where k in ('id','date','personName','type','amount','status','settledAmount','dueDate','thingsOrReason') and v <> 'null'::jsonb))
 from jsonb_array_elements(case when jsonb_typeof(w->'lendItems')='array' then w->'lendItems' else '[]'::jsonb end) x
 where jsonb_typeof(x)='object' and not coalesce(w->'deletedLendIds','[]'::jsonb) ? (x->>'id')),'[]'::jsonb)
 );
$$;
revoke all on function private.spenddesk_telegram_snapshot(jsonb) from public, anon, authenticated;
-- Seed existing opted-in accounts, so installing the update never replays history.
update private.spenddesk_qa_delivery d set telegram_baseline=private.spenddesk_telegram_snapshot(w.workspace)
from public.user_workspaces w where d.user_id=w.user_id and d.kind='telegram' and d.auto_enabled and d.telegram_baseline is null;
