import { decryptSecret, encryptSecret } from './googleSheetsSecure.ts';

export type MigrationCursor = { updatedAt: string; userId: string };

const isCursor = (value: unknown): value is MigrationCursor => {
  if (!value || typeof value !== 'object') return false;
  const cursor = value as Record<string, unknown>;
  return typeof cursor.updatedAt === 'string' && typeof cursor.userId === 'string'
    && !Number.isNaN(Date.parse(cursor.updatedAt))
    && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(cursor.userId);
};

// AES-GCM makes the ordering state confidential and tamper-evident. The
// caller receives a single opaque string, never the legacy account UUID.
export const sealMigrationCursor = async (cursor: MigrationCursor, tokenKey: string) => {
  const encrypted = await encryptSecret(JSON.stringify(cursor), tokenKey);
  return `${encrypted.iv}.${encrypted.ciphertext}`;
};

export const openMigrationCursor = async (value: unknown, tokenKey: string): Promise<MigrationCursor | null> => {
  if (typeof value !== 'string' || value.length > 4096) return null;
  const [iv, ciphertext, extra] = value.split('.');
  if (!iv || !ciphertext || extra) return null;
  try {
    const decoded = JSON.parse(await decryptSecret(ciphertext, iv, tokenKey));
    return isCursor(decoded) ? decoded : null;
  } catch { return null; }
};
