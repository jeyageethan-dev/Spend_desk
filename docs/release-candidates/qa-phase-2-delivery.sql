begin;
alter table private.spenddesk_qa_delivery
  add column if not exists sheet_title text,
  add column if not exists sheet_attached boolean not null default true,
  add column if not exists reminder_enabled boolean not null default false,
  add column if not exists reminder_time text not null default '09:00',
  add column if not exists reminder_zone text not null default 'Asia/Colombo',
  add column if not exists backup_success boolean not null default false,
  add column if not exists backup_failure boolean not null default false;
create table if not exists private.spenddesk_qa_delivery_events (
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('sheet_sync','reminder','backup_success','backup_failure')),
  event_key text not null,
  status text not null check (status in ('reserved','confirmed','review')),
  created_at timestamptz not null default now(),
  primary key (user_id, kind, event_key)
);
create index if not exists spenddesk_qa_events_recent
  on private.spenddesk_qa_delivery_events (user_id, kind, created_at desc);
create table if not exists private.spenddesk_qa_backup_versions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  resource_id text not null,
  ciphertext_hash text,
  byte_count integer check (byte_count between 1 and 2000000),
  automatic boolean,
  created_at timestamptz not null default now(),
  unique (user_id, resource_id)
);
create index if not exists spenddesk_qa_backups_recent
  on private.spenddesk_qa_backup_versions (user_id, created_at desc);
insert into private.spenddesk_qa_backup_versions (user_id, resource_id, created_at)
select user_id, resource_id, coalesce(confirmed_at, updated_at)
from private.spenddesk_qa_delivery where user_id = '936f0933-b7af-4824-a12e-c2f8bfac7d79' and kind = 'drive' and resource_id is not null and confirmed_at is not null
on conflict (user_id, resource_id) do nothing;
alter table private.spenddesk_qa_delivery_events enable row level security;
alter table private.spenddesk_qa_backup_versions enable row level security;
revoke all on private.spenddesk_qa_delivery_events, private.spenddesk_qa_backup_versions from public, anon, authenticated;
commit;
