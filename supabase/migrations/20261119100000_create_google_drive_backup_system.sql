-- Task 1C: disabled-by-default server-only Google Drive backup system.
-- Forward-only. Do not apply without approved secrets, OAuth callback, staging
-- verification, and a tested recovery-key ceremony.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.google_drive_backup_connections (
  user_id uuid primary key references auth.users(id) on delete cascade,
  refresh_token_ciphertext text not null,
  refresh_token_iv text not null,
  encryption_key_version integer not null default 1,
  drive_folder_id text,
  status text not null default 'connected' check (status in ('connected','reconnect_required','disconnected')),
  connected_at timestamptz not null default now(), updated_at timestamptz not null default now(), revoked_at timestamptz
);
create table if not exists private.google_drive_backup_oauth_states (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  state_hash text not null unique, pkce_verifier_ciphertext text not null, pkce_verifier_iv text not null,
  expires_at timestamptz not null, used_at timestamptz, created_at timestamptz not null default now()
);
create index if not exists google_drive_backup_oauth_states_expiry_idx on private.google_drive_backup_oauth_states (expires_at, used_at);
create table if not exists private.google_drive_backup_recovery_keys (
  user_id uuid primary key references auth.users(id) on delete cascade,
  public_key_jwk jsonb not null, fingerprint text not null, created_at timestamptz not null default now(), rotated_at timestamptz
);
create table if not exists private.google_drive_backup_schedules (
  user_id uuid primary key references auth.users(id) on delete cascade,
  cadence text not null check (cadence in ('manual','daily','weekly','monthly')),
  local_time time, weekday smallint check (weekday between 0 and 6), monthday smallint check (monthday between 1 and 28),
  timezone text not null default 'UTC', next_run_at timestamptz, last_run_at timestamptz, failure_count integer not null default 0,
  updated_at timestamptz not null default now()
);
create table if not exists private.google_drive_backup_records (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  drive_file_id text not null unique, drive_file_name text not null, format_version integer not null, workspace_schema_version integer not null,
  ciphertext_sha256 text not null, size_bytes bigint not null, server_dek_ciphertext text not null, server_dek_iv text not null,
  recovery_envelope jsonb not null, created_at timestamptz not null default now(), kind text not null default 'scheduled' check (kind in ('manual','scheduled','pre_restore')),
  status text not null default 'available' check (status in ('available','corrupt','superseded'))
);
create index if not exists google_drive_backup_records_user_created_idx on private.google_drive_backup_records (user_id, created_at desc);
create table if not exists private.google_drive_backup_restore_requests (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  backup_id uuid not null references private.google_drive_backup_records(id), expires_at timestamptz not null, used_at timestamptz, created_at timestamptz not null default now()
);
create table if not exists private.google_drive_backup_jobs (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  idempotency_key text not null unique, run_after timestamptz not null, claimed_at timestamptz, completed_at timestamptz,
  attempts integer not null default 0, status text not null default 'pending' check (status in ('pending','running','succeeded','retry','failed')), error_code text
);
create index if not exists google_drive_backup_jobs_due_idx on private.google_drive_backup_jobs (status, run_after);

alter table private.google_drive_backup_connections enable row level security; alter table private.google_drive_backup_connections force row level security;
alter table private.google_drive_backup_oauth_states enable row level security; alter table private.google_drive_backup_oauth_states force row level security;
alter table private.google_drive_backup_recovery_keys enable row level security; alter table private.google_drive_backup_recovery_keys force row level security;
alter table private.google_drive_backup_schedules enable row level security; alter table private.google_drive_backup_schedules force row level security;
alter table private.google_drive_backup_records enable row level security; alter table private.google_drive_backup_records force row level security;
alter table private.google_drive_backup_restore_requests enable row level security; alter table private.google_drive_backup_restore_requests force row level security;
alter table private.google_drive_backup_jobs enable row level security; alter table private.google_drive_backup_jobs force row level security;
revoke all on all tables in schema private from public, anon, authenticated;
