import { saveCloudWorkspace, type CloudWorkspace } from '../lib/cloudWorkspace';
import { clearPendingSync, hasPendingSync } from '../lib/pendingSync';
import { readSheetOutbox } from '../lib/sheetOutbox';
import { isLocalIsolation } from '../lib/supabase';
import type { HtmlRuntimeStore } from './store';
import type { WorkspaceController } from './workspace-controller';

/** Coordinates durable sync. It never runs on unload and has one in-flight
 * lock per engine instance, preventing duplicate page-transition writes. */
export class SynchronizationController {
  private inFlight: Promise<void> | null = null;

  constructor(private readonly store: HtmlRuntimeStore, private readonly workspace: WorkspaceController) {}

  async flushCloud(): Promise<void> {
    this.workspace.assertLegacyWritable();
    if (this.inFlight) return this.inFlight;
    if (isLocalIsolation()) throw new Error('Cloud synchronization is disabled in local isolation.');
    const state = this.store.getState();
    if (!state.workspace || !state.identity.userId || !state.identity.email) return;
    this.inFlight = this.performFlush();
    try { await this.inFlight; } finally { this.inFlight = null; }
  }

  rehydrateQueue(): void {
    const scope = this.workspace.getScope();
    const sheet = readSheetOutbox(scope);
    this.store.update((state) => ({ ...state, sync: { ...state.sync, phase: hasPendingSync(scope) || sheet.dirty ? 'queued' : 'idle' } }));
  }

  private async performFlush(): Promise<void> {
    const state = this.store.getState();
    const workspace = state.workspace!;
    const snapshot: CloudWorkspace = {
      version: 1,
      updatedAt: Date.now(),
      transactions: workspace.transactions,
      lendItems: workspace.lendItems,
      categories: workspace.categories,
      budgetConfig: workspace.budget,
      alertPhone: state.settings.alertPhone,
      telegramAlertConfig: { enabled: false, chatId: '' },
      activeSheet: workspace.activeSheet,
      profile: workspace.profile,
      currency: state.settings.currency,
      dailyRefresh: state.settings.dailyRefresh,
      owner: this.workspace.getScope(),
    };
    this.store.update((current) => ({ ...current, sync: { ...current.sync, phase: 'syncing', lastError: null } }));
    try {
      await saveCloudWorkspace(snapshot);
      const scope = this.workspace.getScope();
      clearPendingSync(scope);
      // A Supabase acknowledgement does not acknowledge Google Sheets.
      this.store.update((current) => ({ ...current, sync: { ...current.sync, phase: 'idle', pendingTransactionWrites: 0, pendingLendWrites: 0, settingsDirty: false, lastError: null } }));
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Synchronization failed.';
      this.store.update((current) => ({ ...current, sync: { ...current.sync, phase: 'error', lastError: message } }));
      throw error;
    }
  }
}
