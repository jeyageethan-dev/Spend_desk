import assert from 'node:assert/strict';

const data = new Map<string, string>();
const storage = {
  getItem: (key: string) => data.get(key) ?? null,
  setItem: (key: string, value: string) => data.set(key, String(value)),
  removeItem: (key: string) => data.delete(key),
  clear: () => data.clear(),
  key: (index: number) => [...data.keys()][index] ?? null,
  get length() { return data.size; },
};
Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true });
Object.defineProperty(globalThis, 'sessionStorage', { value: storage, configurable: true });
Object.defineProperty(globalThis, 'navigator', { value: { onLine: false }, configurable: true });

const { SpendDeskApplicationEngine } = await import('../src/html-runtime/application-engine');
const { calculateSummary } = await import('../src/lib/calculations');

const engine = new SpendDeskApplicationEngine('foundation');
await engine.workspace.initialize('alpha@example.test', 'alpha-id');

let notifications = 0;
const unsubscribe = engine.store.subscribe(() => { notifications += 1; });
const cashIn = engine.transactions.create({ date: '2026-11-30', time: '09:00', type: 'cash_added', category: 'Cash Added', amount: 1000, paymentMethod: 'Cash', notes: 'Synthetic income' });
const spend = engine.transactions.create({ date: '2026-11-30', time: '10:00', type: 'cash_expense', category: 'Food', amount: 250, paymentMethod: 'Cash', notes: 'Synthetic food' });
assert.equal(calculateSummary(engine.store.getState().workspace!.transactions, engine.store.getState().workspace!.transactions).currentCashBalance, 750);
assert.equal(engine.transactions.list({ type: 'all', startDate: '', endDate: '', category: 'Food', paymentMethod: 'All', searchQuery: '' }).length, 1);
engine.transactions.deleteMany([spend.id, spend.id]);
assert.equal(engine.store.getState().workspace!.transactions.some((tx) => tx.id === spend.id), false);
assert.equal(engine.store.getState().sync.pendingTransactionWrites >= 2, true);

const lend = engine.lending.create({ personName: 'Synthetic contact', thingsOrReason: 'Split bill', amount: 300, type: 'lent', status: 'pending', date: '2026-11-30' });
const settled = engine.lending.toggleSettlement(lend.id, new Date('2026-11-30T12:00:00'));
assert.equal(settled.status, 'settled');
assert.equal(engine.store.getState().workspace!.transactions.some((tx) => tx.id === settled.settlementTxId), true);
const reopened = engine.lending.toggleSettlement(lend.id, new Date('2026-11-30T12:01:00'));
assert.equal(reopened.status, 'pending');
assert.equal(engine.store.getState().workspace!.transactions.some((tx) => tx.id === settled.settlementTxId), false);

const partialLend = engine.lending.create({ personName: 'Partial contact', thingsOrReason: 'Split repayment', amount: 500, type: 'borrowed', status: 'pending', date: '2026-11-30' });
const firstPart = engine.lending.settle(partialLend.id, 200, new Date('2026-11-30T12:02:00'));
assert.equal(firstPart.status, 'pending');
assert.equal(firstPart.settledAmount, 200);
assert.equal(engine.lending.outstanding('borrowed'), 300);
assert.equal(firstPart.settlementTxIds?.length, 1);
assert.throws(() => engine.lending.settle(partialLend.id, 301, new Date('2026-11-30T12:03:00')));
const fullyParted = engine.lending.settle(partialLend.id, 300, new Date('2026-11-30T12:04:00'));
assert.equal(fullyParted.status, 'settled');
assert.equal(fullyParted.settlementTxIds?.length, 2);
const reopenedPartial = engine.lending.toggleSettlement(partialLend.id, new Date('2026-11-30T12:05:00'));
assert.equal(reopenedPartial.status, 'pending');
assert.equal(reopenedPartial.settledAmount, 0);
assert.equal(engine.store.getState().workspace!.transactions.some((tx) => fullyParted.settlementTxIds?.includes(tx.id)), false);

engine.settings.setCurrency('LKR');
engine.settings.updateAlertPhone('+94110000000');
assert.equal(engine.store.getState().settings.currency, 'LKR');
assert.equal(engine.store.getState().settings.alertPhone, '+94110000000');

const beforeRemote = engine.store.getState().workspace!;
assert.equal(engine.workspace.applyCloudWorkspace({
  version: 1, updatedAt: Date.now(), owner: 'other@example.test', transactions: [], lendItems: [], categories: [],
  budgetConfig: beforeRemote.budget, alertPhone: '', telegramAlertConfig: { enabled: false, chatId: '' }, activeSheet: null,
  profile: beforeRemote.profile, currency: 'Rs', dailyRefresh: true,
}), false, 'foreign cloud updates must be rejected before local writes');
assert.equal(engine.store.getState().workspace!.transactions.length > 0, true);

await engine.workspace.initialize('beta@example.test', 'beta-id');
assert.equal(engine.store.getState().workspace!.transactions.length, 0, 'account scopes must not leak records');
assert.equal(engine.store.getState().identity.storageScope, 'beta@example.test');
assert.equal(notifications > 0, true);
unsubscribe();
await engine.dispose();

// Keep the unused variable semantically meaningful: the created row proves
// stable IDs are available before a later bulk-delete operation.
assert.ok(cashIn.id.startsWith('tx-'));
console.log('Core application engine checks passed.');
