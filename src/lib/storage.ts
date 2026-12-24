import { Transaction, GoogleSheetMeta, BudgetConfig, LendItem } from '../types/finance';

const TX_STORAGE_KEY = 'money_tracker_transactions_v2';
const DELETED_TX_IDS_KEY = 'spenddesk_deleted_tx_ids_v1';
const DELETED_LEND_IDS_KEY = 'spenddesk_deleted_lend_ids_v1';
const LAST_USER_EMAIL_KEY = 'spenddesk_last_user_email_v1';
const SHEET_META_KEY = 'money_tracker_active_sheet_v2';
const GLOBAL_LAST_ACTIVE_SHEET_KEY = 'spenddesk_last_active_sheet_v1';
const BUDGET_CONFIG_KEY = 'money_tracker_budget_config_v2';
const WEBHOOK_URL_KEY = 'money_tracker_webhook_url_v2';
const LEND_STORAGE_KEY = 'money_tracker_lend_items_v2';
const ALERT_PHONE_KEY = 'money_tracker_alert_phone_v2';
const TELEGRAM_ALERT_KEY = 'money_tracker_telegram_alert_v1';
const CUSTOM_CATEGORIES_KEY = 'money_tracker_custom_categories_v2';
const UNIFIED_CATEGORIES_KEY = 'money_tracker_unified_categories_v3';
const PROFILE_NAME_KEY = 'money_tracker_profile_name';
const CUSTOM_AVATAR_KEY = 'money_tracker_custom_avatar';
const PROFILE_EMAIL_KEY = 'money_tracker_profile_email';
const PROFILE_OWNER_KEY = 'money_tracker_profile_owner_email';

export interface UserProfile {
  name: string;
  email: string;
  avatar: string | null;
}

const getScopedKey = (baseKey: string, email?: string | null): string => {
  if (!email || !email.trim()) return `${baseKey}_guest`;
  return `${baseKey}_${email.trim().toLowerCase()}`;
};

export const loadStoredProfile = (email?: string | null): UserProfile => {
  const cleanEmail = email && email !== 'guest' ? email.trim().toLowerCase() : null;
  try {
    const nameKey = getScopedKey(PROFILE_NAME_KEY, cleanEmail);
    const avatarKey = getScopedKey(CUSTOM_AVATAR_KEY, cleanEmail);
    const emailKey = getScopedKey(PROFILE_EMAIL_KEY, cleanEmail);

    // One-time adoption of the legacy GLOBAL profile keys (written by the
    // pre-per-account versions, when every account on a device read the same
    // name/avatar/email).
    //
    // It only ever adopts them for the account the legacy profile SAYS it
    // belongs to (money_tracker_profile_email), and only into a slot that is
    // still empty. Once adopted the global keys are consumed, so no later
    // account can pick them up. An account that does not match - or a legacy
    // profile that recorded no owner at all - starts clean instead: inheriting
    // someone else's name is precisely the bug this guard exists to stop.
    if (cleanEmail) {
      const legacyName = localStorage.getItem(PROFILE_NAME_KEY);
      const legacyAvatar = localStorage.getItem(CUSTOM_AVATAR_KEY);
      const legacyEmail = (localStorage.getItem(PROFILE_EMAIL_KEY) || '').trim().toLowerCase();
      const isLegacyOwner = legacyEmail !== '' && legacyEmail === cleanEmail;
      if (isLegacyOwner) {
        if (legacyName && legacyName.trim() && !localStorage.getItem(nameKey)) {
          localStorage.setItem(nameKey, legacyName);
        }
        if (legacyAvatar && !localStorage.getItem(avatarKey)) {
          localStorage.setItem(avatarKey, legacyAvatar);
        }
        if (!localStorage.getItem(emailKey)) {
          localStorage.setItem(emailKey, legacyEmail);
        }
        // Consume them: the globals are gone for good after this.
        localStorage.removeItem(PROFILE_NAME_KEY);
        localStorage.removeItem(CUSTOM_AVATAR_KEY);
        localStorage.removeItem(PROFILE_EMAIL_KEY);
        localStorage.setItem(PROFILE_OWNER_KEY, cleanEmail);
      }
    }

    // Strictly account-scoped reads - NO fallback to the global keys, so
    // offline mode and every account only ever see their OWN profile.
    let name = localStorage.getItem(nameKey) || '';
    if (!name || !name.trim()) {
      name = cleanEmail ? cleanEmail.split('@')[0] : 'My Wallet';
    }
    const avatar = localStorage.getItem(avatarKey) || null;
    const storedEmail = localStorage.getItem(emailKey) || (cleanEmail || '');
    return { name, avatar, email: storedEmail };
  } catch {
    return { name: cleanEmail ? cleanEmail.split('@')[0] : 'My Wallet', avatar: null, email: cleanEmail || '' };
  }
};

export const saveStoredProfile = (profile: Partial<UserProfile>, email?: string | null) => {
  try {
    const rawEmail = email || profile.email || null;
    const userEmail = rawEmail && rawEmail !== 'guest' ? rawEmail.trim().toLowerCase() : null;
    const nameKey = getScopedKey(PROFILE_NAME_KEY, userEmail);
    const avatarKey = getScopedKey(CUSTOM_AVATAR_KEY, userEmail);
    const emailKey = getScopedKey(PROFILE_EMAIL_KEY, userEmail);

    // Claim the (legacy) global profile for this account if nobody owns it yet.
    if (userEmail && !localStorage.getItem(PROFILE_OWNER_KEY)) {
      localStorage.setItem(PROFILE_OWNER_KEY, userEmail);
    }

    // Scoped writes only - the global keys are never updated anymore so a
    // profile saved by one account can't leak into another account's reads.
    if (profile.name !== undefined) {
      localStorage.setItem(nameKey, profile.name);
    }
    if (profile.avatar !== undefined) {
      if (profile.avatar) {
        localStorage.setItem(avatarKey, profile.avatar);
      } else {
        localStorage.removeItem(avatarKey);
      }
    }
    if (profile.email !== undefined) {
      localStorage.setItem(emailKey, profile.email);
    }
  } catch (e) {
    console.error('Failed to save profile to storage', e);
  }
};

export const clearScopedWorkspaceData = (email?: string | null): void => {
  const cleanEmail = email && email !== 'guest' ? email.trim().toLowerCase() : null;
  const scopedBases = [
    TX_STORAGE_KEY,
    DELETED_TX_IDS_KEY,
    LEND_STORAGE_KEY,
    DELETED_LEND_IDS_KEY,
    BUDGET_CONFIG_KEY,
    CUSTOM_CATEGORIES_KEY,
    UNIFIED_CATEGORIES_KEY,
    SHEET_META_KEY,
    WEBHOOK_URL_KEY,
    ALERT_PHONE_KEY,
    TELEGRAM_ALERT_KEY,
    PROFILE_NAME_KEY,
    CUSTOM_AVATAR_KEY,
    PROFILE_EMAIL_KEY,
  ];
  try {
    scopedBases.forEach((base) => localStorage.removeItem(getScopedKey(base, cleanEmail)));
  } catch (e) {
    console.error('Failed to clear scoped workspace data', e);
  }
};

export interface CategoryDef {
  id: string;
  name: string;
  iconName: string;
  color?: string;
  type?: 'Income' | 'Expense';
}

export const DEFAULT_INITIAL_CATEGORIES: CategoryDef[] = [
  { id: 'cat-food', name: 'Food', iconName: 'Utensils', color: '#ea580c' },
  { id: 'cat-transport', name: 'Transport', iconName: 'Car', color: '#0284c7' },
  { id: 'cat-shopping', name: 'Shopping', iconName: 'ShoppingBag', color: '#6366f1' },
  { id: 'cat-bills', name: 'Bills', iconName: 'Zap', color: '#d97706' },
  { id: 'cat-entertainment', name: 'Entertainment', iconName: 'Film', color: '#7c3aed' },
  { id: 'cat-education', name: 'Education', iconName: 'GraduationCap', color: '#0d9488' },
  { id: 'cat-health', name: 'Healthcare', iconName: 'HeartPulse', color: '#0284c7' },
  { id: 'cat-groceries', name: 'Groceries', iconName: 'Apple', color: '#16a34a' },
  { id: 'cat-other', name: 'Other', iconName: 'MoreHorizontal', color: '#64748b' },
];

export const loadStoredCategoryDefs = (email?: string | null): CategoryDef[] => {
  try {
    const key = getScopedKey(UNIFIED_CATEGORIES_KEY, email);
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }

    // Migration from legacy custom categories if exists
    const legacyRaw = !email || !email.trim() ? localStorage.getItem(CUSTOM_CATEGORIES_KEY) : null;
    const legacyDefs: CategoryDef[] = [];
    if (legacyRaw) {
      const parsedLegacy = JSON.parse(legacyRaw);
      if (Array.isArray(parsedLegacy)) {
        parsedLegacy.forEach((item, idx) => {
          if (typeof item === 'string') {
            legacyDefs.push({ id: `legacy-${idx}`, name: item, iconName: 'Tag' });
          } else if (item && item.name) {
            legacyDefs.push({ id: `legacy-${idx}`, name: item.name, iconName: item.iconName || 'Tag' });
          }
        });
      }
    }

    // Merge default categories + legacy custom
    const initial = [...DEFAULT_INITIAL_CATEGORIES];
    legacyDefs.forEach((leg) => {
      if (!initial.some((c) => c.name.toLowerCase() === leg.name.toLowerCase())) {
        initial.push(leg);
      }
    });

    localStorage.setItem(key, JSON.stringify(initial));
    return initial;
  } catch (e) {
    console.error('Failed to load category definitions:', e);
    return DEFAULT_INITIAL_CATEGORIES;
  }
};

export const saveStoredCategoryDefs = (categories: CategoryDef[], email?: string | null) => {
  try {
    const key = getScopedKey(UNIFIED_CATEGORIES_KEY, email);
    localStorage.setItem(key, JSON.stringify(categories));
  } catch (e) {
    console.error('Failed to save category definitions:', e);
  }
};

export const resetToDefaultCategoryDefs = (email?: string | null): CategoryDef[] => {
  try {
    const key = getScopedKey(UNIFIED_CATEGORIES_KEY, email);
    localStorage.setItem(key, JSON.stringify(DEFAULT_INITIAL_CATEGORIES));
  } catch (e) {
    console.error('Failed to reset categories:', e);
  }
  return DEFAULT_INITIAL_CATEGORIES;
};

export const DEFAULT_BUDGET_CONFIG: BudgetConfig = {
  monthlyBudget: 0,
  lowCashThreshold: 1000,
  dailySpendLimit: 0,
  notifyOnLimit: true,
  smsAlertNumber: '',
};

export const INITIAL_SAMPLE_TRANSACTIONS: Transaction[] = [];

const SHEET_TX_STORAGE_KEY = 'spenddesk_sheet_txs_v1';
const SHEET_LEND_STORAGE_KEY = 'spenddesk_sheet_lends_v1';

export const saveSheetTransactions = (sheetId: string, transactions: Transaction[]) => {
  try {
    if (!sheetId) return;
    localStorage.setItem(`${SHEET_TX_STORAGE_KEY}_${sheetId}`, JSON.stringify(transactions));
  } catch (e) {
    console.error('Failed to save sheet transactions:', e);
  }
};

export const loadSheetTransactions = (sheetId: string): Transaction[] | null => {
  try {
    if (!sheetId) return null;
    const raw = localStorage.getItem(`${SHEET_TX_STORAGE_KEY}_${sheetId}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (e) {
    console.error('Failed to load sheet transactions:', e);
  }
  return null;
};

export const saveSheetLendItems = (sheetId: string, items: LendItem[]) => {
  try {
    if (!sheetId) return;
    localStorage.setItem(`${SHEET_LEND_STORAGE_KEY}_${sheetId}`, JSON.stringify(items));
  } catch (e) {
    console.error('Failed to save sheet lend items:', e);
  }
};

export const loadSheetLendItems = (sheetId: string): LendItem[] | null => {
  try {
    if (!sheetId) return null;
    const raw = localStorage.getItem(`${SHEET_LEND_STORAGE_KEY}_${sheetId}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (e) {
    console.error('Failed to load sheet lend items:', e);
  }
  return null;
};

export const clearSheetCache = (sheetId: string) => {
  try {
    if (!sheetId) return;
    localStorage.removeItem(`${SHEET_TX_STORAGE_KEY}_${sheetId}`);
    localStorage.removeItem(`${SHEET_LEND_STORAGE_KEY}_${sheetId}`);
  } catch (e) {}
};

export const loadStoredTransactions = (email?: string | null): Transaction[] => {
  try {
    const key = getScopedKey(TX_STORAGE_KEY, email);
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed;
      }
    }
  } catch (e) {
    console.error('Failed to parse stored transactions:', e);
  }
  return [];
};

export const saveStoredTransactions = (transactions: Transaction[], email?: string | null) => {
  try {
    const key = getScopedKey(TX_STORAGE_KEY, email);
    const serialized = JSON.stringify(transactions);
    localStorage.setItem(key, serialized);
  } catch (e) {
    console.error('Failed to store transactions:', e);
  }
};

export const saveLastUserEmail = (email?: string | null) => {
  try {
    if (email && email.trim() && email !== 'guest') {
      localStorage.setItem(LAST_USER_EMAIL_KEY, email.trim().toLowerCase());
    }
  } catch {}
};

export const loadLastUserEmail = (): string | null => {
  try {
    const email = localStorage.getItem(LAST_USER_EMAIL_KEY);
    return email && email.trim() ? email.trim().toLowerCase() : null;
  } catch {
    return null;
  }
};

export const loadDeletedTxIds = (email?: string | null): Set<string> => {
  try {
    const key = getScopedKey(DELETED_TX_IDS_KEY, email);
    const raw = localStorage.getItem(key);
    if (raw) {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) return new Set(arr);
    }
  } catch {}
  return new Set();
};

export const markTxIdDeleted = (id: string, email?: string | null) => {
  if (!id) return;
  try {
    const key = getScopedKey(DELETED_TX_IDS_KEY, email);
    const set = loadDeletedTxIds(email);
    set.add(id);
    localStorage.setItem(key, JSON.stringify(Array.from(set)));
  } catch {}
};

export const markTxIdsDeleted = (ids: string[], email?: string | null) => {
  if (!ids || ids.length === 0) return;
  try {
    const key = getScopedKey(DELETED_TX_IDS_KEY, email);
    const set = loadDeletedTxIds(email);
    ids.forEach((id) => set.add(id));
    localStorage.setItem(key, JSON.stringify(Array.from(set)));
  } catch {}
};

export const unmarkTxIdDeleted = (id: string, email?: string | null) => {
  if (!id) return;
  try {
    const key = getScopedKey(DELETED_TX_IDS_KEY, email);
    const set = loadDeletedTxIds(email);
    if (set.has(id)) {
      set.delete(id);
      localStorage.setItem(key, JSON.stringify(Array.from(set)));
    }
  } catch {}
};

export const loadLendDeletedIds = (email?: string | null): Set<string> => {
  try {
    const key = getScopedKey(DELETED_LEND_IDS_KEY, email);
    const raw = localStorage.getItem(key);
    if (raw) {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) return new Set(arr);
    }
  } catch {}
  return new Set();
};

export const markLendIdsDeleted = (ids: string[], email?: string | null) => {
  if (!ids || ids.length === 0) return;
  try {
    const key = getScopedKey(DELETED_LEND_IDS_KEY, email);
    const set = loadLendDeletedIds(email);
    ids.forEach((id) => set.add(id));
    localStorage.setItem(key, JSON.stringify(Array.from(set)));
  } catch {}
};

export const unmarkLendIdDeleted = (id: string, email?: string | null) => {
  if (!id) return;
  try {
    const key = getScopedKey(DELETED_LEND_IDS_KEY, email);
    const set = loadLendDeletedIds(email);
    if (set.has(id)) {
      set.delete(id);
      localStorage.setItem(key, JSON.stringify(Array.from(set)));
    }
  } catch {}
};

export const loadStoredLendItems = (email?: string | null): LendItem[] => {
  try {
    const key = getScopedKey(LEND_STORAGE_KEY, email);
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed;
      }
    }
  } catch (e) {
    console.error('Failed to parse lend items:', e);
  }
  return [];
};

export const saveStoredLendItems = (items: LendItem[], email?: string | null) => {
  try {
    const key = getScopedKey(LEND_STORAGE_KEY, email);
    const serialized = JSON.stringify(items);
    localStorage.setItem(key, serialized);
  } catch (e) {
    console.error('Failed to save lend items:', e);
  }
};

export const loadStoredAlertPhone = (email?: string | null): string => {
  try {
    return localStorage.getItem(getScopedKey(ALERT_PHONE_KEY, email)) || '';
  } catch (e) {
    return '';
  }
};

export const saveStoredAlertPhone = (phone: string, email?: string | null) => {
  try {
    localStorage.setItem(getScopedKey(ALERT_PHONE_KEY, email), phone);
  } catch (e) {
    console.error('Failed to save alert phone:', e);
  }
};

export interface TelegramAlertConfig {
  enabled: boolean;
  chatId: string;
}

const DEFAULT_TELEGRAM_ALERT_CONFIG: TelegramAlertConfig = {
  enabled: false,
  chatId: '',
};

export const loadStoredTelegramAlertConfig = (email?: string | null): TelegramAlertConfig => {
  try {
    const key = getScopedKey(TELEGRAM_ALERT_KEY, email);
    const raw = localStorage.getItem(key);
    if (!raw) return DEFAULT_TELEGRAM_ALERT_CONFIG;
    const parsed = JSON.parse(raw);
    return {
      enabled: Boolean(parsed?.enabled),
      chatId: typeof parsed?.chatId === 'string' ? parsed.chatId.trim() : '',
    };
  } catch {
    return DEFAULT_TELEGRAM_ALERT_CONFIG;
  }
};

export const saveStoredTelegramAlertConfig = (config: TelegramAlertConfig, email?: string | null) => {
  try {
    const key = getScopedKey(TELEGRAM_ALERT_KEY, email);
    const data = JSON.stringify({ enabled: Boolean(config.enabled), chatId: config.chatId.trim() });
    localStorage.setItem(key, data);
  } catch (e) {
    console.error('Failed to save Telegram alert settings:', e);
  }
};

/**
 * The spreadsheet link is ACCOUNT-SCOPED.
 *
 * A device can hold several Google accounts and the spreadsheet belongs to the
 * Google account that owns it - handing account A's spreadsheet to account B
 * on the same device means B silently writes into A's file. So the scope
 * decides, and nothing else does:
 *
 *   - <account email> -> ONLY that account's own key. No fallback, ever.
 *   - 'guest' / null  -> the sheet that was connected while signed out.
 *
 * The old build additionally fell back to a device-wide "last connected sheet"
 * pointer, which is exactly how one account ended up pushing into another
 * account's spreadsheet after a sign-out / sign-in cycle. That pointer is now
 * only written by the signed-out (guest) scope and is handed to the FIRST
 * account that signs in on this device - see mergeGuestDataIntoUser.
 */
export const loadStoredSheetMeta = (email?: string | null): GoogleSheetMeta | null => {
  try {
    const scope = (email || '').trim().toLowerCase();

    // 1. Account scope: strictly this account's own sheet, nothing else.
    if (scope && scope !== 'guest') {
      const raw = localStorage.getItem(getScopedKey(SHEET_META_KEY, scope));
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed?.id ? parsed as GoogleSheetMeta : null;
    }

    // 2. Guest scope: the sheet connected while signed out on this device.
    const guestRaw = localStorage.getItem(getScopedKey(SHEET_META_KEY, 'guest'));
    if (guestRaw) {
      const parsed = JSON.parse(guestRaw);
      if (parsed?.id) return parsed as GoogleSheetMeta;
      return null;
    }

    // 3. Device scope: the legacy "last connected sheet" pointer, written
    //    only by the signed-out scope. It exists so a sheet connected before
    //    the very first sign-in is not lost.
    const deviceRaw = localStorage.getItem(GLOBAL_LAST_ACTIVE_SHEET_KEY) || localStorage.getItem(SHEET_META_KEY);
    if (deviceRaw) {
      const parsed = JSON.parse(deviceRaw);
      return parsed?.id ? parsed as GoogleSheetMeta : null;
    }
  } catch (e) {
    console.error('Failed to parse sheet meta:', e);
  }
  return null;
};

export const saveStoredSheetMeta = (meta: GoogleSheetMeta | null, email?: string | null) => {
  try {
    const scope = (email || '').trim().toLowerCase();
    const isAccount = Boolean(scope) && scope !== 'guest';
    const key = getScopedKey(SHEET_META_KEY, isAccount ? scope : 'guest');
    if (meta) {
      const serialized = JSON.stringify(meta);
      localStorage.setItem(key, serialized);
      if (!isAccount) {
        // Connected while signed out: also keep the device-level pointer so
        // the sheet can be claimed by the first account that signs in here.
        localStorage.setItem(GLOBAL_LAST_ACTIVE_SHEET_KEY, serialized);
        localStorage.setItem(SHEET_META_KEY, serialized);
      }
      saveKnownSpreadsheet(meta, isAccount ? scope : 'guest');
    } else {
      localStorage.removeItem(key);
      if (!isAccount) {
        localStorage.removeItem(GLOBAL_LAST_ACTIVE_SHEET_KEY);
        localStorage.removeItem(SHEET_META_KEY);
      }
    }
  } catch (e) {
    console.error('Failed to save sheet meta:', e);
  }
};

export const mergeGuestDataIntoUser = (
  userEmail: string
): { txCount: number; lendCount: number; mergedTxs: Transaction[]; mergedLends: LendItem[] } => {
  if (!userEmail) return { txCount: 0, lendCount: 0, mergedTxs: [], mergedLends: [] };
  try {
    // 1. Claim the sheet that was connected while signed out. This is the
    //    ONE place where a sheet crosses a scope boundary, and it happens at
    //    most once per device: the guest/device scope is emptied right
    //    after, so a second Google account signing in on this device starts
    //    clean instead of inheriting the first account's spreadsheet.
    const userSheet = loadStoredSheetMeta(userEmail);
    if (!userSheet) {
      const claimable = loadStoredSheetMeta('guest') || loadStoredSheetMeta(null);
      if (claimable) {
        saveStoredSheetMeta(claimable, userEmail);
        // The claimed sheet now belongs to this account - drop it from the
        // guest/device scope so it can never leak into another account.
        saveStoredSheetMeta(null, 'guest');
      }
    }

    const guestTxs = loadStoredTransactions('guest');
    const guestLends = loadStoredLendItems('guest');
    const userTxs = loadStoredTransactions(userEmail);
    const userLends = loadStoredLendItems(userEmail);

    if (guestTxs.length === 0 && guestLends.length === 0) {
      return { txCount: userTxs.length, lendCount: userLends.length, mergedTxs: userTxs, mergedLends: userLends };
    }

    // Merge non-duplicate transactions
    const existingTxIds = new Set(userTxs.map((t) => t.id));
    const newTxs = guestTxs.filter((t) => !existingTxIds.has(t.id));
    const mergedTxs = [...userTxs, ...newTxs];

    // Merge non-duplicate lend items
    const existingLendIds = new Set(userLends.map((l) => l.id));
    const newLends = guestLends.filter((l) => !existingLendIds.has(l.id));
    const mergedLends = [...userLends, ...newLends];

    saveStoredTransactions(mergedTxs, userEmail);
    saveStoredLendItems(mergedLends, userEmail);

    // Clear guest storage after successful migration so it doesn't duplicate on future logins
    saveStoredTransactions([], 'guest');
    saveStoredLendItems([], 'guest');

    return { txCount: mergedTxs.length, lendCount: mergedLends.length, mergedTxs, mergedLends };
  } catch (e) {
    console.error('Failed to merge guest data into user:', e);
    return { txCount: 0, lendCount: 0, mergedTxs: [], mergedLends: [] };
  }
};

export const loadStoredBudgetConfig = (email?: string | null): BudgetConfig => {
  try {
    const key = getScopedKey(BUDGET_CONFIG_KEY, email);
    const raw = localStorage.getItem(key);
    if (raw) return JSON.parse(raw);
  } catch (e) {
    console.error('Failed to parse budget config:', e);
  }
  return DEFAULT_BUDGET_CONFIG;
};

export const saveStoredBudgetConfig = (config: BudgetConfig, email?: string | null) => {
  try {
    const key = getScopedKey(BUDGET_CONFIG_KEY, email);
    localStorage.setItem(key, JSON.stringify(config));
  } catch (e) {
    console.error('Failed to save budget config:', e);
  }
};

export const loadStoredWebhookUrl = (): string => {
  try {
    return localStorage.getItem(WEBHOOK_URL_KEY) || '';
  } catch (e) {
    return '';
  }
};

export const saveStoredWebhookUrl = (url: string) => {
  try {
    if (url) {
      localStorage.setItem(WEBHOOK_URL_KEY, url);
    } else {
      localStorage.removeItem(WEBHOOK_URL_KEY);
    }
  } catch (e) {
    console.error('Failed to save webhook URL:', e);
  }
};


export interface CustomCategoryDef {
  name: string;
  iconName: string;
}

export const loadStoredCustomCategoryDefs = (): CustomCategoryDef[] => {
  return loadStoredCategoryDefs().map((c) => ({
    name: c.name,
    iconName: c.iconName,
  }));
};

export const saveStoredCustomCategoryDefs = (categories: CustomCategoryDef[]) => {
  const current = loadStoredCategoryDefs();
  const currentMap = new Map(current.map(c => [c.name.toLowerCase(), c]));
  const updated: CategoryDef[] = categories.map((cat, idx) => {
    const existing = currentMap.get(cat.name.toLowerCase());
    return {
      id: existing?.id || `cat-custom-${Date.now()}-${idx}`,
      name: cat.name,
      iconName: cat.iconName || 'Tag',
      color: existing?.color || '#0ea5e9'
    };
  });
  saveStoredCategoryDefs(updated);
};

export const loadStoredCustomCategories = (): string[] => {
  return loadStoredCategoryDefs().map((c) => c.name);
};

export const saveStoredCustomCategories = (categoryNames: string[]) => {
  const current = loadStoredCategoryDefs();
  const defMap = new Map(current.map(d => [d.name.toLowerCase(), d]));
  const updated: CategoryDef[] = categoryNames.map((name, idx) => {
    const existing = defMap.get(name.toLowerCase());
    return {
      id: existing?.id || `cat-${Date.now()}-${idx}`,
      name,
      iconName: existing?.iconName || 'Tag',
      color: existing?.color || '#0ea5e9'
    };
  });
  saveStoredCategoryDefs(updated);
};

// Full Application JSON Backup & Restore Helpers
export interface FullAppDataBackup {
  version: string;
  exportedAt: string;
  transactions: Transaction[];
  lendItems: LendItem[];
  categories: CategoryDef[];
  budgetConfig: BudgetConfig;
  alertPhone: string;
}

export const exportFullBackupJson = (email?: string | null): string => {
  const data: FullAppDataBackup = {
    version: '3.0.0',
    exportedAt: new Date().toISOString(),
    transactions: loadStoredTransactions(email),
    lendItems: loadStoredLendItems(email),
    categories: loadStoredCategoryDefs(email),
    budgetConfig: loadStoredBudgetConfig(email),
    alertPhone: loadStoredAlertPhone(email),
  };
  return JSON.stringify(data, null, 2);
};

export const importFullBackupJson = (jsonString: string, email?: string | null): { success: boolean; message: string; count?: number } => {
  try {
    const data = JSON.parse(jsonString);
    if (!data || typeof data !== 'object') {
      return { success: false, message: 'Invalid JSON format.' };
    }
    if (Array.isArray(data.transactions)) {
      saveStoredTransactions(data.transactions, email);
    }
    if (Array.isArray(data.lendItems)) {
      saveStoredLendItems(data.lendItems, email);
    }
    if (Array.isArray(data.categories) && data.categories.length > 0) {
      saveStoredCategoryDefs(data.categories, email);
    }
    if (data.budgetConfig && typeof data.budgetConfig === 'object') {
      saveStoredBudgetConfig(data.budgetConfig, email);
    }
    if (typeof data.alertPhone === 'string') {
      saveStoredAlertPhone(data.alertPhone, email);
    }
    const txCount = Array.isArray(data.transactions) ? data.transactions.length : 0;
    return { success: true, message: `Successfully restored ${txCount} transactions and system settings.`, count: txCount };
  } catch (err: any) {
    return { success: false, message: err?.message || 'Failed to parse backup JSON.' };
  }
};

// Known Google Spreadsheets Registry (Strictly isolated per account)
const KNOWN_SPREADSHEETS_KEY = 'spenddesk_known_spreadsheets_v2';
try {
  localStorage.removeItem(KNOWN_SPREADSHEETS_KEY);
} catch {}

export interface KnownSpreadsheetItem {
  id: string;
  name: string;
  url?: string;
  modifiedTime?: string;
  createdAt: number;
}

export const loadKnownSpreadsheets = (email?: string | null): KnownSpreadsheetItem[] => {
  try {
    const key = getScopedKey(KNOWN_SPREADSHEETS_KEY, email);
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
};

export const saveKnownSpreadsheet = (
  sheet: { id: string; name: string; url?: string; modifiedTime?: string },
  email?: string | null
) => {
  if (!sheet?.id) return;
  try {
    const key = getScopedKey(KNOWN_SPREADSHEETS_KEY, email);
    const existing = loadKnownSpreadsheets(email);
    const updated: KnownSpreadsheetItem[] = [
      {
        id: sheet.id,
        name: sheet.name || 'SpendDesk Spreadsheet',
        url: sheet.url || `https://docs.google.com/spreadsheets/d/${sheet.id}/edit`,
        modifiedTime: sheet.modifiedTime || new Date().toISOString(),
        createdAt: Date.now(),
      },
      ...existing.filter((s) => s.id !== sheet.id),
    ];
    localStorage.setItem(key, JSON.stringify(updated));
  } catch (e) {
    console.warn('Could not save known spreadsheet:', e);
  }
};

export const removeKnownSpreadsheet = (sheetId: string, email?: string | null) => {
  if (!sheetId) return;
  try {
    const key = getScopedKey(KNOWN_SPREADSHEETS_KEY, email);
    const existing = loadKnownSpreadsheets(email);
    const updated = existing.filter((s) => s.id !== sheetId);
    localStorage.setItem(key, JSON.stringify(updated));
  } catch (e) {
    console.warn('Could not remove known spreadsheet:', e);
  }
};

