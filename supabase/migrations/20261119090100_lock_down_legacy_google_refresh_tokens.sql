-- Task 2A final cutover migration. DO NOT apply until:
-- 1) secure client + Edge Functions are deployed,
-- 2) legacy rows have been copied by the approved migration worker,
-- 3) existing Sheets sync has passed staging and production smoke tests.
--
-- This migration deliberately preserves legacy rows for server-only rollback.
-- A later, separately approved retirement migration may delete verified copies.

drop policy if exists "Users can read their own google refresh token" on public.google_refresh_tokens;
drop policy if exists "Users can store their own google refresh token" on public.google_refresh_tokens;
drop policy if exists "Users can update their own google refresh token" on public.google_refresh_tokens;
drop policy if exists "Users can delete their own google refresh token" on public.google_refresh_tokens;

alter table public.google_refresh_tokens enable row level security;
alter table public.google_refresh_tokens force row level security;
revoke all on table public.google_refresh_tokens from public, anon, authenticated;
