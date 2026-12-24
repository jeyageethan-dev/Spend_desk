import { adminClient, encryptSecret, getConfig, json, withSecureDatabase } from '../_shared/googleSheetsSecure.ts';
import { decideTokenMigration } from '../_shared/googleSheetsTokenMigration.ts';
import { openMigrationCursor, sealMigrationCursor } from '../_shared/googleSheetsTokenMigrationCursor.ts';

// One-time, manually invoked migration worker. It is inert until deployed and
// GOOGLE_SHEETS_TOKEN_MIGRATION_SECRET is configured. It never deletes legacy rows
// or returns refresh-token material. The opaque-to-clients cursor contains only
// migration ordering metadata, so an approved operator can resume safely.
Deno.serve(async (request) => {
  if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  const config = getConfig();
  const expected = Deno.env.get('GOOGLE_SHEETS_TOKEN_MIGRATION_SECRET');
  if (!config || !expected || request.headers.get('X-Google-Sheets-Migration-Key') !== expected) return json({ error: 'unauthorized' }, 401);
  const db = adminClient(config);
  const payload = await request.json().catch(() => ({}));
  const limit = Math.min(Math.max(Number(payload.limit) || 10, 1), 25);
  const cursor = await openMigrationCursor(payload.cursor, config.tokenKey);
  if (payload.cursor !== undefined && !cursor) return json({ error: 'invalid_cursor' }, 400);

  let query = db
    .from('google_refresh_tokens')
    .select('user_id, refresh_token, updated_at')
    .order('updated_at', { ascending: true })
    .order('user_id', { ascending: true })
    .limit(limit);
  if (cursor) {
    query = query.or(`updated_at.gt.${cursor.updatedAt},and(updated_at.eq.${cursor.updatedAt},user_id.gt.${cursor.userId})`);
  }
  const { data: rows, error } = await query;
  if (error) return json({ error: 'legacy_lookup_failed' }, 500);
  let migrated = 0;
  let skipped = 0;
  let alreadyProcessed = 0;
  let failed = 0;
  for (const row of rows || []) {
    try {
      const outcome = await withSecureDatabase(config, async (database) => {
        const transaction = database.createTransaction('google_sheets_token_migration', { isolation_level: 'serializable' });
        await transaction.begin();
        try {
          // The advisory lock also covers the no-row case, so concurrent
          // invocations cannot both migrate or overwrite the same user.
          await transaction.queryObject`select pg_advisory_xact_lock(hashtextextended(cast(${row.user_id} as text), 0))`;
          const ledger = await transaction.queryObject<{ status: 'migrated' | 'skipped' | 'failed' }>
            `select status from private.google_sheets_token_migrations where user_id = ${row.user_id} for update`;
          const connection = await transaction.queryObject<{ status: string }>
            `select status from private.google_sheets_connections where user_id = ${row.user_id} for update`;
          const decision = decideTokenMigration(ledger.rows[0]?.status || null, connection.rows[0]?.status || null);
          if (decision === 'already_processed') { await transaction.commit(); return decision; }
          if (decision === 'skip_existing_secure_connection') {
            await transaction.queryObject`
              insert into private.google_sheets_token_migrations (user_id, source_updated_at, status, error_code)
              values (${row.user_id}, ${row.updated_at}, 'skipped', 'secure_connection_exists')
              on conflict (user_id) do nothing`;
            await transaction.commit();
            return decision;
          }
          const encrypted = await encryptSecret(row.refresh_token, config.tokenKey);
          await transaction.queryObject`
            insert into private.google_sheets_connections (user_id, refresh_token_ciphertext, refresh_token_iv, encryption_key_version, status, updated_at)
            values (${row.user_id}, ${encrypted.ciphertext}, ${encrypted.iv}, 1, 'connected', now())
            on conflict (user_id) do update set refresh_token_ciphertext = excluded.refresh_token_ciphertext, refresh_token_iv = excluded.refresh_token_iv, encryption_key_version = excluded.encryption_key_version, status = 'connected', updated_at = now()`;
          await transaction.queryObject`
            insert into private.google_sheets_token_migrations (user_id, source_updated_at, status, error_code)
            values (${row.user_id}, ${row.updated_at}, 'migrated', null)
            on conflict (user_id) do update set source_updated_at = excluded.source_updated_at, migrated_at = now(), status = 'migrated', error_code = null`;
          await transaction.commit();
          return decision;
        } catch (error) {
          await transaction.rollback().catch(() => undefined);
          throw error;
        }
      });
      if (outcome === 'migrate') migrated += 1;
      else if (outcome === 'skip_existing_secure_connection') skipped += 1;
      else alreadyProcessed += 1;
    } catch {
      failed += 1;
      try {
        await withSecureDatabase(config, async (database) => {
          await database.queryObject`
            insert into private.google_sheets_token_migrations (user_id, status, error_code)
            values (${row.user_id}, 'failed', 'write_or_encrypt_failed')
            on conflict (user_id) do update set migrated_at = now(), status = 'failed', error_code = 'write_or_encrypt_failed'`;
        });
      } catch { /* Preserve the next batch and report only aggregate counts. */ }
    }
  }
  const last = rows?.at(-1);
  const nextCursor = last ? await sealMigrationCursor({ updatedAt: last.updated_at, userId: last.user_id }, config.tokenKey) : null;
  return json({ migrated, skipped, alreadyProcessed, failed, inspected: rows?.length || 0, nextCursor, complete: !last || (rows?.length || 0) < limit });
});
