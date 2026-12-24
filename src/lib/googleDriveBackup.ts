import { getStoredSupabaseConfig, getSupabase } from './supabase';

export const isGoogleDriveBackupEnabled = () => import.meta.env.VITE_ENABLE_GOOGLE_DRIVE_BACKUP === 'true';

const invoke = async <T>(functionName: 'google-drive-backups' | 'google-drive-backup-oauth', action: string, payload: Record<string, unknown> = {}): Promise<T> => {
  if (!isGoogleDriveBackupEnabled()) throw new Error('Google Drive Backup is not enabled yet.');
  const { data: { session } } = await getSupabase().auth.getSession();
  if (!session?.access_token) throw new Error('Sign in is required.');
  const { url, anonKey } = getStoredSupabaseConfig();
  const response = await fetch(`${url.replace(/\/$/, '')}/functions/v1/${functionName}`, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: anonKey, Authorization: `Bearer ${session.access_token}` }, body: JSON.stringify({ action, ...payload }) });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(typeof body.error === 'string' ? body.error : 'Google Drive Backup is unavailable.');
  return body as T;
};

export interface DriveBackupStatus { connected: boolean; status: string; schedule?: { cadence: string; timezone: string; nextRunAt: string | null }; backups: number; }
export interface DriveBackupRecord { id: string; createdAt: string; sizeBytes: number; formatVersion: number; workspaceSchemaVersion: number; kind: string; }
export const getDriveBackupStatus = () => invoke<DriveBackupStatus>('google-drive-backups', 'status');
export const startDriveBackupConnection = async () => {
  const { authorizationUrl } = await invoke<{ authorizationUrl: string }>('google-drive-backup-oauth', 'start');
  if (!/^https:\/\/accounts\.google\.com\//.test(authorizationUrl)) throw new Error('Google authorization could not be started.');
  window.location.assign(authorizationUrl);
};
export const disconnectDriveBackup = () => invoke<{ disconnected: boolean }>('google-drive-backup-oauth', 'disconnect');
export const configureDriveBackupSchedule = (schedule: { cadence: 'manual' | 'daily' | 'weekly' | 'monthly'; timezone: string; localTime?: string; weekday?: number; monthday?: number }) => invoke('google-drive-backups', 'schedule', schedule);
export const createDriveBackup = () => invoke<{ record: DriveBackupRecord }>('google-drive-backups', 'backup');
export const listDriveBackups = () => invoke<{ backups: DriveBackupRecord[] }>('google-drive-backups', 'list');
export const previewDriveBackupRestore = (backupId: string) => invoke<{ restoreRequestId: string; summary: { transactions: number; lendItems: number | null; createdAt: string | null } }>('google-drive-backups', 'preview', { backupId });
export const confirmDriveBackupRestore = (restoreRequestId: string) => invoke<{ restored: boolean }>('google-drive-backups', 'restore', { restoreRequestId, confirmation: 'RESTORE' });

export const createRecoveryKeyPackage = async (passphrase: string) => {
  if (passphrase.length < 12) throw new Error('Use a recovery passphrase with at least 12 characters.');
  const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const publicKey = await crypto.subtle.exportKey('jwk', pair.publicKey);
  const privateKey = await crypto.subtle.exportKey('jwk', pair.privateKey);
  const salt = crypto.getRandomValues(new Uint8Array(16)); const iv = crypto.getRandomValues(new Uint8Array(12));
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 310000, hash: 'SHA-256' }, material, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(privateKey)));
  const base64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
  return { publicKey, packageJson: JSON.stringify({ version: 1, algorithm: 'P-256 ECDH + PBKDF2-SHA256 + AES-256-GCM', salt: base64(salt), iv: base64(iv), ciphertext: base64(new Uint8Array(encrypted)) }, null, 2) };
};
export const registerDriveBackupRecoveryKey = (publicKey: JsonWebKey) => invoke('google-drive-backups', 'recovery_key', { publicKey });
