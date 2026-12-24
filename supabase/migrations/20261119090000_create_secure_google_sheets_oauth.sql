-- Task 2A: secure Google Sheets OAuth storage.
-- Forward-only. Do not apply until the Edge Function secrets, callback URL,
-- staging verification, and approved release plan are in place.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.google_sheets_connections (
  user_id uuid primary key references auth.users(id) on delete cascade,
  refresh_token_ciphertext text not null,
  refresh_token_iv text not null,
  encryption_key_version integer not null default 1 check (encryption_key_version > 0),
  granted_scopes text[] not null default '{}',
  google_subject_fingerprint text,
  status text not null default 'connected' check (status in ('connected', 'reconnect_required', 'disconnected')),
  connected_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  revoked_at timestamptz
);

create table if not exists private.google_sheets_oauth_states (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  state_hash text not null unique,
  pkce_verifier_ciphertext text not null,
  pkce_verifier_iv text not null,
  encryption_key_version integer not null default 1 check (encryption_key_version > 0),
  redirect_origin text not null,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists google_sheets_oauth_states_expiry_idx
  on private.google_sheets_oauth_states (expires_at, used_at);

create table if not exists private.google_sheets_token_migrations (
  user_id uuid primary key references auth.users(id) on delete cascade,
  migrated_at timestamptz not null default now(),
  source_updated_at timestamptz,
  status text not null check (status in ('migrated', 'skipped', 'failed')),
  error_code text
);

alter table private.google_sheets_connections enable row level security;
alter table private.google_sheets_connections force row level security;
alter table private.google_sheets_oauth_states enable row level security;
alter table private.google_sheets_oauth_states force row level security;
alter table private.google_sheets_token_migrations enable row level security;
alter table private.google_sheets_token_migrations force row level security;

revoke all on all tables in schema private from public, anon, authenticated;
revoke all on all sequences in schema private from public, anon, authenticated;

comment on schema private is 'Server-only SpendDesk data. Never expose through PostgREST.';
