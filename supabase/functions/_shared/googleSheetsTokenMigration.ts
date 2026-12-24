export type MigrationLedgerStatus = 'migrated' | 'skipped' | 'failed' | null;

export type MigrationDecision = 'migrate' | 'skip_existing_secure_connection' | 'already_processed';

// This is deliberately pure so retry behaviour is independently testable.
// A completed migration ledger entry always wins; an active secure connection
// must never be overwritten by a legacy browser token.
export const decideTokenMigration = (
  ledgerStatus: MigrationLedgerStatus,
  secureConnectionStatus: string | null,
): MigrationDecision => {
  if (ledgerStatus === 'migrated' || ledgerStatus === 'skipped') return 'already_processed';
  if (secureConnectionStatus === 'connected') return 'skip_existing_secure_connection';
  return 'migrate';
};
