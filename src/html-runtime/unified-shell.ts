/**
 * Persistent native HTML shell for the completed Spend Desk routes.
 *
 * The approved documents still render their own page content, but their final
 * shared chrome is cloned once into a fixed application shell. Internal route
 * changes fetch and initialise only the next approved document's content; the
 * visible header, sidebar and bottom navigation never leave the document.
 */
import type { CompletedPreviewPage } from './cumulative-preview';

type Route = CompletedPreviewPage;

const routeRoots: Record<Route, string> = {
  dashboard: '#sd5', records: '#m15', analytics: '#a8', lending: '#final6', settings: '#sdc1', integrations: '#sc1',
};
const routePaths: Record<Route, string> = {
  dashboard: '/dashboard.html', records: '/records.html', analytics: '/analytics.html', lending: '/lending.html', settings: '/settings.html', integrations: '/integrations.html',
};
const routeByPath = (pathname: string): Route => {
  const entry = (Object.entries(routePaths) as [Route, string][]).find(([, path]) => pathname.endsWith(path));
  return entry?.[0] || 'dashboard';
};
const routeByLabel = (label: string | undefined): Route | null => ({
  dashboard: 'dashboard', home: 'dashboard', transactions: 'records', records: 'records', analytics: 'analytics',
  lending: 'lending', 'lend & borrow': 'lending', settings: 'settings', integrations: 'integrations', 'google sheets': 'integrations',
}[String(label || '').trim().toLowerCase()] as Route | undefined) || null;

let currentRoute = routeByPath(location.pathname);
let currentRoot: HTMLElement | null = null;
let host: HTMLElement | null = null;
let routeStyles: HTMLElement | null = null;
let sourceStyleHost: HTMLElement | null = null;
let request: AbortController | null = null;
let transitionToken = 0;

const shell = () => document.getElementById('sd-unified-shell');
const rootFor = (documentLike: ParentNode, route: Route) => documentLike.querySelector<HTMLElement>(routeRoots[route]);

function setActive(route: Route): void {
  shell()?.querySelectorAll<HTMLElement>('[data-unified-route]').forEach(item => {
    const destination = routeByLabel(item.dataset.unifiedRoute);
    item.classList.toggle('active', destination === route);
    item.setAttribute('aria-current', destination === route ? 'page' : 'false');
  });
}

function mountShell(root: HTMLElement): void {
  const app = root.querySelector<HTMLElement>('.app');
  const header = app?.querySelector<HTMLElement>(':scope > .main > .sd-dashboard-header');
  const side = app?.querySelector<HTMLElement>(':scope > .sd-dashboard-sidebar');
  const bottom = app?.querySelector<HTMLElement>('.sd-dashboard-bottom');
  if (!app || !header || !bottom) return;

  const existing = shell();
  if (existing) { setActive(currentRoute); return; }

  const node = document.createElement('div');
  node.id = 'sd-unified-shell';
  node.dataset.route = currentRoute;
  node.dataset.instance = crypto.randomUUID();
  // Outer controls deliberately use a private route attribute. Source page
  // handlers can therefore never mistake persistent-shell clicks for their
  // own legacy data-page controls during capture.
  const chrome = (element: HTMLElement | null | undefined) => (element?.outerHTML || '').replaceAll('data-page=', 'data-unified-route=');
  node.innerHTML = `<div class="sd-unified-header">${chrome(header)}</div><div class="sd-unified-side">${chrome(side)}</div><div class="sd-unified-bottom">${chrome(bottom)}</div>`;
  document.body.append(node);
  setActive(currentRoute);
}

function prepareCurrentDocument(): void {
  const root = rootFor(document, currentRoute);
  if (!root) return;
  currentRoot = root;
  host = document.createElement('div');
  host.id = 'sd-route-host';
  root.before(host);
  host.append(root);
  routeStyles = document.createElement('style');
  routeStyles.id = 'sd-unified-route-rules';
  routeStyles.textContent = `
    html.sd-unified-runtime,html.sd-unified-runtime body{overflow:hidden!important}
    #sd-route-host{width:100%;height:100dvh;overflow:hidden}
    #sd-route-host .app>.side,#sd-route-host .app>.sidebar,#sd-route-host .app>.main>.sd-dashboard-header,#sd-route-host .app>.main>.sd-dashboard-bottom{visibility:hidden!important;pointer-events:none!important}
    #sd-unified-shell{position:fixed;inset:0;z-index:2000;pointer-events:none;font-family:Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
    #sd-unified-shell .sd-unified-header,#sd-unified-shell .sd-unified-side,#sd-unified-shell .sd-unified-bottom{pointer-events:auto}
    #sd-unified-shell .sd-unified-header>.sd-dashboard-header{position:fixed;top:0;left:0;right:0;z-index:3;height:52px!important;min-height:52px!important;box-sizing:border-box!important}
    #sd-unified-shell .sd-unified-side>.sd-dashboard-sidebar{position:fixed;top:0;bottom:0;left:0;z-index:2}
    #sd-unified-shell .sd-unified-bottom>.sd-dashboard-bottom{position:fixed;left:0;right:0;bottom:0;z-index:3}
    @media(min-width:621px){#sd-unified-shell .sd-unified-bottom{display:none}}
    @media(max-width:620px){#sd-unified-shell .sd-unified-side{display:none}}
    @media(prefers-reduced-motion:reduce){#sd-route-host{transition:none!important}}
  `;
  document.head.append(routeStyles);
  sourceStyleHost = document.createElement('style');
  sourceStyleHost.id = 'sd-unified-source-styles';
  sourceStyleHost.textContent = sourceStyles(document);
  document.head.append(sourceStyleHost);
  document.querySelectorAll('style[data-sd-reference-style]').forEach(style => style.remove());
  document.documentElement.classList.add('sd-unified-runtime');
  mountShell(root);
}

function sourceStyles(documentLike: Document): string {
  return [...documentLike.querySelectorAll('style[data-sd-reference-style]')]
    .map(style => style.textContent || '')
    .join('\n');
}

async function executeDestination(documentLike: Document, destination: URL, token: number): Promise<void> {
  if (!host) return;
  const sourceScripts = [...documentLike.body.querySelectorAll<HTMLScriptElement>('script:not([type="module"])')]
    .filter(script => Boolean(script.textContent?.trim()));
  const modules = [...documentLike.body.querySelectorAll<HTMLScriptElement>('script[type="module"][src]')]
    .map(script => script.src)
    .filter(src => src.includes('/src/html-runtime/') && !src.endsWith('/unified-shell.ts'));

  for (const script of sourceScripts) {
    if (token !== transitionToken) return;
    // Source scripts are executed in a function scope. Their approved IIFEs
    // still own their original variables, while route-local declarations never
    // collide with those from a previously displayed document.
    Function(script.textContent || '')();
  }
  for (const src of modules) {
    if (token !== transitionToken) return;
    const moduleUrl = new URL(src, destination.href);
    moduleUrl.searchParams.set('unified-route', String(token));
    await import(/* @vite-ignore */ moduleUrl.href);
  }
}

async function navigate(route: Route, push = true): Promise<void> {
  if (!host || !currentRoot || route === currentRoute) return;
  request?.abort();
  request = new AbortController();
  const token = ++transitionToken;
  const destination = new URL(routePaths[route], location.origin);

  try {
    const response = await fetch(destination.href, { signal: request.signal, credentials: 'same-origin' });
    if (!response.ok) throw new Error(`Route ${response.status}`);
    const markup = await response.text();
    if (token !== transitionToken) return;
    const parsed = new DOMParser().parseFromString(markup, 'text/html');
    const nextRoot = rootFor(parsed, route);
    if (!nextRoot) throw new Error('Route root was not found.');

    // Page runtimes use pagehide for deterministic listener/engine cleanup.
    window.dispatchEvent(new Event('pagehide'));
    if (sourceStyleHost) sourceStyleHost.textContent = sourceStyles(parsed);
    host.replaceChildren(nextRoot);
    currentRoot = nextRoot;
    currentRoute = route;
    shell()!.dataset.route = route;
    setActive(route);
    if (push) history.pushState({ spendDeskRoute: route }, '', destination.pathname);
    await executeDestination(parsed, destination, token);
    if (token !== transitionToken) return;
    // Stable state first. The content-only transition is deliberately added
    // only after the route has fully prepared and is disabled for reduced motion.
    host.animate([{ opacity: .985 }, { opacity: 1 }], { duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 160, easing: 'cubic-bezier(.2,.8,.2,1)' });
  } catch (error) {
    if ((error as DOMException).name === 'AbortError') return;
    console.error('Spend Desk route transition failed', error);
    location.assign(destination.href);
  }
}

function routeFromTarget(target: Element): Route | null {
  return routeByLabel(target.closest<HTMLElement>('[data-unified-route]')?.dataset.unifiedRoute);
}

function installEvents(): void {
  shell()?.addEventListener('click', event => {
    const target = event.target as Element;
    const route = routeFromTarget(target);
    if (route) {
      event.preventDefault(); event.stopPropagation();
      void navigate(route);
      return;
    }
    // Static chrome forwards shared controls into the current source root.
    // The active route adapter remains the single owner of calendar, account,
    // sync and contextual-add functionality.
    const control = target.closest<HTMLElement>('[data-pop],[data-act]');
    if (!control || !currentRoot) return;
    const pop = control.dataset.pop;
    const action = control.dataset.act;
    const selector = pop ? `[data-pop="${CSS.escape(pop)}"]` : action ? `[data-act="${CSS.escape(action)}"]` : '';
    const sourceControl = selector ? currentRoot.querySelector<HTMLElement>(selector) : null;
    if (!sourceControl) return;
    event.preventDefault(); event.stopPropagation(); sourceControl.click();
  }, { capture: true });
  window.addEventListener('popstate', () => { void navigate(routeByPath(location.pathname), false); });
  history.replaceState({ spendDeskRoute: currentRoute }, '', location.pathname + location.search);
}

function boot(): void {
  // Adapter modules have already projected local state into the approved
  // source root by the time this module executes.
  queueMicrotask(() => { prepareCurrentDocument(); installEvents(); });
}

boot();
