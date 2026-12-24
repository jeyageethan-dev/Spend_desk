import './shared-native-ui.css';

/**
 * Registry for the local HTML-first progress preview.  A completed native
 * document is registered here once; adapters retain their original approved
 * markup and only delegate route hand-off through this small shared layer.
 */
export type CompletedPreviewPage = 'dashboard' | 'records' | 'analytics' | 'lending' | 'settings' | 'integrations';

type PersistentShellNavigator = (page: CompletedPreviewPage, addAction?: 'cash-in' | 'expense' | 'bank-sms' | null, integration?: 'telegram') => void;
let persistentShellNavigator: PersistentShellNavigator | null = null;

export function registerPersistentShellNavigator(navigator: PersistentShellNavigator | null): void {
  persistentShellNavigator = navigator;
}

const paths: Record<CompletedPreviewPage, string> = {
  dashboard: './dashboard.html',
  records: './records.html',
  analytics: './analytics.html',
  lending: './lending.html',
  settings: './settings.html',
  integrations: './integrations.html',
};

const labels: Record<string, CompletedPreviewPage> = {
  dashboard: 'dashboard', home: 'dashboard',
  transactions: 'records', records: 'records',
  analytics: 'analytics',
  lending: 'lending', 'lend & borrow': 'lending',
  'google sheets': 'integrations',
  settings: 'settings',
  integrations: 'integrations',
};

export const cumulativePreviewEntry = paths.dashboard;

export function completedPageFor(element: Element | null): CompletedPreviewPage | null {
  const candidate = element?.closest<HTMLElement>('[data-page],.nav,.tab,.bottom > div,.bottom > button');
  if (!candidate) return null;
  const label = (candidate.dataset.page || candidate.textContent || '').trim().toLowerCase();
  return labels[label] || null;
}

export function navigateCompletedPreview(page: CompletedPreviewPage, integration?: 'telegram') {
  if (persistentShellNavigator) { persistentShellNavigator(page,null,integration); return; }
  const destination = new URL(paths[page], window.location.href);
  if(integration)destination.searchParams.set('sub',integration);
  if (destination.href === window.location.href) return;
  // The browser owns the cross-document transition. Adding a second manual
  // leave animation moved the otherwise persistent header/navigation shell.
  window.location.assign(destination.href);
}

/** Authentication is a standalone C1 screen, not a signed-in application
 * destination. This makes every shared sign-out confirmation land on the
 * same honest local-preview state without claiming a remote session changed. */
export function navigateToAuthentication(): void {
  if(new URLSearchParams(location.search).get('stage')==='auth')return; // use the explicit staging sign-out control
  const destination = new URL('./authentication.html', window.location.href);
  destination.searchParams.set('signedout', '1');
  window.location.assign(destination.href);
}

/**
 * Transaction creation is source-owned by the approved Dashboard V5 form.
 * Records therefore delegates its identical centre Add affordance to that
 * form instead of maintaining a second visual or financial implementation.
 */
export function openContextualTransactionAdd(action: 'cash-in' | 'expense' | 'bank-sms' | null = null) {
  if (persistentShellNavigator) { persistentShellNavigator('dashboard', action); return; }
  const destination = new URL(paths.dashboard, window.location.href);
  destination.searchParams.set('add', action || 'menu');
  window.location.assign(destination.href);
}

/** Adds keyboard semantics without changing source-owned layout or labels. */
export function decorateCompletedNavigation(root: HTMLElement) {
  root.querySelectorAll<HTMLElement>('[data-page],.nav,.tab').forEach(item => {
    const page = completedPageFor(item);
    if (!page) return;
    if (!item.matches('button,a')) {
      item.setAttribute('role', 'link');
      item.tabIndex = 0;
    }
    item.dataset.cumulativeRoute = page;
  });
}

