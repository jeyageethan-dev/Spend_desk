import { QA_EMAIL, QA_ID, QA_ORIGIN } from './shared/qaGoogleOAuth.ts';

const actions = {
  status: [],
  sheets_setup: [],
  sheets_attachment: ['attached'],
  sheets_rename: ['title'],
  sheets_auto: ['enabled'],
  sheets_sync: ['expectedHash'],
  sheets_retry: ['expectedHash'],
  after_save: ['expectedHash'],
  sheets_premium_preflight: ['expectedHash'],
  sheets_premium_install: ['expectedHash'],
  sheets_premium_refresh: ['expectedHash'],
} as const;

// Additional delivery operations require a separately enabled production gate.
const productionDeliveryActions = {
  sheets_adopt_legacy: ['expectedHash', 'confirm'],
  sheets_trash: ['expectedResource','confirm'],
  sheets_list: [],
  sheets_select: ['id','expectedResource'],
  google_account: ['revision'],
  google_disconnect: ['confirm'],
  drive_upload: ['expectedHash', 'backup', 'automatic'],
  drive_download: ['version'],
  drive_trash: ['version', 'confirm'],
  telegram_auto: ['enabled'],
  telegram_preferences: ['patch'],
  telegram_phase2_preferences: ['patch'],
  telegram_reminder_tick: [],
} as const;

export function managedSheetsOrigin(value: string | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.origin === value && !url.hostname.includes('*') ? value : null;
  } catch {
    return null;
  }
}

export function managedSheetsOwner(value: unknown): { id: string; email: string } | null {
  if (!value || typeof value !== 'object') return null;
  const user = value as Record<string, unknown>;
  const id = user.id;
  const email = typeof user.email === 'string' ? user.email.trim().toLowerCase() : '';
  if (typeof id !== 'string' || id === QA_ID ||
      !/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(id) ||
      !email || email === QA_EMAIL || typeof user.email_confirmed_at !== 'string' ||
      !user.email_confirmed_at || user.is_anonymous === true) return null;
  return { id, email };
}

export function managedSheetsAction(value: Record<string, unknown>, productionDelivery = false): boolean {
  const action = value.action;
  if (typeof action !== 'string') return false;
  if(action==='sheets_setup'&&Object.hasOwn(value,'title'))return productionDelivery&&Object.keys(value).every(key=>['action','title','replace','expectedResource'].includes(key))&&(!Object.hasOwn(value,'replace')&&!Object.hasOwn(value,'expectedResource')||value.replace===true&&Object.hasOwn(value,'expectedResource'));
  const fields: readonly string[] | undefined = Object.hasOwn(actions, action)
    ? actions[action as keyof typeof actions]
    : productionDelivery && Object.hasOwn(productionDeliveryActions, action)
      ? productionDeliveryActions[action as keyof typeof productionDeliveryActions] : undefined;
  return fields !== undefined && Object.keys(value).every(key => key === 'action' || fields.includes(key));
}

export function managedSheetsEnrollmentMatches(id: string, value: unknown): boolean {
  return Array.isArray(value) && value.length === 1 && value[0]?.user_id === id;
}

export function isManagedSheetsPilotOrigin(origin: string, enabled: boolean): boolean {
  return enabled && origin === QA_ORIGIN;
}

export function managedSheetsPilotOwner(value: unknown): { id: string; email: string } | null {
  if (!value || typeof value !== 'object') return null;
  const user = value as Record<string, unknown>;
  return user.id === QA_ID && user.is_anonymous !== true &&
    typeof user.email === 'string' && user.email.toLowerCase() === QA_EMAIL
    ? { id: QA_ID, email: QA_EMAIL }
    : null;
}
