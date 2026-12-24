import type { Transaction } from './finance.ts';
import { hasSalaryMetadata, salaryLedger } from './salaryLedger.ts';
export interface RunningBalanceItem {
  balance: number;       // Running cash balance (minimum 0)
  /**
   * This row's CONTRIBUTION to the outstanding out-of-wallet amount:
   *   +excess  - a cash expense that spent beyond the wallet
   *   -paid    - a Cash In whose note says "Out of Wallet" (it pays the
   *              shortfall down, clamped so the total can never go below 0)
   *   0        - nothing
   * The badge is the SUM of these across history, so a repayment genuinely
   * subtracts: spend 4,000 on a 3,000 wallet (+1,000), then Cash In 500
   * marked "Out of Wallet" (-500) => the app shows Rs 500 outstanding.
   */
  outOfWallet: number;
}

/** Does this Cash In say it is paying down the out-of-wallet shortfall? */
export const isOutOfWalletRepayment = (tx?: Transaction | null): boolean => {
  if (!tx || tx.type !== 'cash_added') return false;
  if (isCarryForwardTransaction(tx)) return false;
  return /out\s+of\s*wallet/i.test(tx.notes || '');
};

/**
 * Sorts transactions chronologically (earliest to latest)
 */
export const sortTransactionsChronological = (transactions: Transaction[]): Transaction[] => {
  return [...transactions].sort((a, b) => {
    const dateA = a.date || '';
    const dateB = b.date || '';
    if (dateA !== dateB) return dateA.localeCompare(dateB);
    const timeA = a.time || '00:00';
    const timeB = b.time || '00:00';
    if (timeA !== timeB) return timeA.localeCompare(timeB);
    return (a.createdAt || 0) - (b.createdAt || 0);
  });
};

/**
 * Calculates chronological running cash balance and out-of-wallet excess.
 * Cash balance never drops below 0 (reflecting a real-world physical wallet).
 * Any expense exceeding available cash is recorded in Out of Wallet.
 * Fresh Cash In (Income) directly increments wallet cash balance without eating past out-of-wallet expenses.
 */
export const calculateRunningBalances = (
  transactions: Transaction[]
): Map<string, RunningBalanceItem> => {
  if (hasSalaryMetadata(transactions)) return salaryLedger(transactions).running;
  const sorted = sortTransactionsChronological(transactions);
  const result = new Map<string, RunningBalanceItem>();

  let runningCash = 0;
  // Outstanding shortfall carried across the walk, so a Cash In marked
  // "Out of Wallet" can pay it down (and never below zero).
  let oowDebt = 0;
  const isCashPayment = (method?: string) => !method || method.toLowerCase() === 'cash';

  // CARRY-FORWARD ROWS ARE AN OPENING BALANCE, NOT NEW MONEY.
  //
  // Each date that starts with a carried row is seeded ONCE, before its first
  // row, with the largest amount carried into it. When the earlier days are
  // still in the ledger the walk already holds exactly that figure, so the
  // seed is a no-op and nothing is counted twice. When the ledger holds ONLY
  // the carried row (a fresh device, a restored sheet, a pruned history) the
  // day still opens with yesterday's close instead of Rs 0 - which is what
  // made a Rs 870 wallet book a Rs 1,000 shortfall on a Rs 1,000 spend.
  //
  // Seeding at the first row of the date (rather than when the carry row
  // happens to sort) keeps the opening ahead of every expense that day, and
  // seeding only once stops a later row from restoring money already spent.
  const carriedOpening = new Map<string, number>();
  for (const tx of sorted) {
    if (!tx || !isCarryForwardTransaction(tx)) continue;
    const date = tx.date || '';
    const amt = Math.abs(tx.amount || 0);
    const known = carriedOpening.get(date);
    if (known === undefined || known < amt) carriedOpening.set(date, amt);
  }
  const seededDates = new Set<string>();

  for (const tx of sorted) {
    if (!tx || !tx.id) continue;
    const txDate = tx.date || '';
    if (!seededDates.has(txDate)) {
      seededDates.add(txDate);
      const opening = carriedOpening.get(txDate);
      if (opening !== undefined && runningCash < opening) runningCash = opening;
    }
    // The carry row writes no money of its own - its amount was applied as the
    // opening above - so it only records where the walk stands that day.
    if (isCarryForwardTransaction(tx)) {
      result.set(tx.id, { balance: runningCash, outOfWallet: 0 });
      continue;
    }
    const amt = Math.abs(tx.amount || 0);

    if (tx.type === 'cash_added') {
      runningCash += amt;
      if (isOutOfWalletRepayment(tx)) {
        const paid = Math.min(amt, oowDebt);
        oowDebt -= paid;
        result.set(tx.id, {
          balance: runningCash,
          outOfWallet: -paid,
        });
      } else {
        result.set(tx.id, {
          balance: runningCash,
          outOfWallet: 0,
        });
      }
    } else if (tx.type === 'cash_expense' && isCashPayment(tx.paymentMethod)) {
      if (runningCash >= amt) {
        runningCash -= amt;
        result.set(tx.id, {
          balance: runningCash,
          outOfWallet: 0,
        });
      } else {
        const excessSpent = amt - runningCash;
        runningCash = 0; // Balance never goes below 0!
        oowDebt += excessSpent;
        result.set(tx.id, {
          balance: 0,
          outOfWallet: excessSpent,
        });
      }
    } else {
      // Card / Bank Transfer expense: does not deduct from physical cash drawer
      result.set(tx.id, {
        balance: runningCash,
        outOfWallet: 0,
      });
    }
  }

  return result;
};

/**
 * Is this row the auto-generated opening balance rather than real new money?
 *
 * Recognised from the flag written at save time, or - for a row that came back
 * from a Google Sheet with the flag stripped - from its fixed note text.
 */
const CARRY_NOTE_PATTERN = /yesterday balance continued/i;
export const isCarryForwardTransaction = (tx?: Transaction | null): boolean => {
  if (!tx || tx.type !== 'cash_added') return false;
  if (tx.isCarryForward) return true;
  return CARRY_NOTE_PATTERN.test(tx.notes || '');
};

