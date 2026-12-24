export type TransactionType = 'cash_expense' | 'card_expense' | 'cash_added';

export type StandardCategory = 
  | 'Food'
  | 'Transport'
  | 'Shopping'
  | 'Bills'
  | 'Entertainment'
  | 'Education'
  | 'Other'
  | 'Income / Top-up'
  | 'Cash Added';

export type Category = StandardCategory | string;

export type PaymentMethod = 'Cash' | 'Card' | 'Bank Transfer';

export interface Transaction {
  id: string;
  date: string; // YYYY-MM-DD
  time?: string; // HH:mm
  type: TransactionType;
  category: Category;
  amount: number;
  paymentMethod: PaymentMethod;
  notes: string;
  receiptImage?: string;
  receiptMetadata?: { name: string; type: string; size: number };
  createdAt: number;
  /**
   * Opening balance carried over from the previous day (set when the user
   * accepts the daily "continue yesterday's balance" prompt, or uses the same
   * option inside Cash In). It counts towards the wallet balance exactly like
   * a cash top-up, but it is NOT new money - so the Cash In KPI, the sheet's
   * Cash In column and analytics all exclude it. Optional: records written
   * before this feature simply do not have it.
   */
  isCarryForward?: boolean;
  /** Local native-preview source allocation; absent on legacy transactions. */
  salarySource?: 'General' | 'Salary';
  /** Cash portion of a salary receipt; absent on legacy all-cash receipts. */
  salaryCashAmount?: number;
  salaryPrincipalId?: string;
  salaryMovement?: 'transfer' | 'withdraw' | 'cardpay' | 'lend' | 'borrow' | 'receive' | 'repay' | 'external';
}

export type DateFilterType = 'today' | 'yesterday' | 'week' | 'month' | 'custom' | 'all';

export interface FilterState {
  type: DateFilterType;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  category?: Category | 'All';
  paymentMethod?: PaymentMethod | 'All';
  searchQuery?: string;
  /** Which UI set the date: 'header' = header calendar pill, 'bar' = FilterBar.
   *  Keeps the two date badges from reacting to each other. */
  source?: 'header' | 'bar';
}

export interface SpendingSummary {
  currentCashBalance: number;
  cashAdded: number;
  cashSpent: number;
  cardSpend: number;
  totalSpend: number;
  outOfWallet: number;
}

export interface CategorySummary {
  category: Category;
  amount: number;
  percentage: number;
  count: number;
  color: string;
  iconName: string;
}

export interface DailyTrendItem {
  dayLabel: string; // 'Mon', 'Tue', etc.
  dateStr: string;
  cashAmount: number;
  cardAmount: number;
  totalAmount: number;
}

export interface GoogleSheetMeta {
  id: string;
  name: string;
  url: string;
  lastSyncedAt?: string;
}

export interface BudgetConfig {
  monthlyBudget: number;
  lowCashThreshold: number;
  dailySpendLimit: number;
  notifyOnLimit: boolean;
  smsAlertNumber?: string;
}

export interface SmsParsedData {
  amount: number;
  type: TransactionType;
  category: Category;
  paymentMethod: PaymentMethod;
  merchant: string;
  rawText: string;
  date?: string;
}

export type LendType = 'lent' | 'borrowed'; // 'lent' = I gave money to someone; 'borrowed' = I took money from someone
export type LendStatus = 'pending' | 'settled';

export interface LendItem {
  id: string;
  personName: string;
  thingsOrReason: string;
  amount: number;
  type: LendType;
  status: LendStatus;
  date: string;
  dueDate?: string;
  phone?: string;
  settledAt?: string;
  /** Auto-created wallet entry linked to this settle (removed if un-settled). */
  settlementTxId?: string;
  /** Amount already repaid while the record remains outstanding. */
  settledAmount?: number;
  /** Every engine transaction created for full or partial settlement. */
  settlementTxIds?: string[];
  salarySource?: 'General' | 'Salary';
  principalTxId?: string;
  createdAt: number;
}

export type AppTab = 'dashboard' | 'transactions' | 'lend' | 'analytics' | 'settings' | 'sheets';
