import './shared-native-ui.css';
import { showSignatureToast } from './signature-toast';
import { finishModalExit } from './interaction-motion';
import './premium-design-system.css';
import { applyThemePreference, readThemePreference, resolveTheme } from '../design-system/theme';

type AccountAction = 'settings' | 'sheets' | 'theme' | 'signout';
type AccountHandler = (action: AccountAction) => void;

const checkIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m8.5 12.5 2.4 2.4 4.6-5.2"/></svg>';
const syncIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 7a9 9 0 0 0-15-2L2 9m0-6v6h6M4 17a9 9 0 0 0 15 2l3-4m0 6v-6h-6"/></svg>';
const menuIcons: Record<AccountAction, string> = {
  settings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"/></svg>',
  sheets: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3"/><path d="M3 9h18M9 21V9"/></svg>',
  theme: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>',
  signout: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/></svg>',
};
const navPaths: Record<string, string> = {
  home: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  dashboard: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  records: '<path d="M4 6h16M4 12h16M4 18h11"/>', transactions: '<path d="M4 6h16M4 12h16M4 18h11"/>',
  add: '<path d="M12 5v14M5 12h14"/>',
  lending: '<path d="M3 8h17l-4-4M21 16H4l4 4"/>', 'lend & borrow': '<path d="M3 8h17l-4-4M21 16H4l4 4"/>',
  analytics: '<path d="M3 3v18h18M8 16v-5M13 16V7M18 16V4"/>',
};

export function closeSharedHeaderPopovers(root: HTMLElement): void {
  // In the persistent authenticated shell, the profile popover belongs to the
  // shell (not the hidden source route) so it can remain above the sidebar.
  // Standalone/MPA pages continue to keep the menu inside their local root.
  const shell = root.closest('.ns-route')
    ? root.ownerDocument.querySelector<HTMLElement>('.native-shell-root')
    : null;
  if (shell && !root.closest('.ns-route.is-active')) return;
  (shell || root).querySelectorAll<HTMLElement>('.sd-native-header-pop').forEach(node => {
    if (node.classList.contains('is-closing')) return;
    node.classList.add('is-closing');
    const opener = (node as HTMLElement & { _sdAccountOpener?: HTMLElement })._sdAccountOpener;
    (node as HTMLElement & { _sdAccountCleanup?: () => void })._sdAccountCleanup?.();
    opener?.setAttribute('aria-expanded', 'false');
    opener?.classList.remove('is-open');
    window.setTimeout(() => node.remove(), 180);
  });
}

export function openSharedAccountMenu(root: HTMLElement, onAction: AccountHandler): void {
  const app = root.querySelector<HTMLElement>('.app'); if (!app) return;
  const shell = root.closest('.ns-route')
    ? root.ownerDocument.querySelector<HTMLElement>('.native-shell-root')
    : null;
  const popoverHost = shell || app;
  if (popoverHost.querySelector('.sd-native-header-pop:not(.is-closing)')) { closeSharedHeaderPopovers(root); return; }
  popoverHost.querySelectorAll('.sd-native-header-pop.is-closing').forEach(node => node.remove());
  const focused = root.ownerDocument.activeElement as HTMLElement | null;
  // Source handlers run in capture phase, before browsers necessarily move
  // focus to the clicked button. On desktop the sidebar account row is the
  // sole visible trigger, so use it as a reliable fallback.
  const sidebarProfile = app.querySelector<HTMLElement>('.sd-dashboard-sidebar .profile');
  const shellProfile = shell?.querySelector<HTMLElement>('.sd-dashboard-sidebar .profile');
  // The source document prevents default on its capture-phase click handler,
  // so the clicked sidebar row is not guaranteed to receive focus. Resolve
  // desktop ownership from the actual viewport instead of source preview
  // device classes, which differ between Records/Lending/Settings.
  const isDesktop = window.matchMedia('(min-width: 900px)').matches;
  // In the persistent shell, the visible desktop profile row—not the hidden
  // route source—is the actual toggle owner. This keeps a second click on the
  // same row as a reliable close action and keeps the chevron in sync.
  const shellTrigger = shell?.querySelector<HTMLElement>(isDesktop ? '.sd-dashboard-sidebar .profile' : '.sd-dashboard-header [data-pop="account"]');
  const opener = shellTrigger || (focused?.matches?.('[data-pop="account"]') ? focused
    : isDesktop && shellProfile ? shellProfile
    : isDesktop && sidebarProfile ? sidebarProfile
    : root.querySelector<HTMLElement>('[data-pop="account"]'));
  const sidebarMenu = Boolean(
    opener === shellProfile || opener?.closest('.sd-dashboard-sidebar .profile'),
  );
  const menu = document.createElement('section');
  // Header controls open down. A desktop sidebar profile opens a contextual
  // card up from the profile control itself.
  menu.className = `sd-native-header-pop${sidebarMenu ? ' sd-native-sidebar-pop' : ''}`;
  (menu as HTMLElement & { _sdAccountOpener?: HTMLElement })._sdAccountOpener = opener || undefined;
  opener?.setAttribute('aria-expanded', 'true');
  opener?.classList.add('is-open');
  menu.setAttribute('aria-label', 'Account menu');
  menu.innerHTML = `<div class="sd-native-profile"><b>My Wallet</b><span>Personal account</span></div><div class="sd-native-rule"></div><button type="button" data-sd-account="settings">${menuIcons.settings}<span>Settings</span></button><button type="button" data-sd-account="sheets">${menuIcons.sheets}<span>Google Sheets</span></button><button type="button" data-sd-account="theme">${menuIcons.theme}<span>Switch appearance</span></button><button type="button" data-sd-account="signout">${menuIcons.signout}<span>Sign out</span></button>`;
  // The source route sidebar is intentionally hidden beneath the persistent
  // shell. Appending there made the desktop account card clipped and visually
  // absent even though the trigger chevron changed state.
  popoverHost.append(menu);
  menu.tabIndex = -1;
  menu.focus({ preventScroll: true });
  const cleanup = () => {
    root.ownerDocument.removeEventListener('pointerdown', dismiss, true);
    root.ownerDocument.removeEventListener('keydown', onKey, true);
  };
  const dismiss = (event?: Event) => {
    const target = event?.target as Node | null;
    // The persistent-shell trigger is not the hidden source opener. Treat it
    // as the same control so a second click reaches the toggle handler rather
    // than being dismissed on pointerdown and reopened on click.
    if (target && (menu.contains(target) || opener?.contains(target) || shellProfile?.contains(target))) return;
    closeSharedHeaderPopovers(root);
  };
  const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') { event.preventDefault(); dismiss(); opener?.focus({ preventScroll: true }); } };
  (menu as HTMLElement & { _sdAccountCleanup?: () => void })._sdAccountCleanup = cleanup;
  root.ownerDocument.addEventListener('pointerdown', dismiss, true);
  root.ownerDocument.addEventListener('keydown', onKey, true);
  menu.addEventListener('click', event => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-sd-account]');
    if (!button) return;
    event.preventDefault(); event.stopPropagation();
    dismiss(); onAction(button.dataset.sdAccount as AccountAction);
  });
}

export function openSharedSignOutConfirmation(root: HTMLElement, onConfirm: () => void): void {
  openSharedConfirmation(root, {
    title: 'Sign out?',
    message: 'You can sign in again at any time.',
    confirmLabel: 'Sign out',
    destructive: true,
    onConfirm,
  });
}

export type SharedConfirmationOptions = {
  title: string;
  message?: string;
  identity?: string;
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: () => void;
};

/** One compact confirmation surface for destructive and accounting decisions.
 * It lives in the active route app, while the global shell backdrop keeps the
 * persistent chrome mounted behind it. */
export function openSharedConfirmation(root: HTMLElement, options: SharedConfirmationOptions): void {
  const app = root.querySelector<HTMLElement>('.app'); if (!app) return;
  if (app.querySelector('.sd-native-confirm')) return;
  const previousFocus = document.activeElement as HTMLElement | null;
  const layer = document.createElement('section'); layer.className = 'sd-native-confirm';
  layer.setAttribute('role', 'presentation');
  const titleId = `sd-confirm-${Date.now()}`;
  layer.innerHTML = `<div class="sd-native-confirm-card${options.destructive ? ' is-destructive' : ''}" role="alertdialog" aria-modal="true" aria-labelledby="${titleId}"><h3 id="${titleId}">${escapeHtml(options.title)}</h3>${options.identity ? `<div class="sd-confirm-identity">${escapeHtml(options.identity)}</div>` : ''}${options.message ? `<p>${escapeHtml(options.message)}</p>` : ''}<div class="sd-native-confirm-actions"><button type="button" data-sd-confirm="cancel">Cancel</button><button type="button" data-sd-confirm="confirm">${escapeHtml(options.confirmLabel)}</button></div></div>`;
  let finished = false;
  let disposed = false;
  const win = root.ownerDocument.defaultView!;
  const onKey = (event: KeyboardEvent) => {
    if (!layer.isConnected || !layer.getClientRects().length || (root.closest('.ns-route') && !root.closest('.ns-route.is-active'))) { if (!layer.isConnected) close(false); return; }
    if (event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); close(); }
    if (finished && (event.key==='Escape'||event.key==='Tab')) { event.preventDefault(); event.stopImmediatePropagation(); return; }
    if (event.key === 'Tab') {
      const buttons = [...layer.querySelectorAll<HTMLButtonElement>('button')];
      const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
      event.preventDefault(); event.stopImmediatePropagation();
      buttons[(index + (event.shiftKey ? -1 : 1) + buttons.length) % buttons.length]?.focus();
    }
  };
  const dispose = () => { if(disposed)return;disposed=true;finished=true;removalObserver.disconnect();win.removeEventListener('keydown',onKey,true);layer.remove(); };
  const close = (restore = true) => {
    if (finished) return; finished = true;
    const remove = () => { if(disposed)return;dispose(); if (restore && (!root.closest('.ns-route') || root.closest('.ns-route.is-active'))) requestAnimationFrame(() => { if (previousFocus?.isConnected && !previousFocus.closest('[inert]')) previousFocus.focus({ preventScroll: true }); }); };
    if (restore && root.closest('.ns-route.is-active') && !root.closest('[data-sd-route-reset]')) finishModalExit(layer, remove); else remove();
  };
  const removalObserver = new MutationObserver(() => { if (!layer.isConnected) dispose(); });
  layer.addEventListener('sd-force-dismiss',dispose,{once:true});
  win.addEventListener('keydown', onKey, true);
  app.append(layer);
  removalObserver.observe(root, { childList: true, subtree: true });
  layer.addEventListener('click', event => {
    event.stopPropagation();
    const target = event.target as HTMLElement; const action = target.closest<HTMLButtonElement>('[data-sd-confirm]')?.dataset.sdConfirm;
    if (target === layer || action === 'cancel') close();
    if (action === 'confirm' && !finished) { close(false); options.onConfirm(); }
  });
  layer.querySelector<HTMLButtonElement>('[data-sd-confirm="cancel"]')?.focus({ preventScroll: true });
}

export function showSharedToast(root: HTMLElement, message: string, positive = true, kind?: import('./signature-toast').ToastKind): void {
  showSignatureToast(root, message, positive, kind);
}

const escapeHtml = (value: string) => { const el = document.createElement('span'); el.textContent = value; return el.innerHTML; };

/** The Records M15 calendar is the one canonical calendar surface.  The
 * markup below is intentionally the source calendar's DOM (including its
 * Sunday-first grid and action row), extracted only so other native pages can
 * use the same surface without importing a second visual implementation. */
export type RecordsCalendarSelection = { start: string; end: string };
export type RecordsCalendarOptions = {
  start?: string; end?: string; onApply: (selection: RecordsCalendarSelection) => void; onClose?: () => void;
  placement?: 'center' | 'dropdown'; anchor?: HTMLElement | null;
  singleDate?: boolean;
};
const recordsCalendarIcon = (name: 'left' | 'right') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${name === 'left' ? 'm15 5-7 7 7 7' : 'm9 5 7 7-7 7'}"/></svg>`;
const calendarIso = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const defaultCalendarDate = () => calendarIso(new Date());

export function openRecordsCalendar(root: HTMLElement, options: RecordsCalendarOptions): void {
  const app = root.querySelector<HTMLElement>('.app'); if (!app) return;
  // There is exactly one calendar controller per app. A source renderer may
  // rebuild nearby header/content nodes after a date is committed; keeping a
  // single owned layer prevents a second source calendar from opening over it.
  const existing = app.querySelector<HTMLElement>('.sd-records-calendar-layer');
  if (existing) { existing.querySelector<HTMLButtonElement>('[data-sd-cal="cancel"]')?.click(); return; }
  let draftStart = options.start || '', draftEnd = options.end || '';
  let cursor = new Date(`${draftStart || defaultCalendarDate()}T12:00:00`);
  if (!Number.isFinite(cursor.getTime())) cursor = new Date();
  cursor.setDate(1);
  const inPersistentShell = Boolean(root.closest('.ns-route'));
  const placement = options.placement === 'dropdown' && options.anchor?.isConnected ? 'dropdown' : 'center';
  const layer = document.createElement('div');
  layer.className = `sd-records-calendar-layer${placement === 'dropdown' ? ' sd-records-calendar-dropdown-layer' : ''}`;
  layer.setAttribute('role', 'presentation'); app.dataset.sdCalendarOpen = 'true'; app.append(layer);
  const previousFocus = document.activeElement as HTMLElement | null;
  const win = root.ownerDocument.defaultView!;
  let closed = false;
  let disposed = false;
  const anchor = options.anchor;
  anchor?.setAttribute('aria-expanded', 'true');
  const onKey = (event: KeyboardEvent) => {
    if (!layer.isConnected || !layer.getClientRects().length || app.querySelector('.sd-native-confirm') || (inPersistentShell && !root.closest('.ns-route.is-active'))) return;
    if (event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); close(); }
    if (closed && (event.key==='Escape'||event.key==='Tab')) { event.preventDefault(); event.stopImmediatePropagation(); return; }
    if (event.key === 'Tab' && placement === 'center') {
      const buttons = [...layer.querySelectorAll<HTMLButtonElement>('button:not([disabled])')];
      const first = buttons[0], last = buttons.at(-1);
      if (first && last && (!layer.contains(document.activeElement) || (event.shiftKey && document.activeElement === first) || (!event.shiftKey && document.activeElement === last))) { event.preventDefault(); (event.shiftKey ? last : first).focus(); }
    }
  };
  const cleanup = () => {
    removalObserver.disconnect();
    win.removeEventListener('keydown', onKey, true);
    win.removeEventListener('resize', positionDropdown);
    win.removeEventListener('scroll', positionDropdown, true);
    if (app.dataset.sdCalendarOpen === 'true') delete app.dataset.sdCalendarOpen;
    anchor?.setAttribute('aria-expanded', 'false');
  };
  const close = (restore = true, apply?: RecordsCalendarSelection) => {
    if (closed) return; closed = true;
    const remove = () => {
      if(disposed)return;disposed=true;cleanup(); layer.remove(); options.onClose?.();
      if (apply && (!inPersistentShell || root.closest('.ns-route.is-active'))) options.onApply(apply);
      if (restore && (!inPersistentShell || root.closest('.ns-route.is-active'))) requestAnimationFrame(() => { if (previousFocus?.isConnected && !previousFocus.closest('[inert]')) previousFocus.focus({ preventScroll: true }); });
    };
    if (inPersistentShell && root.closest('.ns-route.is-active') && !root.closest('[data-sd-route-reset]')) finishModalExit(layer, remove); else remove();
  };
  const forceDismiss = () => { if(disposed)return;disposed=true;closed=true;cleanup();layer.remove();options.onClose?.(); };
  const removalObserver = new MutationObserver(() => { if (!layer.isConnected) forceDismiss(); });
  layer.addEventListener('sd-force-dismiss',forceDismiss,{once:true});
  removalObserver.observe(root, { childList: true, subtree: true });
  const updateSelection = () => {
    const selectedDayFill = app.classList.contains('dark') ? '#326b56' : '#356c58';
    layer.querySelectorAll<HTMLButtonElement>('[data-sd-day]').forEach(day => {
      const date = day.dataset.sdDay!;
      const edge = date === draftStart || date === draftEnd;
      const range = Boolean(draftStart && draftEnd && date > draftStart && date < draftEnd);
      day.classList.toggle('edge', edge); day.classList.toggle('range', range);
      day.setAttribute('aria-pressed', String(edge || range));
      day.style.removeProperty('background'); day.style.removeProperty('color'); day.style.removeProperty('font-weight');
      if (edge) { day.style.setProperty('background', selectedDayFill, 'important'); day.style.setProperty('color', 'var(--onaccent, #fff)', 'important'); day.style.setProperty('font-weight', '600', 'important'); }
      else if (range) { day.style.setProperty('background', 'var(--soft)', 'important'); day.style.setProperty('color', 'var(--accent)', 'important'); }
    });
  };
  layer.innerHTML = `<div class="sd-records-calendar" role="dialog" aria-label="${options.singleDate ? 'Select date' : 'Select date range'}" aria-modal="${placement === 'center'}"><div class="row between"><button class="tool" type="button" data-sd-cal="prev" aria-label="Previous month">${recordsCalendarIcon('left')}</button><strong aria-live="polite"></strong><button class="tool" type="button" data-sd-cal="next" aria-label="Next month">${recordsCalendarIcon('right')}</button></div><div class="days"></div><button type="button" class="clear" data-sd-cal="clear">Clear dates</button><div class="actions"><button type="button" class="secondary" data-sd-cal="cancel">Cancel</button><button type="button" class="primary" data-sd-cal="done">Done</button></div></div>`;
  function positionDropdown() {
    if (placement !== 'dropdown' || closed) return;
    const dialog = layer.querySelector<HTMLElement>('.sd-records-calendar');
    if (!dialog || !anchor?.isConnected) { close(false); return; }
    const bounds = layer.getBoundingClientRect(), a = anchor.getBoundingClientRect();
    const width = dialog.offsetWidth || 320, height = dialog.offsetHeight || 420;
    const left = Math.max(8, Math.min(bounds.width - width - 8, a.right - bounds.left - width));
    let top = a.bottom - bounds.top + 8;
    if (top + height > bounds.height - 8 && a.top - bounds.top - height - 8 >= 8) top = a.top - bounds.top - height - 8;
    dialog.style.left = `${left}px`; dialog.style.top = `${Math.max(8, Math.min(top, bounds.height - height - 8))}px`;
  }
  const render = (direction = 0) => {
    const year = cursor.getFullYear(), month = cursor.getMonth();
    const first = new Date(year, month, 1).getDay(), count = new Date(year, month + 1, 0).getDate();
    layer.querySelector('strong')!.textContent = cursor.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
    const grid = layer.querySelector<HTMLElement>('.days')!;
    grid.innerHTML = `${['S','M','T','W','T','F','S'].map(day => `<span>${day}</span>`).join('')}${'<span></span>'.repeat(first)}${Array.from({length: count}, (_, index) => { const date = `${year}-${String(month + 1).padStart(2,'0')}-${String(index+1).padStart(2,'0')}`; return `<button type="button" data-sd-day="${date}" aria-label="${date}">${index+1}</button>`; }).join('')}`;
    updateSelection(); positionDropdown();
    if (direction && !win.matchMedia('(prefers-reduced-motion: reduce)').matches && typeof grid.animate === 'function') {
      grid.getAnimations().forEach(animation => animation.cancel());
      grid.animate([{opacity:.55,transform:`translateX(${direction*5}px)`},{opacity:1,transform:'none'}],{duration:150,easing:'ease-out'});
    }
  };
  layer.addEventListener('click', event => {
    // Original reference renderers delegate click events at their root. Do
    // not let them receive a click intended for this canonical calendar; that
    // was the cause of the Lending/Analytics calendar re-rendering or opening
    // a second popover after a selection.
    event.preventDefault(); event.stopPropagation(); event.stopImmediatePropagation();
    const target = event.target as HTMLElement; if (target === layer) { close(); return; }
    const button = target.closest<HTMLButtonElement>('button'); if (!button) return;
    const action = button.dataset.sdCal;
    if (closed) return;
    if (action === 'prev') { cursor.setMonth(cursor.getMonth() - 1); render(-1); return; }
    if (action === 'next') { cursor.setMonth(cursor.getMonth() + 1); render(1); return; }
    if (action === 'clear') { draftStart = ''; draftEnd = ''; updateSelection(); return; }
    if (action === 'cancel') { close(); return; }
    if (action === 'done') { if (options.singleDate && !draftStart) return; const selection = { start: draftStart, end: draftEnd || draftStart }; close(true, selection); return; }
    const day = button.dataset.sdDay; if (!day) return;
    if (options.singleDate) { draftStart = day; draftEnd = day; }
    else if (!draftStart || draftEnd) { draftStart = day; draftEnd = ''; } else if (day < draftStart) { draftEnd = draftStart; draftStart = day; } else draftEnd = day;
    updateSelection();
  }, { capture: true });
  win.addEventListener('keydown', onKey, true);
  if (placement === 'dropdown') { win.addEventListener('resize', positionDropdown); win.addEventListener('scroll', positionDropdown, true); }
  render();
  requestAnimationFrame(()=>{if(!closed&&layer.isConnected){positionDropdown();layer.querySelector<HTMLElement>('[data-sd-day].edge, [data-sd-cal="prev"]')?.focus({preventScroll:true});}});
}

function positionCalendar(root: HTMLElement): void {
  const app = root.querySelector<HTMLElement>('.app');
  const dialog = root.querySelector<HTMLElement>('.sd-native-calendar-dialog');
  if (!app || !dialog) return;
  const width = dialog.offsetWidth || 296;
  const left = Math.max(8, (app.clientWidth - width) / 2);
  const top = Math.max(8, (app.clientHeight - dialog.offsetHeight) / 2);
  dialog.style.left = `${left}px`; dialog.style.top = `${top}px`;
}

function normalizeDateButton(root: HTMLElement): void {
  if (root.id !== 'final6') return;
  root.querySelectorAll<HTMLElement>('.datebar').forEach(button => {
    const label = button.querySelector('span')?.textContent?.trim() || 'Custom date';
    if (button.dataset.sdDateButton === label) return;
    button.dataset.sdDateButton = label;
    button.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18"/></svg><span>${escapeHtml(label)}</span><span class="datechev"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg></span>`;
  });
}

function normalizeCalendar(root: HTMLElement): void {
  const recordsModal = root.id === 'm15' ? root.querySelector<HTMLElement>('.modal:has(.calendar)') : null;
  const lendingModal = root.id === 'final6' ? root.querySelector<HTMLElement>('.caloverlay:has(.caldialog)') : null;
  const layer = recordsModal || lendingModal;
  const dialog = recordsModal?.querySelector<HTMLElement>('.calendar') || lendingModal?.querySelector<HTMLElement>('.caldialog');
  if (!layer || !dialog) return;
  layer.classList.add('sd-native-calendar-layer'); dialog.classList.add('sd-native-calendar-dialog');
  requestAnimationFrame(() => positionCalendar(root));
}

function normalizeNavIcons(root: HTMLElement): void {
  root.querySelectorAll<HTMLElement>('.tabs button,.tabs .tab,.bottom>div,.bottom>button').forEach(item => {
    const label = (item.dataset.page || item.textContent || '').trim().toLowerCase();
    const path = navPaths[label]; const svg = item.querySelector('svg');
    if (!path || !svg || svg.dataset.sdNav === path) return;
    svg.dataset.sdNav = path; svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('fill', 'none'); svg.setAttribute('stroke', 'currentColor'); svg.setAttribute('stroke-width', '1.55'); svg.setAttribute('stroke-linecap', 'round'); svg.setAttribute('stroke-linejoin', 'round'); svg.innerHTML = path;
  });
}

function normalizeSharedMenus(root: HTMLElement): void {
  root.querySelectorAll<HTMLElement>('.menu').forEach(menu => {
    menu.classList.add('sd-native-record-menu');
    const heading = menu.querySelector<HTMLElement>('h3,h4');
    // L7 and M15 omit a textual "Sort by" heading, so determining this from
    // visible copy produced a different panel width. The action contract is
    // stable across the original references: sort menus contain data-sort.
    const isSortMenu = Boolean(menu.querySelector('[data-sort]')) || heading?.textContent?.trim().toLowerCase() === 'sort by';
    menu.classList.toggle('sd-native-dashboard-sort', Boolean(isSortMenu));
    menu.classList.toggle('sd-native-dashboard-filter', !isSortMenu);
    // Dashboard's icon-only sort surface has no redundant heading. Keep the
    // filter heading, but remove only the duplicated Sort by label elsewhere.
    if (isSortMenu) {
      heading?.remove();
      menu.style.setProperty('width', '174px', 'important');
      menu.style.setProperty('padding', '5px', 'important');
      menu.style.setProperty('border-radius', '8px', 'important');
      menu.querySelectorAll<HTMLElement>('[data-sort]').forEach(item => {
        item.style.setProperty('height', '30px', 'important');
        item.style.setProperty('min-height', '30px', 'important');
        item.style.setProperty('padding', '0 8px', 'important');
        item.style.setProperty('border-radius', '4px', 'important');
        item.style.setProperty('font-size', '11px', 'important');
      });
    } else {
      menu.style.setProperty('width', '186px', 'important');
      menu.style.setProperty('padding', '8px', 'important');
      menu.style.setProperty('border-radius', '8px', 'important');
      // The toolbar already says what this surface does. Removing the repeated
      // “Filter records / Filter transactions” heading leaves a quieter,
      // directly aligned form with useful room for the controls themselves.
      menu.querySelector<HTMLElement>('h3,h4')?.remove();
      menu.querySelectorAll<HTMLElement>('.group,.field').forEach(group => {
        group.style.setProperty('margin', '6px 0', 'important');
        group.querySelectorAll<HTMLElement>('.label,label').forEach(label => {
          label.style.setProperty('display', 'block', 'important');
          label.style.setProperty('margin', '0 2px 4px', 'important');
          label.style.setProperty('font-size', '10px', 'important');
          label.style.setProperty('line-height', '1.15', 'important');
        });
        group.querySelectorAll<HTMLElement>('.choices').forEach(choices => {
          choices.style.setProperty('display', 'flex', 'important');
          choices.style.setProperty('gap', '4px', 'important');
          choices.querySelectorAll<HTMLElement>('button').forEach(choice => {
            choice.style.setProperty('height', '27px', 'important');
            choice.style.setProperty('min-height', '27px', 'important');
            choice.style.setProperty('padding', '0 5px', 'important');
            choice.style.setProperty('border-radius', '5px', 'important');
            choice.style.setProperty('font-size', '10px', 'important');
          });
        });
        group.querySelectorAll<HTMLSelectElement>('select').forEach(select => {
          select.style.setProperty('height', '28px', 'important');
          select.style.setProperty('min-height', '28px', 'important');
          select.style.setProperty('padding', '0 8px', 'important');
          select.style.setProperty('border-radius', '5px', 'important');
          select.style.setProperty('font-size', '10px', 'important');
        });
      });
      menu.querySelectorAll<HTMLElement>('.actions').forEach(actions => {
        // Mirror the Dashboard filter footer: small text actions at opposing
        // edges, rather than two dense form buttons.
        actions.style.setProperty('display', 'flex', 'important');
        actions.style.setProperty('align-items', 'center', 'important');
        actions.style.setProperty('justify-content', 'space-between', 'important');
        actions.style.setProperty('gap', '0', 'important');
        actions.style.setProperty('margin', '7px 2px 0', 'important');
        actions.querySelectorAll<HTMLElement>('button').forEach(button => {
          button.style.setProperty('width', 'auto', 'important');
          button.style.setProperty('height', '30px', 'important');
          button.style.setProperty('min-height', '30px', 'important');
          button.style.setProperty('padding', '0 3px', 'important');
          button.style.setProperty('border', '0', 'important');
          button.style.setProperty('border-radius', '4px', 'important');
          button.style.setProperty('background', 'transparent', 'important');
          button.style.setProperty('color', 'var(--accent, var(--green))', 'important');
          button.style.setProperty('font-size', '11px', 'important');
          button.style.setProperty('font-weight', '600', 'important');
        });
      });
      // Lending's source calls the successful action "Apply". Its behavior
      // remains unchanged, while the approved shared filter language is Done.
      const apply = menu.querySelector<HTMLElement>('[data-act="applyfilter"]');
      if (apply && apply.textContent?.trim() !== 'Done') apply.textContent = 'Done';
    }
  });
}

/** The Dashboard Records toolbar is the approved source of truth.  Source
 * pages retain their own search/filter/sort behaviours and menu content, but
 * must expose the same icon glyphs, order and compact touch surface. */
const dashboardRecordToolIcons: Record<'search' | 'filter' | 'sort', string> = {
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="10" cy="10" r="6"></circle><path d="m15 15 5 5"></path></svg>',
  filter: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6h16M7 12h10M10 18h4"></path></svg>',
  sort: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 4v16m-4-4 4 4 4-4M13 5h8M13 10h6M13 15h4"></path></svg>',
};

function normalizeRecordToolbar(root: HTMLElement): void {
  if (root.id !== 'm15' && root.id !== 'final6') return;
  (['search', 'filter', 'sort'] as const).forEach((kind, index) => {
    root.querySelectorAll<HTMLButtonElement>(`[data-tool="${kind}"]`).forEach(button => {
      button.classList.add('sd-native-dashboard-tool');
      button.style.setProperty('order', String(index), 'important');
      button.setAttribute('aria-label', `${kind === 'search' ? 'Search records' : kind === 'filter' ? 'Filter transactions' : 'Sort transactions'}`);
      const icon = dashboardRecordToolIcons[kind];
      if (button.dataset.sdDashboardIcon !== kind) {
        button.dataset.sdDashboardIcon = kind;
        button.innerHTML = icon;
      }
      button.parentElement?.classList.add('sd-native-dashboard-toolbar');
    });
  });
}

/** Native reference CSS is emitted after some shared declarations. Apply the
 * common tab geometry inline at the final render boundary so every source
 * retains its own labels/data but cannot reintroduce uneven label spacing. */
function normalizeTransactionTabs(root: HTMLElement): void {
  const selector = root.id === 'sd5' ? '.records-enhanced .filters' : root.id === 'm15' ? '.periodtabs' : root.id === 'final6' ? '.tabs:not(.bottom):not(.sd-dashboard-bottom)' : '';
  if (!selector) return;
  const desktop = window.matchMedia('(min-width: 900px)').matches;
  root.querySelectorAll<HTMLElement>(selector).forEach(tabbar => {
    const isDashboardActivity = tabbar.matches('#sd5 .records-enhanced .filters');
    tabbar.style.setProperty('display', 'flex', 'important');
    tabbar.style.setProperty('gap', '0', 'important');
    tabbar.style.setProperty('overflow', 'hidden', 'important');
    // Dashboard has four short labels, so equal cells are visually balanced.
    // Records/Lending have five labels with very different text lengths;
    // distribute the actual labels instead, producing one equal visible gap
    // between every label (rather than uneven-looking gaps around Yesterday
    // and Borrowed).
    // Wide Records cards centre the real button group against the whole card,
    // rather than distributing it across the remaining toolbar width. Compact
    // layouts retain their established page-specific geometry unchanged.
    tabbar.style.setProperty('justify-content', desktop ? 'center' : isDashboardActivity ? 'stretch' : 'space-between', 'important');
    tabbar.style.setProperty('gap', desktop ? '36px' : '0', 'important');
    tabbar.style.setProperty('padding', desktop ? '0' : isDashboardActivity ? '0' : '0 12px', 'important');
    tabbar.querySelectorAll<HTMLElement>('button').forEach(button => {
      button.style.setProperty('flex', isDashboardActivity ? '1 1 0' : '0 0 auto', 'important');
      button.style.setProperty('min-width', desktop ? '72px' : '0', 'important');
      button.style.setProperty('width', isDashboardActivity ? '0' : 'auto', 'important');
    });
  });
}

/** Native reference documents re-render their own `.app` subtree.  Keep that
 * source-owned redraw in the user's persisted appearance rather than allowing
 * an inline fixture default (`light`) to leak back in after a filter/menu
 * action. This is presentation-only; each page runtime still owns its theme
 * closure and data state. */
function enforceSharedTheme(root: HTMLElement): void {
  const app = root.querySelector<HTMLElement>('.app'); if (!app) return;
  const preference = readThemePreference(); const resolved = resolveTheme(preference);
  applyThemePreference(preference, false);
  app.classList.toggle('dark', resolved === 'dark');
  app.dataset.themePreference = preference;
}

/** Applies one shared visual shell to source-owned documents without altering
 * their data, page-specific content, or approved interaction state. */
export function installSharedNativePrecision(root: HTMLElement): void {
  const sync = () => { enforceSharedTheme(root); normalizeDateButton(root); normalizeCalendar(root); normalizeNavIcons(root); normalizeSharedMenus(root); normalizeRecordToolbar(root); normalizeTransactionTabs(root); };
  sync();
  const observer = new MutationObserver(sync); observer.observe(root, { childList: true, subtree: true });
  document.addEventListener('click', event => {
    const target = event.target as HTMLElement;
    if (!root.contains(target)) return;
    const transactionControl = target.closest<HTMLElement>('#sd5 .records-enhanced [data-period], #m15 .periodtabs button, #m15 .menu button, #final6 .tabs button, #final6 .menu button');
    if (transactionControl) {
      window.setTimeout(() => {
        const list = root.querySelector<HTMLElement>('#sd5list, .records, .panel:has(.tabs)');
        if (!list) return;
        list.classList.remove('sd-native-filter-settle');
        void list.offsetWidth;
        list.classList.add('sd-native-filter-settle');
        window.setTimeout(() => list.classList.remove('sd-native-filter-settle'), 190);
      }, 0);
    }
    const layer = root.querySelector<HTMLElement>('.sd-native-calendar-layer');
    if (layer && target === layer) layer.querySelector<HTMLElement>('[data-cancelmodal],[data-act="closecalendar"]')?.click();
  }, { capture: true });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    const layer = root.querySelector<HTMLElement>('.sd-native-calendar-layer');
    if (layer) { event.preventDefault(); layer.querySelector<HTMLElement>('[data-cancelmodal],[data-act="closecalendar"]')?.click(); }
  });
  window.addEventListener('resize', () => { positionCalendar(root); normalizeTransactionTabs(root); });

  // Source pages own their sheets, but Safari/Chromium can scroll the
  // background container when a source handler moves focus into an overlay.
  // Retain the exact current reading position through that synchronous render
  // cycle, without locking or changing the document body.
  const preserveBackgroundPosition = (event: Event) => {
    const target = event.target as HTMLElement;
    if (!root.contains(target) || target.closest('.sd-records-calendar-layer,.sd-native-confirm,.sheet,.overlay,.sd5-sheet-overlay,input,textarea,select')) return;
    const trigger = target.closest('[data-record],.entry,[data-detail],[data-pop],.datebar,[data-act],.tool');
    if (!trigger) return;
    const surfaces = [...root.querySelectorAll<HTMLElement>('.workspace,.content')].map(node => ({ node, top: node.scrollTop, left: node.scrollLeft }));
    const pageTop = window.scrollY, pageLeft = window.scrollX;
    const restore = () => {
      surfaces.forEach(({ node, top, left }) => { if (node.isConnected) node.scrollTo({ top, left, behavior: 'auto' }); });
      window.scrollTo({ top: pageTop, left: pageLeft, behavior: 'auto' });
    };
    requestAnimationFrame(() => { restore(); requestAnimationFrame(restore); });

  };
  document.addEventListener('click', preserveBackgroundPosition, { capture: true });
  window.addEventListener('pagehide', () => observer.disconnect(), { once: true });
}
