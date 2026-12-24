# Workspace release gate (staged; no enrollment)
Current preview keeps QA and ordinary accounts separate. Do not enable `VITE_WORKSPACE_CANDIDATE` or `SPENDDESK_WORKSPACE_ENABLED` on the shared project yet.

## Preflight results (2026-12-14)
- Workspace RLS enabled, four authenticated ownership policies, unique user_id constraint.
- Existing authenticated clients can still INSERT, UPDATE and DELETE their own rows directly.
- Candidate RPC absent; no isolated Supabase branch available.
- No migration, grant revocation, or live user data change performed.

## Required isolated verification
1. Create or use a separate test database with synthetic data (no production copies); confirm costs and access before provisioning.
2. Apply reviewed schema/RPC in that environment. Test anon rejection, two authenticated identities, cross-owner rejection, insert-once, stale update, same-candidate retry, tombstones and invalid payloads; verify actual database state after each request.
3. Inventory and migrate all old direct writers (including legacy realtime/broadcast and Google/Telegram paths). A client-callable CAS RPC and legacy table grants can bypass Edge ledger validation. Before a general release, design an exclusive validated write path, restrict execution and table writes to that path, and test compatibility. Do not revoke existing grants blindly.
4. Verify recoverable database backup, rollback procedure and legacy client compatibility; test settings before first transaction, owner-email changes, sign-out, concurrent devices, and actual browser controls.
5. Deploy the candidate function with JWT verification, exact approved origins, and the server enable flag only after the preceding tests. Candidate frontend also requires an explicit build flag and an owner-bound capability response. No flag may substitute for actual authorization.
6. External integrations remain QA-only until separately tested for per-user credentials, OAuth scopes, delivery isolation, disconnect and retry semantics.
7. Release the normal authenticated entry point only after final approval and end-to-end verification.

## Rollback
Disable the candidate server and frontend flags; keep prior stable release. Preserve pending drafts and confirmed records. Revert only reviewed schema/permission changes with tested migration rollback; never delete workspaces or reset the database to undo a UI deployment.

## Staged live infrastructure — 2026-12-14
The additive `spenddesk_validated_workspace_empty_rollout` migration was applied to the shared Supabase project after 43 isolated SQL tests passed. It adds an empty enrollment table, three restrictive browser-write policies that apply only to enrolled accounts, and a SECURITY INVOKER CAS RPC callable only by service_role. The previous client-callable candidate RPC was not installed. Read-only live inspection confirmed zero enrolled accounts, RLS enabled, no self-enrollment permission, no anon/authenticated RPC execute privilege, and existing legacy update grants retained. The separate candidate Edge Function was deployed with JWT verification enabled. No account was enrolled, no rollout flags were changed, and no workspace records were written. Live signed-in capability, save, integration, and rollback tests remain mandatory before enrollment. Leaked-password protection is still disabled. In an enrollment rollback, first prevent candidate requests, coordinate with active saves, then remove the enrollment and verify legacy sync; do not reset workspace records.
