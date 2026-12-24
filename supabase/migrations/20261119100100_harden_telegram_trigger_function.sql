-- Task 1: retain the SECURITY DEFINER trigger semantics while preventing the
-- helper from being invoked directly through the public Data API/RPC surface.
-- This is forward-only and does not alter Telegram links or token rows.

alter function public.enforce_telegram_token_limits()
  set search_path = pg_catalog, public;

revoke all on function public.enforce_telegram_token_limits() from public, anon, authenticated;

-- Existing trigger execution is preserved: PostgreSQL invokes the trigger as
-- part of INSERT processing rather than through a caller's RPC EXECUTE grant.
comment on function public.enforce_telegram_token_limits() is
  'Internal Telegram link-token trigger helper. Direct API/RPC execution is forbidden.';
