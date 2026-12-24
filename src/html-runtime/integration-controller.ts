import { getDriveBackupStatus, startDriveBackupConnection } from '../lib/googleDriveBackup';
import { getSecureGoogleSheetsStatus, startSecureGoogleSheetsConnection } from '../lib/secureGoogleSheets';
import { createTelegramLink, getTelegramLinkStatus } from '../lib/telegramConnect';
import { isLocalIsolation } from '../lib/supabase';
import type { HtmlRuntimeStore } from './store';

/** Integration controller is the only HTML-runtime boundary permitted to call
 * integration services. Presentation adapters consume state only. */
export class IntegrationController {
  constructor(private readonly store: HtmlRuntimeStore) {}

  async refreshStatuses(): Promise<void> {
    this.requireNonLocal('Integration status requests');
    const [sheets, drive, telegram] = await Promise.all([getSecureGoogleSheetsStatus(), getDriveBackupStatus(), getTelegramLinkStatus()]);
    this.store.update((state) => ({ ...state, integrations: {
      googleSheets: sheets.connected ? 'connected' : 'disconnected',
      googleDrive: drive.connected ? 'connected' : 'disconnected',
      telegram: telegram.connected ? 'connected' : 'disconnected',
    }}));
  }

  async connectGoogleSheets(): Promise<void> {
    this.requireNonLocal('Google Sheets authorization');
    await startSecureGoogleSheetsConnection();
  }

  async connectGoogleDrive(): Promise<void> {
    this.requireNonLocal('Google Drive authorization');
    await startDriveBackupConnection();
  }

  async beginTelegramConnection() {
    this.requireNonLocal('Telegram connection');
    return createTelegramLink();
  }

  private requireNonLocal(action: string): void {
    if (this.store.getState().identity.storageScope.startsWith('stage:')) throw new Error(`${action} is disabled in authenticated staging.`);
    if (isLocalIsolation()) throw new Error(`${action} is disabled in local isolation.`);
  }
}
