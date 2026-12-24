import './shared-contextual-add.css';

export type ContextualAddAction = 'cash-in' | 'expense' | 'bank-sms' | 'lend' | 'borrow' | 'person';

type AddItem = { action: ContextualAddAction; label: string; tone: 'cash' | 'expense' | 'borrow' | 'reader'; icon: string };
type AddOptions = {
  root: HTMLElement;
  trigger: () => HTMLElement | null;
  items: AddItem[];
  onAction: (action: ContextualAddAction) => void;
};

const icons: Record<AddItem['icon'], string> = {
  in: '<path d="M18 5 6 17m0-9v9h9"></path>',
  out: '<path d="M6 18 18 6m-9 0h9v9"></path>',
  lend: '<path d="M5 12h13m-5-5 5 5-5 5M19 5v14"></path>',
  borrow: '<path d="M19 12H6m5-5-5 5 5 5M5 5v14"></path>',
  person: '<circle cx="9" cy="7" r="3"/><path d="M3 20v-3a6 6 0 0 1 12 0v3M19 8v6m-3-3h6"/>',
  sms: '<path d="M4 5h16v12H8l-4 3z"></path><path d="M7 9h10m-10 4h6"></path>',
};

export const transactionAddItems: AddItem[] = [
  { action: 'cash-in', label: 'Cash In', tone: 'cash', icon: 'in' },
  { action: 'expense', label: 'Expense', tone: 'expense', icon: 'out' },
  { action: 'bank-sms', label: 'Bank SMS Reader', tone: 'reader', icon: 'sms' },
];

export const lendingAddItems: AddItem[] = [
  { action: 'lend', label: 'Lend money', tone: 'cash', icon: 'lend' },
  { action: 'borrow', label: 'Borrow money', tone: 'borrow', icon: 'borrow' },
  { action: 'person', label: 'Create person', tone: 'reader', icon: 'person' },
];

/** P2.2 transaction menu and existing lending chooser. This owns only
 * presentation and focus; each page supplies its already-approved workflow. */
export function installContextualAddMenu(options: AddOptions): void {
  const { root, trigger, items, onAction } = options;
  const signature = true;
  let layer: HTMLElement | null = null;
  let opener: HTMLElement | null = null;
  let closing = false;
  const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  const close = (restoreFocus = true) => {
    if (!layer || closing) return;
    closing = true;
    const current = layer;
    current.classList.remove('open');
    if (signature) current.querySelector<HTMLElement>('.sd-b2-stack')?.setAttribute('inert','');
    opener?.setAttribute('aria-expanded', 'false');
    window.setTimeout(() => {
      if (layer !== current) return;
      current.remove(); opener?.classList.remove('sd-b2-open'); layer = null; closing = false;
      if (restoreFocus) opener?.focus({ preventScroll: true });
      opener = null;
    }, reducedMotion() ? 0 : signature ? 200 : 280);
  };

  const open = (button: HTMLElement) => {
    if (layer && !layer.isConnected) { layer=null; opener=null; closing=false; }
    if (layer) { close(); return; }
    const app = root.querySelector<HTMLElement>('.app'); if (!app) return;
    opener = button; button.setAttribute('aria-expanded', 'true'); button.classList.add('sd-b2-open');
    const node = document.createElement('section');
    // Open at insertion so delegated source-page renders cannot interrupt the
    // B2 tile stagger before it begins.
    node.className = 'sd-b2-add-layer open' + (signature ? ' sd-p22-add' : '');
    node.setAttribute('aria-label', 'Add actions');
    node.innerHTML = `<button type="button" class="sd-b2-backdrop" aria-label="Close add actions" tabindex="-1"></button><div class="sd-b2-stack" role="menu">${items.map((item, index) => `${signature && item.action === 'bank-sms' ? '<div class="sd-p22-divider" role="separator"></div>' : ''}<button type="button" class="sd-b2-action ${item.tone}" data-sd-b2-action="${item.action}" role="menuitem" style="--sd-b2-order:${items.length - 1 - index}"><span class="sd-b2-icon"> <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[item.icon]}</svg></span><span>${item.label}</span></button>`).join('')}</div>`;
    app.append(node); layer = node;
    node.querySelector<HTMLElement>('[data-sd-b2-action]')?.focus({ preventScroll: true });
  };

  document.addEventListener('click', event => {
    const target = event.target as HTMLElement;
    const button = trigger();
    if (button && (target === button || button.contains(target))) {
      if (button.dataset.sdB2Bypass) { delete button.dataset.sdB2Bypass; return; }
      event.preventDefault(); event.stopImmediatePropagation(); open(button); return;
    }
    if (!layer || !root.contains(target)) return;
    const action = target.closest<HTMLElement>('[data-sd-b2-action]');
    if (action) {
      event.preventDefault(); event.stopImmediatePropagation();
      if (closing) return;
      const selected = action.dataset.sdB2Action as ContextualAddAction;
      close(false);
      window.setTimeout(() => { if (!root.closest('.ns-route') || root.closest('.ns-route.is-active')) onAction(selected); }, reducedMotion() ? 0 : 150);
      return;
    }
    if (target.closest('.sd-b2-backdrop')) { event.preventDefault(); event.stopImmediatePropagation(); close(); }
  }, { capture: true });

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && layer && (!root.closest('.ns-route') || root.closest('.ns-route.is-active'))) { event.preventDefault(); event.stopImmediatePropagation(); close(); }
  }, { capture: true });
}
