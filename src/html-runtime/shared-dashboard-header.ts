import './shared-dashboard-header.css';

const logo = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m4 7 8-4 8 4-8 4z" fill="currentColor"></path><path d="m4 12 8 4 8-4M4 17l8 4 8-4"></path></svg>';
const calendar = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"></rect><path d="M7 2v6M17 2v6M3 11h18"></path></svg>';
const sync = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 16h5v5"/></svg>';
const navIcons: Record<string, string> = {
  Dashboard: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1"></rect><rect x="14" y="3" width="7" height="7" rx="1"></rect><rect x="3" y="14" width="7" height="7" rx="1"></rect><rect x="14" y="14" width="7" height="7" rx="1"></rect></svg>',
  Transactions: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h11"></path></svg>',
  Analytics: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3v18h18M8 16v-5M13 16V7M18 16V4"></path></svg>',
  'Lend & Borrow': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8h17l-4-4M21 16H4l4 4"></path></svg>',
  'Google Sheets': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="3" width="14" height="18" rx="2"></rect><path d="M8 10h8M8 14h8M12 10v8"></path></svg>',
  Settings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"></circle><path d="M12 2v5m0 10v5M2 12h5m10 0h5M5 5l3 3m8 8 3 3M5 19l3-3m8-8 3-3"></path></svg>',
};
type SharedPage = 'Dashboard' | 'Transactions' | 'Analytics' | 'Lend & Borrow' | 'Settings' | 'Google Sheets';
const todayLabel = () => {
  const today = new Date();
  return `Today, ${String(today.getDate()).padStart(2, '0')} ${today.toLocaleDateString('en-GB', { month: 'short' })}`;
};

const headerMarkup = () => `<div class="row"><div class="logo">${logo}</div><b style="font-size:15px;margin-left:4px">SpendDesk</b></div><div class="row"><button type="button" class="plain" data-pop="calendar" aria-label="Calendar">${calendar}<span class="tiny desktoponly dateword">${todayLabel()}</span></button><button type="button" class="plain" data-pop="sync" aria-label="Sync"><span class="dot desktoponly dateword"></span><span class="tiny desktoponly dateword">Local</span>${sync}</button><button type="button" class="plain" data-pop="account" aria-label="Account"><div class="avatar">M</div></button></div>`;

const sidebarMarkup = (activePage: SharedPage) => {
  const nav = (name: keyof typeof navIcons) => `<button type="button" class="nav ${name === activePage ? 'active' : ''}" data-page="${name}" title="${name}">${navIcons[name]}<span class="copy">${name}</span></button>`;
  return `<div class="brand"><div class="logo">${logo}</div><span class="copy">SpendDesk</span></div><div class="group">OVERVIEW</div>${nav('Dashboard')}${nav('Transactions')}${nav('Analytics')}<div class="group">MONEY</div>${nav('Lend & Borrow')}<div class="group">WORKSPACE</div>${nav('Google Sheets')}${nav('Settings')}<button type="button" class="profile" data-pop="account"><div class="avatar">M</div><div class="copy"><b>My Wallet</b><div class="tiny">Personal account</div></div><svg class="ns-profile-chev" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button>`;
};

const bottomMarkup = (activePage: SharedPage) => {
  const item = (page: keyof typeof navIcons, label: string) => `<button type="button" data-page="${page}" class="${page === activePage ? 'active' : ''}">${navIcons[page]}<span>${label}</span></button>`;
  const addAction = activePage === 'Lend & Borrow' ? 'data-act="choose"' : 'data-pop="add"';
  return `<div class="ns-bottom-fade" aria-hidden="true"></div><nav class="tabs bottom sd-dashboard-bottom" aria-label="Primary navigation"><svg class="ns-dock-svg" viewBox="0 0 360 60" preserveAspectRatio="none" aria-hidden="true"><path class="ns-dock-path" d="M1 19Q1 1 19 1H138Q151 1 155 12A26 26 0 0 0 205 12Q209 1 222 1H341Q359 1 359 19V42Q359 59 341 59H19Q1 59 1 42Z"/></svg><span class="ns-nav-capsule" aria-hidden="true"></span>${item('Dashboard','Home')}${item('Transactions','Records')}<button type="button" class="ns-add-btn" ${addAction} aria-label="Add"><span class="ns-add-spacer" aria-hidden="true"></span><span class="ns-add-circle"><svg viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></span><span>Add</span></button>${item('Lend & Borrow','Lending')}${item('Analytics','Analytics')}</nav>`;
};

export function createSharedShellMarkup(activePage: SharedPage): { header: string; sidebar: string; bottom: string } {
  return {
    header: `<header class="header sd-dashboard-header">${headerMarkup()}</header>`,
    sidebar: `<aside class="side sidebar sd-dashboard-sidebar">${sidebarMarkup(activePage)}</aside>`,
    bottom: bottomMarkup(activePage),
  };
}

/**
 * The exact Dashboard V5 header contract, extracted once from its approved
 * source markup. Dashboard itself remains source-owned; other native MPA
 * documents consume this same DOM contract rather than keeping look-alikes.
 */
export function renderDashboardHeader(root: HTMLElement, pageTitle: string): void {
  const app = root.querySelector<HTMLElement>('.app');
  const header = root.querySelector<HTMLElement>('.header');
  if (!app || !header) return;
  const mobile = app.classList.contains('mobile');
  const variant = `${mobile ? 'mobile' : 'desktop'}:${pageTitle}:${todayLabel()}`;
  // The Vite boundary already produced this exact shell before first paint.
  // Do not rewrite it after hydration: a no-op here is what prevents legacy
  // source renderers from visibly swapping navigation chrome on updates.
  if (header.classList.contains('sd-dashboard-header')) { header.dataset.sdDashboardHeader = variant; return; }
  // Source renderers frequently rebuild their own shells. Reapply only after
  // that happens; rewriting an already-shared header would re-trigger their
  // mutation observers and cause unnecessary motion or layout work.
  if (header.dataset.sdDashboardHeader === variant) return;
  header.className = `${header.className.split(/\s+/).filter(name => name && name !== 'sd-dashboard-header').join(' ')} sd-dashboard-header`;
  header.dataset.sdDashboardHeader = variant;
  // Literal Dashboard V5 header DOM: the classes, SVGs and data-pop action
  // contract are shared rather than re-created for individual pages.
  header.innerHTML = headerMarkup();
}

/**
 * Desktop and tablet source pages shipped with several visually different
 * sidebars. This is the literal Dashboard V5 sidebar information architecture
 * and icon treatment, reused as the one native-shell contract. Its secondary
 * `sidebar` class preserves source handlers that query that class internally.
 */
function ensureCompactBottomNavigation(root: HTMLElement, activePage: SharedPage): void {
  const app = root.querySelector<HTMLElement>('.app');
  if (!app || (!app.classList.contains('mobile') && !app.classList.contains('tablet'))) return;
  const main = app.querySelector<HTMLElement>(':scope > .main');
  if (!main || main.querySelector('.sd-dashboard-bottom')) return;
  main.insertAdjacentHTML('beforeend', bottomMarkup(activePage));
}

export function renderDashboardSidebar(root: HTMLElement, activePage: SharedPage): void {
  const app = root.querySelector<HTMLElement>('.app');
  if (!app) return;
  if (app.classList.contains('mobile') || app.classList.contains('tablet')) { ensureCompactBottomNavigation(root, activePage); return; }
  // Dashboard V5 does not ship an aside in its source preview, while the
  // other native pages do. Create the same shared sidebar when it is absent
  // so tablet and desktop never fall back to a header-only shell.
  let current = app.querySelector<HTMLElement>('aside.side, aside.sidebar');
  if (!current) {
    const main = app.querySelector<HTMLElement>(':scope > .main');
    if (!main) return;
    current = document.createElement('aside');
    main.before(current);
  }
  const variant = `${activePage}:${app.classList.contains('tablet') ? 'tablet' : 'desktop'}`;
  if (current.classList.contains('sd-dashboard-sidebar')) {
    // The prepaint boundary can provide a partial shell before the page
    // adapter hydrates.  A shared class alone is not sufficient: it must
    // contain the literal shared row (including its one profile chevron) and
    // the current route's active item.  Otherwise Records/Lending retain
    // different source navigation markup after first paint.
    const needsSharedMarkup = !current.querySelector('.profile .ns-profile-chev')
      || current.querySelectorAll('.nav').length !== Object.keys(navIcons).length;
    if (needsSharedMarkup) current.innerHTML = sidebarMarkup(activePage);
    else current.querySelectorAll<HTMLElement>('.nav[data-page]').forEach(item => {
      item.classList.toggle('active', item.dataset.page === activePage);
    });
    current.dataset.sdDashboardSidebar = variant;
    return;
  }
  if (current.dataset.sdDashboardSidebar === variant) return;
  current.className = 'side sidebar sd-dashboard-sidebar';
  current.dataset.sdDashboardSidebar = variant;
  current.innerHTML = sidebarMarkup(activePage);
}
