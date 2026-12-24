import type { RealtimeChannel } from '@supabase/supabase-js';
import { fetchCloudWorkspace, subscribeToCloudWorkspace, unsubscribeFromCloudWorkspace, type CloudWorkspace } from '../lib/cloudWorkspace';
import { isLocalIsolation } from '../lib/supabase';
import { clearPendingSync, loadPendingSync } from '../lib/pendingSync';
import {
  clearScopedWorkspaceData,
  loadStoredAlertPhone, loadStoredBudgetConfig, loadStoredCategoryDefs, loadStoredLendItems,
  loadStoredProfile, loadStoredSheetMeta, loadStoredTransactions,
  saveStoredBudgetConfig, saveStoredCategoryDefs, saveStoredLendItems, saveStoredProfile,
  saveStoredSheetMeta, saveStoredTransactions,
} from '../lib/storage';
import type { LendItem, Transaction } from '../types/finance';
import type { HtmlRuntimeStore } from './store';
import type { RuntimeWorkspace } from './contracts';

const scopeOf = (email?: string | null) => email?.trim().toLowerCase() || 'guest';

export class WorkspaceController {
  private channel: RealtimeChannel | null = null;
  private scope = 'guest';
  private disposed = false;
  private readOnly = false;
  private draft = false;
  private stageLocked = false;
  private stageLockReason = 'Cloud changed. Open Sync status to review your draft.';
  private stageJournal?: (workspace:RuntimeWorkspace)=>void;

  constructor(private readonly store: HtmlRuntimeStore) {}

  async initialize(email?: string | null, userId?: string | null): Promise<void> {
    if (this.isStageWorkspace()) throw new Error('Authenticated staging workspace is read-only.');
    await this.disposeSubscription();
    this.disposed = false;
    this.scope = scopeOf(email);
    const pending = loadPendingSync(this.scope);
    let categories=loadStoredCategoryDefs(this.scope);
    if(this.scope==='guest'&&!userId&&typeof document!=='undefined'&&document.documentElement.dataset.nativeShellPreview==='true'&&new URLSearchParams(location.search).get('demo')==='1'){
      // Remove the former reserved default; user-created category IDs and all transactions stay intact.
      const custom=categories.filter(c=>c.id!=='cat-salary');
      if(custom.length!==categories.length){categories=custom;saveStoredCategoryDefs(categories,this.scope);}
    }
    const workspace = {
      transactions: loadStoredTransactions(this.scope),
      lendItems: loadStoredLendItems(this.scope),
      categories,
      budget: loadStoredBudgetConfig(this.scope),
      activeSheet: loadStoredSheetMeta(this.scope),
      profile: loadStoredProfile(this.scope),
    };
    this.store.update((state) => ({
      ...state,
      phase: 'ready',
      identity: { ...state.identity, email: email || null, userId: userId || null, storageScope: this.scope },
      workspace,
      settings: { ...state.settings, alertPhone: loadStoredAlertPhone(this.scope) },
      sync: {
        ...state.sync,
        phase: pending.settingsDirty || pending.transactionDeletes.length || pending.lendDeletes.length || Object.keys(pending.transactionUpserts).length || Object.keys(pending.lendUpserts).length ? 'queued' : 'idle',
        pendingTransactionWrites: pending.transactionDeletes.length + Object.keys(pending.transactionUpserts).length,
        pendingLendWrites: pending.lendDeletes.length + Object.keys(pending.lendUpserts).length,
        settingsDirty: pending.settingsDirty,
        subscriptionOwner: null,
      },
    }));
  }

  /** Staging uses an in-memory projection, never legacy email-scoped storage. */
  initializeReadOnly(user: {id:string;email?:string}, workspace: RuntimeWorkspace, remote: CloudWorkspace|null): void {
    if (!user.email) throw new Error('An email account is required.');
    this.readOnly = true;
    this.scope = 'stage:'+user.id;
    this.store.update(state=>({...state,phase:'ready',identity:{authStatus:'signed_in',userId:user.id,email:user.email!.trim().toLowerCase(),storageScope:this.scope},workspace,settings:{...state.settings,currency:remote?.currency||state.settings.currency,alertPhone:remote?.alertPhone||'',dailyRefresh:remote?.dailyRefresh??state.settings.dailyRefresh},sync:{...state.sync,phase:'idle',subscriptionOwner:null}}));
  }
  initializeDraft(user: {id:string;email?:string}, workspace: RuntimeWorkspace, remote: CloudWorkspace|null): void {
    this.initializeReadOnly(user, workspace, remote); this.readOnly = false; this.draft = true;
  }
  setStageJournal(save:(workspace:RuntimeWorkspace)=>void):void { this.stageJournal=save; }
  persistStageRows(transactions:Transaction[],lendItems:LendItem[]):void {
    this.assertWritable();if(!this.draft)throw Error('Not a staging draft.');
    const current=this.store.getState().workspace;if(!current)throw Error('Workspace not loaded.');
    const next={...current,transactions,lendItems};
    this.stageJournal?.(next); // persist before exposing changes to the UI
    this.store.update(state=>({...state,workspace:next}));
  }
  isStageWorkspace(): boolean { return this.readOnly || this.draft; }
  isStageDraft(): boolean { return this.draft; }
  lockStageDraft(locked:boolean,reason?:string): void { this.stageLocked = locked; if(reason)this.stageLockReason=reason; }
  markDraftChanged(): void { if(this.draft) this.store.update(state=>({...state,sync:{...state.sync,phase:'queued'}})); }
  assertLegacyWritable(): void { this.assertWritable(); if(this.isStageWorkspace()) throw Error('This action is not available in authenticated staging.'); }
  getScope(): string { return this.scope; }
  isReadOnly(): boolean { return this.readOnly; }
  assertWritable(): void { if(this.readOnly)throw new Error('Read-only tab. Close the other editing tab and choose Retry editing.');if(this.stageLocked)throw new Error(this.stageLockReason);this.ensureActive(); }

  async clearLocalData(): Promise<void> {
    this.assertLegacyWritable();
    const { email, userId } = this.store.getState().identity;
    clearScopedWorkspaceData(this.scope);
    clearPendingSync(this.scope);
    await this.initialize(email, userId);
  }

  persistTransactions(transactions: Transaction[]): void {
    this.assertWritable();
    if(this.draft){this.persistStageRows(transactions,this.store.getState().workspace!.lendItems);return;}
    saveStoredTransactions(transactions, this.scope);
    if (JSON.stringify(loadStoredTransactions(this.scope)) !== JSON.stringify(transactions)) throw new Error('Unable to save locally. Check available browser storage and try again.');
    this.store.update((state) => ({ ...state, workspace: state.workspace ? { ...state.workspace, transactions } : state.workspace }));
  }

  persistLendItems(lendItems: LendItem[]): void {
    this.assertWritable();
    if(this.draft){this.persistStageRows(this.store.getState().workspace!.transactions,lendItems);return;}
    saveStoredLendItems(lendItems, this.scope);
    if (JSON.stringify(loadStoredLendItems(this.scope)) !== JSON.stringify(lendItems)) throw new Error('Unable to save lending records locally.');
    this.store.update((state) => ({ ...state, workspace: state.workspace ? { ...state.workspace, lendItems } : state.workspace }));
  }

  /** Apply an already-authorized cloud snapshot. Owner validation happens
   * before writes, preventing a delayed channel message from another account
   * overwriting this page's local workspace. */
  applyCloudWorkspace(remote: CloudWorkspace): boolean {
    this.assertLegacyWritable();
    if (remote.owner && remote.owner !== this.scope) return false;
    const scope = this.scope;
    const transactions = remote.transactions || [];
    const lendItems = remote.lendItems || [];
    saveStoredTransactions(transactions, scope);
    saveStoredLendItems(lendItems, scope);
    saveStoredCategoryDefs(remote.categories || [], scope);
    saveStoredBudgetConfig(remote.budgetConfig, scope);
    saveStoredSheetMeta(remote.activeSheet || null, scope);
    saveStoredProfile(remote.profile || {}, scope);
    this.store.update((state) => ({
      ...state,
      workspace: state.workspace ? {
        ...state.workspace,
        transactions,
        lendItems,
        categories: remote.categories || [],
        budget: remote.budgetConfig,
        activeSheet: remote.activeSheet || null,
        profile: remote.profile || state.workspace.profile,
      } : state.workspace,
      settings: { ...state.settings, currency: remote.currency || state.settings.currency, alertPhone: remote.alertPhone || state.settings.alertPhone, dailyRefresh: remote.dailyRefresh ?? state.settings.dailyRefresh },
    }));
    return true;
  }

  async hydrateCloudWorkspace(): Promise<boolean> {
    this.assertLegacyWritable();
    if (isLocalIsolation()) return false;
    const remote = await fetchCloudWorkspace();
    return remote ? this.applyCloudWorkspace(remote) : false;
  }

  async startRealtime(onWorkspace: (workspace: CloudWorkspace) => void): Promise<void> {
    this.assertLegacyWritable();
    const owner = this.scope;
    this.channel = await subscribeToCloudWorkspace((workspace) => {
      if (this.disposed || owner !== this.scope || (workspace.owner && workspace.owner !== owner)) return;
      onWorkspace(workspace);
    });
    this.store.update((state) => ({ ...state, sync: { ...state.sync, subscriptionOwner: this.channel ? owner : null } }));
  }

  async disposeSubscription(): Promise<void> {
    if (this.channel) unsubscribeFromCloudWorkspace(this.channel);
    this.channel = null;
    this.store.update((state) => ({ ...state, sync: { ...state.sync, subscriptionOwner: null } }));
  }

  async dispose(): Promise<void> {
    this.disposed = true;
    await this.disposeSubscription();
  }

  private ensureActive(): void {
    if (this.disposed) throw new Error('Workspace controller is disposed.');
  }
}
