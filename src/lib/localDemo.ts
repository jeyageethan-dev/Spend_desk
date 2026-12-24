import { BudgetConfig, LendItem, Transaction } from '../types/finance';
import { saveStoredBudgetConfig, saveStoredCategoryDefs, saveStoredLendItems, saveStoredProfile, saveStoredTransactions } from './storage';

export const LOCAL_DEMO_EMAIL = 'demo@spenddesk.local';

/** Dev-server only: query-param opt-in prevents accidental demo access. */
export const isLocalDemoAvailable = (): boolean =>
  import.meta.env.DEV && typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('demo') === '1';

export const seedLocalDemoWorkspace = (): string => {
  if (!import.meta.env.DEV) throw new Error('Local demo is unavailable in production builds.');
  const today = new Date().toISOString().slice(0, 10);
  const day = (offset: number) => { const d = new Date(); d.setDate(d.getDate() - offset); return d.toISOString().slice(0, 10); };
  const transactions: Transaction[] = [
    { id: 'demo-income', date: day(3), time: '09:00', type: 'cash_added', category: 'Income / Top-up', amount: 85000, paymentMethod: 'Bank Transfer', notes: 'Synthetic salary deposit', createdAt: 1 },
    { id: 'demo-food', date: today, time: '12:30', type: 'cash_expense', category: 'Food', amount: 1450, paymentMethod: 'Cash', notes: 'Lunch', createdAt: 4 },
    { id: 'demo-transport', date: day(1), time: '08:10', type: 'card_expense', category: 'Transport', amount: 780, paymentMethod: 'Card', notes: 'Train', createdAt: 3 },
    { id: 'demo-bills', date: day(2), time: '18:20', type: 'card_expense', category: 'Bills', amount: 4200, paymentMethod: 'Card', notes: 'Internet', createdAt: 2 },
  ];
  const lends: LendItem[] = [{ id: 'demo-lend', personName: 'Alex', thingsOrReason: 'Dinner split', amount: 2400, type: 'lent', status: 'pending', date: day(2), dueDate: today, createdAt: 5 }];
  const budget: BudgetConfig = { monthlyBudget: 120000, lowCashThreshold: 5000, dailySpendLimit: 6000, notifyOnLimit: true };
  saveStoredTransactions(transactions, LOCAL_DEMO_EMAIL);
  saveStoredLendItems(lends, LOCAL_DEMO_EMAIL);
  saveStoredBudgetConfig(budget, LOCAL_DEMO_EMAIL);
  saveStoredProfile({ name: 'Local Demo', email: LOCAL_DEMO_EMAIL }, LOCAL_DEMO_EMAIL);
  saveStoredCategoryDefs([{ id: 'food', name: 'Food', iconName: 'Utensils', color: '#087a58' }, { id: 'transport', name: 'Transport', iconName: 'Car', color: '#2b6f9f' }, { id: 'bills', name: 'Bills', iconName: 'Zap', color: '#bd3c3c' }, { id: 'income', name: 'Income / Top-up', iconName: 'Wallet', color: '#087a58' }], LOCAL_DEMO_EMAIL);
  return LOCAL_DEMO_EMAIL;
};
