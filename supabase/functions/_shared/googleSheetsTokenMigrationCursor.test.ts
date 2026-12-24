import { assert, assertEquals } from 'jsr:@std/assert@1';
import { openMigrationCursor, sealMigrationCursor } from './googleSheetsTokenMigrationCursor.ts';

const testKey = 'MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY';
const fixture = { updatedAt: '2026-11-19T15:00:00.000Z', userId: '11111111-1111-4111-8111-111111111111' };

Deno.test('sealed cursor is opaque and round-trips only with the server key', async () => {
  const cursor = await sealMigrationCursor(fixture, testKey);
  assert(!cursor.includes(fixture.userId));
  assertEquals(await openMigrationCursor(cursor, testKey), fixture);
  assertEquals(await openMigrationCursor(`${cursor}x`, testKey), null);
});
