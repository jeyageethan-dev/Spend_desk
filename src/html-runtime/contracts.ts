import type {
  BudgetConfig,
  FilterState,
  GoogleSheetMeta,
  LendItem,
  Transaction,
} from '../types/finance';
import type { AuthStatus } from '../lib/supabase';
import type { CategoryDef, UserProfile } from '../lib/storage';

/** Routes reserved for the HTML-first MPA. Screen migrations add a document only
 * after its approved reference and adapter are both available. */
export const HTML_RUNTIME_ROUTES = [
  'foundation',
  'dashboard',
  'records',
  'analytics',
  'lending',
  'settings',
  'integrations',
  'authentication',
] as const;

export type HtmlRuntimeRoute = (typeof HTML_RUNTIME_ROUTES)[number];
export type RuntimePhase = 'idle' | 'initializing' | 'ready' | 'recovering' | 'error';
export type SyncPhase = 'idle' | 'queued' | 'syncing' | 'offline' | 'error';

export interface RuntimeIdentity {
  authStatus: AuthStatus | null;
  userId: string | null;
  email: string | null;
  storageScope: string;
}

export interface RuntimeWorkspace {
  transactions: Transaction[];
  lendItems: LendItem[];
  categories: CategoryDef[];
  budget: BudgetConfig;
  activeSheet: GoogleSheetMeta | null;
  profile: UserProfile;
}

export interface RuntimeSettings {
  currency: string;
  appearance: 'light' | 'dark' | 'system';
  dailyRefresh: boolean;
  alertPhone: string;
  transactionFilter: FilterState;
}

export interface RuntimeIntegrationStatus {
  googleSheets: 'unknown' | 'disconnected' | 'connected' | 'error';
  googleDrive: 'unknown' | 'disconnected' | 'connected' | 'error';
  telegram: 'unknown' | 'disconnected' | 'connected' | 'error';
}

export interface RuntimeSyncState {
  phase: SyncPhase;
  pendingTransactionWrites: number;
  pendingLendWrites: number;
  settingsDirty: boolean;
  subscriptionOwner: string | null;
  lastError: string | null;
}

export interface RuntimeRecoveryState {
  offline: boolean;
  restoring: boolean;
  lastRecoveryMessage: string | null;
}

/** The only state shape adapters may read/write. Domain mutations continue to
 * flow through existing service modules; presentation documents do not call
 * Supabase, Google, or storage APIs directly. */
export interface HtmlRuntimeState {
  schemaVersion: 1;
  route: HtmlRuntimeRoute;
  phase: RuntimePhase;
  identity: RuntimeIdentity;
  workspace: RuntimeWorkspace | null;
  settings: RuntimeSettings;
  sync: RuntimeSyncState;
  integrations: RuntimeIntegrationStatus;
  recovery: RuntimeRecoveryState;
  error: string | null;
}

export const createInitialHtmlRuntimeState = (route: HtmlRuntimeRoute): HtmlRuntimeState => ({
  schemaVersion: 1,
  route,
  phase: 'idle',
  identity: { authStatus: null, userId: null, email: null, storageScope: 'guest' },
  workspace: null,
  settings: {
    currency: 'Rs',
    appearance: 'system',
    dailyRefresh: true,
    alertPhone: '',
    transactionFilter: { type: 'all', startDate: '', endDate: '', category: 'All', paymentMethod: 'All', searchQuery: '' },
  },
  sync: {
    phase: 'idle',
    pendingTransactionWrites: 0,
    pendingLendWrites: 0,
    settingsDirty: false,
    subscriptionOwner: null,
    lastError: null,
  },
  integrations: { googleSheets: 'unknown', googleDrive: 'unknown', telegram: 'unknown' },
  recovery: { offline: false, restoring: false, lastRecoveryMessage: null },
  error: null,
});

export const isHtmlRuntimeRoute = (value: string | null | undefined): value is HtmlRuntimeRoute =>
  Boolean(value && (HTML_RUNTIME_ROUTES as readonly string[]).includes(value));
