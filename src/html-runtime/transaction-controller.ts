import { validateSalaryChange, salaryActive } from '../lib/salaryLedger';
import { buildCarryForwardTransaction, evaluateCarryForward, findTodayCarryForward } from '../lib/dailyCarryForward';
import { calculateSummary, filterTransactions, getLocalDateString, sanitizeTransactions } from '../lib/calculations';
import { markSheetSyncDirty } from '../lib/sheetOutbox';
import { loadPendingSync, markTransactionDelete, markTransactionUpsert } from '../lib/pendingSync';
import { markTxIdDeleted, markTxIdsDeleted, unmarkTxIdDeleted } from '../lib/storage';
import type { FilterState, Transaction, TransactionType } from '../types/finance';
import type { HtmlRuntimeStore } from './store';
import type { WorkspaceController } from './workspace-controller';

export type TransactionDraft = Omit<Transaction, 'id' | 'createdAt'>;

const validAmount = (amount: number) => Number.isFinite(amount) && amount > 0;
const uniqueId = () => `tx-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

export class TransactionController {
  constructor(private readonly store: HtmlRuntimeStore, private readonly workspace: WorkspaceController) {}

  list(filter: FilterState): Transaction[] {
    return filterTransactions(this.records(), filter);
  }

  summary(filter: FilterState) {
    return calculateSummary(this.records(), this.list(filter));
  }

  create(draft: TransactionDraft): Transaction {
    this.validate(draft);
    const transaction: Transaction = { ...draft, id: uniqueId(), createdAt: Date.now(), amount: Math.abs(draft.amount) };
    this.save([transaction, ...this.records()], transaction);
    return transaction;
  }

  update(id: string, draft: TransactionDraft): Transaction {
    this.validate(draft);
    const current = this.records().find((item) => item.id === id);
    if (!current) throw new Error('Transaction was not found.');
    if(this.workspace.isStageDraft() && this.isLinked(id))throw Error('Manage linked records from Lend & Borrow.');
    if (current.salaryMovement && current.salaryMovement!=='external') throw new Error('Manage linked records from Lend & Borrow.');
    const next: Transaction = { ...current, ...draft, amount: Math.abs(draft.amount) };
    if(current.isCarryForward && (draft.salarySource==='Salary'||draft.salaryMovement))throw Error('Opening balances cannot be reallocated as salary.');
    this.save(this.records().map((item) => item.id === id ? next : item), next);
    return next;
  }

  delete(id: string): void { this.deleteMany([id]); }

  restoreDeleted(items: Transaction[], scope: string): void {
    if (scope !== this.workspace.getScope()) throw new Error("Account changed; undo unavailable.");
    if (items.some(t => this.records().some(x => x.id === t.id))) throw new Error("Record already exists; undo unavailable.");
    validateSalaryChange(this.records(), [...items, ...this.records()]);
    this.workspace.persistTransactions([...items, ...this.records()]);
    if(this.workspace.isStageDraft()){this.workspace.markDraftChanged();return;}
    for (const t of items) { unmarkTxIdDeleted(t.id, scope); markTransactionUpsert(t, scope); }
    markSheetSyncDirty(scope); this.refreshQueue();
  }

  deleteMany(ids: string[]): void {
    const unique = Array.from(new Set(ids)).filter((id) => this.records().some((item) => item.id === id));
    if (!unique.length) return;
    if(this.workspace.isStageDraft()&&unique.some(id=>this.isLinked(id)))throw Error('Manage linked records from Lend & Borrow.');
    if(this.records().some(t=>unique.includes(t.id)&&t.salaryMovement&&['lend','borrow','receive','repay'].includes(t.salaryMovement)))throw Error('Manage linked records from Lend & Borrow.');
    const scope = this.workspace.getScope();
    const next = this.records().filter((item) => !unique.includes(item.id));
    validateSalaryChange(this.records(), next);
    this.workspace.persistTransactions(next);
    if(this.workspace.isStageDraft()){this.workspace.markDraftChanged();return;}
    markTxIdsDeleted(unique, scope);
    unique.forEach((id) => markTransactionDelete(id, scope));
    markSheetSyncDirty(scope);
    this.refreshQueue();
  }

  offerCarryForward(today = getLocalDateString()) {
    if(salaryActive(this.records()))return null; // Salary ledger already rolls both balances forward.
    return evaluateCarryForward({ transactions: this.records(), today, email: this.workspace.getScope() });
  }

  acceptCarryForward(today = getLocalDateString()): Transaction | null {
    if (findTodayCarryForward(this.records(), today)) return null;
    const offer = this.offerCarryForward(today);
    if (!offer) return null;
    return this.create(buildCarryForwardTransaction(offer, today));
  }

  private save(next: Transaction[], changed: Transaction): void {
    const scope = this.workspace.getScope();
    validateSalaryChange(this.records(), next);
    this.workspace.persistTransactions(this.workspace.isStageDraft()?next:sanitizeTransactions(next));
    if(this.workspace.isStageDraft()){this.workspace.markDraftChanged();return;}
    unmarkTxIdDeleted(changed.id, scope);
    markTransactionUpsert(changed, scope);
    markSheetSyncDirty(scope);
    this.refreshQueue();
  }

  private refreshQueue(): void {
    const scope = this.workspace.getScope();
    const pending = loadPendingSync(scope);
    this.store.update((state) => ({ ...state, sync: {
      ...state.sync,
      phase: 'queued',
      pendingTransactionWrites: pending.transactionDeletes.length + Object.keys(pending.transactionUpserts).length,
      pendingLendWrites: pending.lendDeletes.length + Object.keys(pending.lendUpserts).length,
      settingsDirty: pending.settingsDirty,
    }}));
  }

  private isLinked(id:string):boolean {return (this.store.getState().workspace?.lendItems||[]).some(l=>l.principalTxId===id||l.settlementTxId===id||l.settlementTxIds?.includes(id));}
  private records(): Transaction[] { return this.store.getState().workspace?.transactions || []; }

  private validate(draft: TransactionDraft): void {
    if(draft.salaryCashAmount!==undefined&&(!Number.isFinite(draft.salaryCashAmount)||draft.salaryCashAmount<0||draft.salaryCashAmount>draft.amount||draft.type!=='cash_added'||draft.salarySource!=='Salary'))throw Error('Cash salary must be between zero and the total salary.');
    if (!validAmount(draft.amount)) throw new Error('Enter a valid transaction amount.');
    if (!draft.date) throw new Error('A transaction date is required.');
    if (!draft.category?.trim()) throw new Error('A transaction category is required.');
    if (!['cash_added', 'cash_expense', 'card_expense'].includes(draft.type as TransactionType)) throw new Error('Unsupported transaction type.');
  }
}

