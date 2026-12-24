export function reminderWindow(now: Date, time: unknown, zone: unknown) {
  if (typeof time !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time) || typeof zone !== 'string' || zone.length > 80) return null;
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(now);
    const part = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
    return { day: [part.year, part.month, part.day].join('-'), due: part.hour + ':' + part.minute >= time };
  } catch {
    return null;
  }
}

export function dueLoanCount(loans: { status: string; dueDate?: string }[], day: string) {
  return loans.filter(loan => loan.status === 'pending' && typeof loan.dueDate === 'string'
    && /^\d{4}-\d{2}-\d{2}$/.test(loan.dueDate) && loan.dueDate <= day).length;
}

export function phase2Message(kind: 'reminder' | 'backup_success' | 'backup_failure', tamil: boolean, count = 0) {
  if (kind === 'reminder') return tamil
    ? '<b>SpendDesk | பணம் செலுத்த நினைவூட்டல்</b>\n\n'+count+' பதிவுகள் செலுத்த வேண்டிய நிலையில் உள்ளன. விவரங்களைச் செயலியில் பார்க்கவும்.'
    : '<b>SpendDesk | Payment Reminder</b>\n\n'+count+' payment'+(count===1?' is':'s are')+' due or overdue. Open SpendDesk for details.';
  if (kind === 'backup_success') return tamil
    ? '<b>SpendDesk | காப்புப்பிரதி சேமிக்கப்பட்டது</b>\n\nமறையாக்கப்பட்ட காப்புப்பிரதி Google Drive-ல் சேமிக்கப்பட்டது.'
    : '<b>SpendDesk | Backup Completed</b>\n\nEncrypted backup saved to Google Drive.';
  return tamil
    ? '<b>SpendDesk | காப்புப்பிரதி தோல்வி</b>\n\nகாப்புப்பிரதியை உறுதிசெய்ய முடியவில்லை. செயலியில் சரிபார்க்கவும்.'
    : '<b>SpendDesk | Backup Failed</b>\n\nBackup could not be confirmed. Check SpendDesk before retrying.';
}

export const validManagedTitle = (value: unknown): value is string => typeof value === 'string'
  && value.trim().length > 0 && value.trim().length <= 100 && !/[\x00-\x1f\x7f]/.test(value);

export const validBackupVersion = (value: unknown): value is string => typeof value === 'string'
  && /^(legacy|[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12})$/.test(value);
