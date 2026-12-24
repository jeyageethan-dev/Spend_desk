import { applyThemePreference, readThemePreference, resolveTheme } from '../design-system/theme';
import type { Transaction, TransactionType } from '../types/finance';
import { SpendDeskApplicationEngine } from './application-engine';

type DashboardRecord = [label: string, payment: 'Cash' | 'Card', signedAmount: number, date: string, icon: string, engineId?: string, time?: string];

interface DashboardBridge {
  root: HTMLElement;
  getRecords(): DashboardRecord[];
  replaceRecords(records: DashboardRecord[]): void;
  getBudget(): number;
  setBudget(amount: number): void;
  getFilters(): { payment: 'All' | 'Cash' | 'Card'; kind: 'All' | 'Income' | 'Expense'; range: [string, string] | null };
  setFilters(next: Partial<{ payment: 'All' | 'Cash' | 'Card'; kind: 'All' | 'Income' | 'Expense'; range: [string, string] | null }>): void;
  setRuntimeMeta(meta: { today: string; monthLabel: string; daysLeft: string }): void;
  setDevice(device: 'mobile' | 'tablet' | 'desktop'): void;
  openDialog(dialog: 'Cash In' | 'Expense' | 'Monthly budget'): void;
  closeDialog(): void;
  enhanceRecords?(): void;
}

declare global {
  interface Window { __spendDeskDashboardV5?: DashboardBridge; }
}

const categoryFor = (label: string): string => ({
  Groceries: 'Food',
  'Mobile bill': 'Bills',
  Transport: 'Transport',
  'Online shopping': 'Shopping',
  'Cash received': 'Cash Added',
}[label] || label || 'Other');

const iconFor = (category: string, type: TransactionType): string => {
  if (type === 'cash_added') return 'In';
  if (/bill|mobile|utilit/i.test(category)) return 'Phone';
  if (/transport|travel|taxi|fuel/i.test(category)) return 'Car';
  if (/shop/i.test(category)) return 'Bag';
  return 'Out';
};

const asTransaction = (record: DashboardRecord, index: number): Omit<Transaction, 'id' | 'createdAt'> => {
  const income = record[2] > 0;
  const paymentMethod = record[1] === 'Card' ? 'Card' : 'Cash';
  const type: TransactionType = income ? 'cash_added' : paymentMethod === 'Card' ? 'card_expense' : 'cash_expense';
  return {
    date: record[3],
    time: '10:42',
    type,
    category: categoryFor(record[0]),
    amount: Math.abs(record[2]),
    paymentMethod,
    notes: record[0] || `Dashboard record ${index + 1}`,
  };
};

const asDashboardRecord = (transaction: Transaction): DashboardRecord => {
  const income = transaction.type === 'cash_added';
  const label = transaction.notes.trim() || transaction.category;
  return [
    label,
    transaction.paymentMethod === 'Card' ? 'Card' : 'Cash',
    income ? transaction.amount : -transaction.amount,
    transaction.date,
    iconFor(transaction.category, transaction.type),
    transaction.id,
    transaction.time,
  ];
};

const localDate = (date = new Date()) => {
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 10);
};

const dashboardPeriod = (date = new Date()) => {
  const monthLabel = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric' }).format(date);
  const daysLeft = Math.max(0, new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate() - date.getDate());
  return { today: localDate(date), monthLabel, daysLeft: `${daysLeft} day${daysLeft === 1 ? '' : 's'} left` };
};

const detailedDate = (date: string) => new Intl.DateTimeFormat('en-GB', {
  weekday: 'long', day: 'numeric', month: 'short', year: 'numeric',
}).format(new Date(`${date}T12:00:00`));

const detailedTime = (time?: string) => {
  if (!time) return '—';
  const [hours = '0', minutes = '0'] = time.split(':');
  return new Intl.DateTimeFormat('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true })
    .format(new Date(2000, 0, 1, Number(hours), Number(minutes)));
};

const showError = (root: HTMLElement, message: string) => {
  const error = root.querySelector<HTMLElement>('#sd5error');
  if (error) error.textContent = message;
};

const selectedCategory = (root: HTMLElement) =>
  root.querySelector<HTMLElement>('.c1x-cat.selected')?.textContent?.trim() || 'Other';

const dialogName = (root: HTMLElement) =>
  root.querySelector<HTMLElement>('.c1x-sheet .c1x-seg .selected')?.textContent?.trim() as 'Cash In' | 'Expense' | undefined;

const focusableSelector = 'button:not([disabled]),input:not([disabled]),select:not([disabled]),[tabindex]:not([tabindex="-1"])';

const installDashboardAdapter = async () => {
  const bridge = window.__spendDeskDashboardV5;
  if (!bridge) throw new Error('Approved Dashboard bridge did not initialize.');

  const engine = new SpendDeskApplicationEngine('dashboard');
  await engine.initialize();

  const comparisonMode = new URLSearchParams(window.location.search).has('preview');
  const style = document.createElement('style');
  style.dataset.dashboardRuntime = 'live-viewport';
  style.textContent = `
    body[data-dashboard-live="true"]{padding:0}
    body[data-dashboard-live="true"] #sd5>.controls,
    body[data-dashboard-live="true"] #sd5>p{display:none}
    body[data-dashboard-live="true"] #sd5 .app{height:100dvh;border:0;border-radius:0}
    #sd5 .sd5-filter-chips{display:flex;gap:6px;flex-wrap:wrap;margin:7px 0 10px}
    #sd5 .sd5-filter-chip{display:inline-flex;align-items:center;gap:5px;min-height:28px;border:0;border-radius:7px;background:var(--soft);color:var(--accent);padding:5px 8px;font-size:11px;font-weight:600;transition:background .16s ease,transform .16s ease}
    #sd5 .sd5-filter-chip:active{transform:scale(.98)}
    #sd5 .sd5-filter-chip span{font-size:15px;line-height:10px;font-weight:400}
    #sd5 .sd5-pay-seg{display:flex;gap:3px;width:138px;padding:3px;border-radius:8px;background:var(--bg)}
    #sd5 .sd5-pay-seg button{flex:1;min-height:34px;border:1px solid transparent;border-radius:6px;background:transparent;color:var(--muted);font-size:12px;transition:background .14s ease,color .14s ease,transform .14s ease}
    #sd5 .sd5-pay-seg button.selected{background:var(--panel);border-color:var(--line);color:var(--ink);font-weight:600}
    #sd5 .sd5-pay-seg button:active{transform:scale(.98)}
    #sd5 .c1x-type-icon{display:inline-flex;margin-right:5px;vertical-align:-2px}.c1x-type-icon svg{width:15px;height:15px}
    #sd5 .c1x-type-icon.in{color:var(--accent)}#sd5 .c1x-type-icon.out{color:#c34b4b}
    #sd5 .sd5-receipt{display:flex;align-items:center;gap:10px;border:1px dashed var(--line);border-radius:8px;padding:9px 10px;color:var(--muted);font-size:12px;cursor:pointer;transition:border-color .16s ease,background .16s ease}
    #sd5 .sd5-receipt:hover{border-color:var(--accent);background:var(--soft)}#sd5 .sd5-receipt img{width:42px;height:42px;object-fit:cover;border-radius:6px;border:1px solid var(--line)}
    #sd5 .sd5-receipt-state{font-size:11px;color:var(--accent);margin:7px 0 0}#sd5 .sd5-remove-receipt{margin-top:5px;color:#c34b4b!important}
    #sd5 .sd5-runtime-error{position:absolute;inset:0;z-index:120;display:grid;place-items:center;padding:20px;background:#08120e66}.sd5-runtime-error-card{max-width:340px;padding:22px;border-radius:14px;background:var(--panel);color:var(--ink);box-shadow:0 14px 38px #0003;text-align:center}
    @media(prefers-reduced-motion:reduce){#sd5 .sd5-filter-chip,#sd5 .sd5-pay-seg button,#sd5 .sd5-receipt{transition:none!important}}
  `;
  document.head.append(style);
  const liveDevice = (): 'mobile' | 'tablet' | 'desktop' =>
    window.innerWidth <= 620 ? 'mobile' : window.innerWidth < 900 ? 'tablet' : 'desktop';
  const applyViewportMode = () => {
    if (comparisonMode) return;
    document.body.dataset.dashboardLive = 'true';
    bridge.setDevice(liveDevice());
    window.setTimeout(() => bridge.enhanceRecords?.(), 0);
  };

  // The source document supplies its own approved deterministic fixture.  It
  // is imported only into an empty isolated local workspace, then every later
  // render derives from the shared engine and scoped storage.
  if (!engine.store.getState().workspace?.transactions.length) {
    [...bridge.getRecords()].reverse().forEach((record, index) => engine.transactions.create(asTransaction(record, index)));
  }

  if (!comparisonMode) bridge.setRuntimeMeta(dashboardPeriod());

  const syncFromEngine = () => {
    const state = engine.store.getState();
    const workspace = state.workspace;
    if (!workspace) return;
    bridge.replaceRecords(workspace.transactions.map(asDashboardRecord));
    const budget = workspace.budget.monthlyBudget;
    // Preview mode must retain the approved deterministic reference budget;
    // the live runtime instead shows the source's genuine unset-budget state.
    bridge.setBudget(Number.isFinite(budget) && budget > 0 ? budget : comparisonMode ? bridge.getBudget() : 0);
    // The approved source owns the Records sheet and M15-selection behavior.
    // Its runtime hook simply re-applies that original source function after
    // the adapter asks the source renderer to replace its DOM.
    window.setTimeout(() => bridge.enhanceRecords?.(), 0);
  };
  syncFromEngine();
  applyViewportMode();
  let resizeTimer: number | undefined;
  window.addEventListener('resize', () => {
    if (comparisonMode) return;
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(applyViewportMode, 100);
  });

  let lastDialogTrigger: HTMLElement | null = null;
  let activeDialog: HTMLElement | null = null;
  let receiptDataUrl = '';
  let receiptFilename = '';
  const arrowIcon = (kind: 'in' | 'out') => `<span class="c1x-type-icon ${kind}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${kind === 'in' ? 'M18 5 6 17m0-9v9h9' : 'M6 18 18 6m-9 0h9v9'}"/></svg></span>`;
  const renderReceipt = (host: HTMLElement) => {
    host.innerHTML = `<label class="sd5-receipt" for="sd5receipt">${receiptDataUrl ? `<img src="${receiptDataUrl}" alt="Receipt thumbnail">` : arrowIcon('in')}<span>${receiptFilename || 'Attach receipt / bill photo'}</span><input id="sd5receipt" type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden></label>${receiptDataUrl ? '<div class="sd5-receipt-state">Attachment ready to save</div><button type="button" class="edit sd5-remove-receipt" data-sd5-remove-receipt>Remove receipt</button>' : ''}`;
  };
  const enhanceForm = () => {
    const form = bridge.root.querySelector<HTMLElement>('.c1x-sheet');
    if (!form || form.dataset.sd5C42 === 'true') return;
    form.dataset.sd5C42 = 'true';
    form.querySelectorAll<HTMLButtonElement>('.c1x-seg button').forEach((button) => {
      const cash = button.dataset.dialog === 'Cash In';
      if (!button.querySelector('.c1x-type-icon')) button.insertAdjacentHTML('afterbegin', arrowIcon(cash ? 'in' : 'out'));
    });
    const select = form.querySelector<HTMLSelectElement>('#sd5payment');
    if (select) {
      const control = document.createElement('div');
      control.className = 'sd5-pay-seg';
      control.setAttribute('role', 'group');
      control.setAttribute('aria-label', 'Payment mode');
      control.innerHTML = ['Cash', 'Card'].map((value) => `<button type="button" data-sd5-payment="${value}" class="${select.value === value ? 'selected' : ''}" aria-pressed="${select.value === value}">${value}</button>`).join('');
      select.hidden = true;
      select.after(control);
    }
    const attachment = form.querySelector<HTMLElement>('.c1x-receipt');
    if (attachment) renderReceipt(attachment);
  };
  const enhanceFilterChips = () => {
    const panel = bridge.root.querySelector<HTMLElement>('.records-enhanced');
    if (!panel) return;
    const filters = bridge.getFilters();
    const chips: Array<[string, 'payment' | 'kind' | 'range']> = [];
    if (filters.payment !== 'All') chips.push([filters.payment, 'payment']);
    if (filters.kind !== 'All') chips.push([filters.kind, 'kind']);
    if (filters.range) chips.push([`${filters.range[0]} – ${filters.range[1]}`, 'range']);
    const signature = JSON.stringify(chips);
    const existing = panel.querySelector<HTMLElement>('.sd5-filter-chips');
    if (!chips.length) {
      existing?.remove();
      return;
    }
    if (existing?.dataset.filterSignature === signature) return;
    existing?.remove();
    const host = document.createElement('div');
    host.className = 'sd5-filter-chips';
    host.dataset.filterSignature = signature;
    host.setAttribute('aria-label', 'Active filters');
    host.innerHTML = chips.map(([label, key]) => `<button type="button" class="sd5-filter-chip" data-sd5-filter-chip="${key}">${label}<span aria-hidden="true">×</span></button>`).join('');
    panel.querySelector('.filters')?.after(host);
  };
  const syncTelegramStatus = () => {
    if (comparisonMode) return;
    const local = engine.store.getState().integrations.telegram !== 'connected';
    if (!local) return;
    bridge.root.querySelectorAll<HTMLElement>('.telegram .row:last-child').forEach((status) => {
      if (status.textContent !== 'Not connected') status.textContent = 'Not connected';
      if (status.getAttribute('aria-label') !== 'Telegram not connected') status.setAttribute('aria-label', 'Telegram not connected');
    });
    bridge.root.querySelectorAll<HTMLElement>('.pop').forEach((pop) => {
      if (pop.textContent?.includes('Telegram alerts') && pop.dataset.sd5Telegram !== 'local') {
        pop.dataset.sd5Telegram = 'local';
        pop.innerHTML = '<div style="padding:8px"><b>Telegram alerts</b><p class="tiny">Not connected in this local workspace.</p></div>';
      }
    });
  };
  const enhanceRuntimeDom = () => {
    improveDialogAccessibility();
    enhanceForm();
    enhanceFilterChips();
    syncTelegramStatus();
  };
  const improveDialogAccessibility = () => {
    const dialog = bridge.root.querySelector<HTMLElement>('.c1x-sheet,.sd5-record-sheet,.sd5-delete-dialog');
    if (dialog === activeDialog) return;
    if (!dialog && activeDialog) {
      activeDialog = null;
      window.setTimeout(() => lastDialogTrigger?.focus(), 0);
      return;
    }
    if (!dialog) return;
    activeDialog = dialog;
    dialog.setAttribute('role', dialog.getAttribute('role') || 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    const title = dialog.querySelector<HTMLElement>('h2,h3,.sd5-sheet-head b');
    if (title) {
      if (!title.id) title.id = 'sd5-dialog-title';
      dialog.setAttribute('aria-labelledby', title.id);
    }
    dialog.querySelectorAll<HTMLElement>('.c1x-cat,.c1x-seg button').forEach((button) => {
      button.setAttribute('aria-pressed', String(button.classList.contains('selected')));
    });
    dialog.querySelectorAll<HTMLInputElement>('input').forEach((input) => {
      if (!input.getAttribute('aria-label')) input.setAttribute('aria-label', input.placeholder || 'Transaction field');
    });
    dialog.querySelector<HTMLElement>(focusableSelector)?.focus();
  };
  const dialogObserver = new MutationObserver(enhanceRuntimeDom);
  dialogObserver.observe(bridge.root, { childList: true, subtree: true });
  enhanceRuntimeDom();

  const preference = readThemePreference();
  const setDashboardTheme = (next: 'light' | 'dark' | 'system') => {
    const resolved = resolveTheme(next);
    applyThemePreference(next);
    engine.settings.setAppearance(next);
    const target = bridge.root.querySelector<HTMLElement>('.app');
    if (target) target.classList.toggle('dark', resolved === 'dark');
  };
  setDashboardTheme(preference);

  // Capture handlers run before the source's click handlers.  Native forms
  // and sheets therefore keep their approved DOM/CSS while mutations remain
  // owned by the Task 9C.2 transaction and settings controllers.
  document.addEventListener('click', (event) => {
    const target = event.target as Element | null;
    const trigger = target?.closest<HTMLElement>('[data-dialog],.records-enhanced .transaction,[data-sd5-bulk-delete],[data-sd5-sheet-delete]');
    if (trigger && bridge.root.contains(trigger)) {
      lastDialogTrigger = trigger;
      window.setTimeout(improveDialogAccessibility, 0);
    }
    const filterChip = target?.closest<HTMLElement>('[data-sd5-filter-chip]');
    if (filterChip && bridge.root.contains(filterChip)) {
      event.preventDefault();
      event.stopImmediatePropagation();
      const key = filterChip.dataset.sd5FilterChip;
      bridge.setFilters(key === 'payment' ? { payment: 'All' } : key === 'kind' ? { kind: 'All' } : { range: null });
      window.setTimeout(enhanceRuntimeDom, 0);
      return;
    }
    const paymentButton = target?.closest<HTMLButtonElement>('[data-sd5-payment]');
    if (paymentButton && bridge.root.contains(paymentButton)) {
      event.preventDefault();
      event.stopImmediatePropagation();
      const payment = paymentButton.dataset.sd5Payment === 'Card' ? 'Card' : 'Cash';
      const select = bridge.root.querySelector<HTMLSelectElement>('#sd5payment');
      if (select) select.value = payment;
      paymentButton.parentElement?.querySelectorAll<HTMLButtonElement>('[data-sd5-payment]').forEach((button) => {
        const selected = button === paymentButton;
        button.classList.toggle('selected', selected);
        button.setAttribute('aria-pressed', String(selected));
      });
      return;
    }
    if (target?.closest('[data-sd5-remove-receipt]') && bridge.root.contains(target)) {
      event.preventDefault();
      event.stopImmediatePropagation();
      receiptDataUrl = '';
      receiptFilename = '';
      const host = bridge.root.querySelector<HTMLElement>('.c1x-receipt');
      if (host) renderReceipt(host);
      return;
    }
    const category = target?.closest<HTMLElement>('.c1x-cat');
    if (category && bridge.root.contains(category)) {
      event.preventDefault();
      event.stopImmediatePropagation();
      bridge.root.querySelectorAll<HTMLElement>('.c1x-cat').forEach((item) => {
        const selected = item === category;
        item.classList.toggle('selected', selected);
        item.setAttribute('aria-pressed', String(selected));
      });
      return;
    }
    const quickAmount = target?.closest<HTMLButtonElement>('.c1x-quick button');
    if (quickAmount && bridge.root.contains(quickAmount)) {
      event.preventDefault();
      event.stopImmediatePropagation();
      const amountInput = bridge.root.querySelector<HTMLInputElement>('#sd5amount');
      if (amountInput) amountInput.value = String((Number(amountInput.value) || 0) + Number(quickAmount.textContent?.replace(/[^0-9.]/g, '') || 0));
      return;
    }
    const action = target?.closest<HTMLElement>('[data-act="save"]');
    if (!action || !bridge.root.contains(action)) return;
    const budgetInput = bridge.root.querySelector<HTMLInputElement>('#sd5budget');
    const amountInput = bridge.root.querySelector<HTMLInputElement>('#sd5amount');
    if (!budgetInput && !amountInput) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    try {
      if (budgetInput) {
        const amount = Number(budgetInput.value);
        if (!Number.isFinite(amount) || amount < 0) throw new Error('Enter a valid amount');
        const current = engine.store.getState().workspace?.budget;
        if (!current) throw new Error('Dashboard workspace is not ready.');
        engine.settings.updateBudget({ ...current, monthlyBudget: amount });
        bridge.setBudget(amount);
        bridge.closeDialog();
        return;
      }
      const dialog = dialogName(bridge.root);
      const amount = Number(amountInput?.value || 0);
      const notes = bridge.root.querySelector<HTMLInputElement>('#sd5desc')?.value.trim() || '';
      const payment = bridge.root.querySelector<HTMLSelectElement>('#sd5payment')?.value === 'Card' ? 'Card' : 'Cash';
      const date = bridge.root.querySelector<HTMLInputElement>('input[type="date"]')?.value;
      if (!dialog || !notes || !date || !Number.isFinite(amount) || amount <= 0) throw new Error('Enter amount and description');
      engine.transactions.create({
        type: dialog === 'Cash In' ? 'cash_added' : payment === 'Card' ? 'card_expense' : 'cash_expense',
        amount,
        date,
        time: new Date().toTimeString().slice(0, 5),
        paymentMethod: dialog === 'Cash In' ? 'Cash' : payment,
        category: dialog === 'Cash In' ? 'Cash Added' : selectedCategory(bridge.root),
        notes,
        receiptImage: receiptDataUrl || undefined,
      });
      receiptDataUrl = '';
      receiptFilename = '';
      syncFromEngine();
      bridge.closeDialog();
    } catch (error) {
      showError(bridge.root, error instanceof Error ? error.message : 'Unable to save this transaction.');
    }
  }, true);

  document.addEventListener('change', (event) => {
    const input = event.target as HTMLInputElement | null;
    if (!input?.matches('#sd5receipt') || !bridge.root.contains(input)) return;
    const file = input.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/') || file.size > 3 * 1024 * 1024) {
      showError(bridge.root, 'Choose an image smaller than 3 MB.');
      input.value = '';
      return;
    }
    const reader = new FileReader();
    reader.addEventListener('load', () => {
      receiptDataUrl = typeof reader.result === 'string' ? reader.result : '';
      receiptFilename = file.name;
      const host = bridge.root.querySelector<HTMLElement>('.c1x-receipt');
      if (host) renderReceipt(host);
    }, { once: true });
    reader.readAsDataURL(file);
  });

  // The approved Records enhancement owns confirmation presentation.  The
  // adapter intercepts confirmation before its demo DOM removal and commits
  // the real deletion through the shared controller instead.
  document.addEventListener('click', (event) => {
    const target = event.target as Element | null;
    const confirm = target?.closest<HTMLElement>('[data-sd5-confirm-delete]');
    if (!confirm || !bridge.root.contains(confirm)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const modal = confirm.closest<HTMLElement>('.sd5-delete-confirm') as HTMLElement & { _rows?: HTMLElement[] } | null;
    const rows = modal?._rows || [];
    const candidates = rows.map((row) => ({
      label: row.querySelector('.grow b')?.textContent?.trim() || '',
      amount: row.querySelector(':scope > b')?.textContent?.replace(/[^0-9.]/g, '') || '',
    }));
    const transactions = engine.store.getState().workspace?.transactions || [];
    const ids = rows.flatMap((row) => row.dataset.engineId ? [row.dataset.engineId] : []).concat(candidates.flatMap((candidate) => {
      const record = transactions.find((item) => (item.notes.trim() || item.category) === candidate.label && String(item.amount) === candidate.amount);
      return record ? [record.id] : [];
    }));
    if (ids.length) engine.transactions.deleteMany(ids);
    syncFromEngine();
  }, true);

  document.addEventListener('click', (event) => {
    const target = event.target as Element | null;
    const theme = target?.closest<HTMLElement>('[data-theme]')?.dataset.theme;
    if (theme === 'light' || theme === 'dark') window.setTimeout(() => setDashboardTheme(theme), 0);
    if (target?.closest('[data-act="theme"]')) {
      window.setTimeout(() => setDashboardTheme(bridge.root.querySelector('.app.dark') ? 'dark' : 'light'), 0);
    }
  });

  document.addEventListener('click', (event) => {
    const target = event.target as Element | null;
    const row = target?.closest<HTMLElement>('.records-enhanced .transaction');
    if (!row || !bridge.root.contains(row)) return;
    window.setTimeout(() => {
      const id = row.dataset.engineId;
      const record = engine.store.getState().workspace?.transactions.find((item) => item.id === id);
      const values = bridge.root.querySelectorAll<HTMLElement>('.sd5-sheet-details b');
      if (!record || values.length < 4) return;
      values[2].textContent = detailedDate(record.date);
      values[3].textContent = detailedTime(record.time);
    }, 0);
  }, true);

  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Tab' || !activeDialog) return;
    const items = [...activeDialog.querySelectorAll<HTMLElement>(focusableSelector)]
      .filter((item) => !item.hasAttribute('disabled'));
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }, true);

  window.addEventListener('pagehide', () => {
    dialogObserver.disconnect();
    void engine.dispose();
  }, { once: true });
  if (!comparisonMode && 'serviceWorker' in navigator && window.isSecureContext) {
    void navigator.serviceWorker.register('/dashboard-sw.js').catch((error) => console.warn('Dashboard offline cache unavailable.', error));
  }
  bridge.root.dataset.runtimeReady = 'true';
  bridge.root.dataset.runtimeRenderer = 'native-html';
};

void installDashboardAdapter().catch((error) => {
  console.error('Spend Desk Dashboard adapter failed to initialize.', error);
  const root = document.getElementById('sd5');
  root?.setAttribute('data-runtime-error', 'true');
  if (root && !root.querySelector('.sd5-runtime-error')) {
    const message = document.createElement('div');
    message.className = 'sd5-runtime-error';
    message.innerHTML = '<section class="sd5-runtime-error-card" role="alert"><h2>Dashboard unavailable</h2><p class="tiny">Local data could not be prepared. No changes were made.</p><button class="primary" type="button">Retry</button></section>';
    message.querySelector('button')?.addEventListener('click', () => window.location.reload());
    root.appendChild(message);
  }
});
