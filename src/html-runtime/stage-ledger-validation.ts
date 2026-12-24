import type { LendItem, Transaction } from '../types/finance';
import { validateSalaryChange } from '../lib/salaryLedger';

type Rows = {transactions: Transaction[]; lendItems: LendItem[]};
const cents = (v: number) => Math.round(v * 100);
const money = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0 && Number.isSafeInteger(cents(v)) && Math.abs(v * 100 - cents(v)) < 0.00001;
const linked = (t: Transaction) => ['lend','borrow','receive','repay'].includes(t.salaryMovement || '');
const sources = ['General','Salary'];
const movements = ['transfer','withdraw','cardpay','lend','borrow','receive','repay','external'];
const signature = (x: unknown) => JSON.stringify(x, (_key, value) => value && typeof value === 'object' && !Array.isArray(value) ? Object.fromEntries(Object.entries(value).sort(([a],[b]) => a < b ? -1 : a > b ? 1 : 0)) : value);

/** Candidate validation, not a server authorization boundary. Existing malformed
 * legacy links may be retained unchanged, but cannot be introduced or worsened. */
function defects(rows: Rows): Map<string,string> {
  const out = new Map<string,string>();
  const tx = new Map(rows.transactions.map(t => [t.id,t]));
  const owners = new Map<string, LendItem[]>();
  const issue = (key: string, evidence: unknown) => out.set(key, signature(evidence));
  for (const t of rows.transactions) {
    if (!money(t.amount) || t.amount <= 0) issue(`amount:${t.id}`,t);
    if (t.salarySource !== undefined && !sources.includes(t.salarySource)) issue(`source:${t.id}`,t);
    if (t.salaryMovement !== undefined && !movements.includes(t.salaryMovement)) issue(`movement:${t.id}`,t);
    if (t.salaryCashAmount !== undefined && (!money(t.salaryCashAmount) || t.salaryCashAmount > t.amount || t.type !== 'cash_added' || t.salarySource !== 'Salary' || t.salaryMovement !== undefined)) issue(`split:${t.id}`,t);
    if (t.salaryMovement === 'withdraw' && (t.salarySource !== 'Salary' || t.type !== 'cash_added' || t.paymentMethod !== 'Cash')) issue(`withdraw:${t.id}`,t);
    if (t.salarySource === 'Salary' && !t.salaryMovement && t.type !== 'cash_added' && !((t.type === 'cash_expense' && t.paymentMethod === 'Cash') || (t.type === 'card_expense' && t.paymentMethod === 'Card'))) issue(`salary-payment:${t.id}`,t);
  }
  for (const l of rows.lendItems) {
    const bad = (name:string, evidence:unknown=l) => issue(`${name}:${l.id}`,evidence);
    if (!money(l.amount) || l.amount <= 0 || (l.settledAmount !== undefined && (!money(l.settledAmount) || l.settledAmount > l.amount))) bad('loan-amount');
    const ids = l.settlementTxIds ?? (l.settlementTxId ? [l.settlementTxId] : []);
    if (!Array.isArray(ids) || ids.some(id => typeof id !== 'string' || !id)) {bad('settlement-ids');continue;}
    const all = [...(l.principalTxId ? [l.principalTxId] : []),...ids];
    if (new Set(all).size !== all.length || (l.settlementTxId && !ids.includes(l.settlementTxId))) bad('duplicate-link');
    for (const id of new Set(all)) {
      owners.set(id,[...(owners.get(id)||[]),l]);
      if (!tx.has(id)) bad('missing-link:'+id,{l,id});
    }
    if (l.principalTxId) {
      const p = tx.get(l.principalTxId);
      if (p && (p.salaryMovement !== (l.type === 'lent' ? 'lend' : 'borrow') || p.type !== (l.type === 'lent' ? 'cash_expense' : 'cash_added') || p.paymentMethod !== 'Cash' || p.salarySource !== l.salarySource || (l.type === 'borrowed' && p.salarySource !== 'General') || cents(p.amount) !== cents(l.amount) || p.date !== l.date)) bad('principal',{l,p});
    }
    let sum=0;
    for (const id of ids) {
      const p = tx.get(id); if (!p) continue;
      sum += cents(p.amount);
      if (p.type !== (l.type === 'lent' ? 'cash_added' : 'cash_expense') || p.paymentMethod !== 'Cash' || p.date < l.date || (p.salaryMovement !== undefined && p.salaryMovement !== (l.type === 'lent' ? 'receive' : 'repay')) || (l.principalTxId && (p.salaryPrincipalId !== l.principalTxId || p.salaryMovement !== (l.type === 'lent' ? 'receive' : 'repay') || (l.type === 'lent' && p.salarySource !== l.salarySource))) || (!l.principalTxId && p.salaryPrincipalId !== undefined)) bad('settlement:'+id,{l,p});
    }
    // Old loans sometimes have no settlement amount or links. Do not invent them.
    if (l.principalTxId || ids.length || l.settledAmount !== undefined) {
      const paid = l.settledAmount ?? (l.status === 'settled' ? l.amount : 0);
      if ((ids.length || l.principalTxId) && sum !== cents(paid)) bad('settlement-total',{l,sum});
      if ((l.status === 'settled') !== (cents(paid) === cents(l.amount))) bad('settlement-status');
    }
  }
  for (const [id, loans] of owners) if (loans.length > 1) issue('shared-link:'+id,loans.map(l=>l.id).sort());
  for (const t of rows.transactions) if (linked(t) && !owners.has(t.id)) issue('orphan:'+t.id,t);
  return out;
}
export function validateStageLedger(before: Rows, after: Rows): void {
  for (const rows of [after.transactions,after.lendItems]) if (new Set(rows.map(r=>r.id)).size !== rows.length) throw Error('Duplicate record IDs.');
  const prior=defects(before);
  for (const [key,evidence] of defects(after)) if (prior.get(key)!==evidence) throw Error('Ledger validation failed: '+key.split(':')[0]+'. Review the linked financial records.');
  validateSalaryChange(before.transactions,after.transactions);
}
