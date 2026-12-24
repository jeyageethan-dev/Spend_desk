// The production workspace follows the currently active GitHub Pages project.
// Keep auth redirects and the clean /app route on the same origin after the
// repository was recovered under the jeyageethan-dev account.
export const productionWorkspaceRoot = 'https://jeyageethan-dev.github.io/Spend_desk/';
export const productionSupabaseUrl = 'https://nlomzcogrzaejbwnhmjx.supabase.co';
export const productionSupabaseKey = 'sb_publishable_uuEEz0Pmx_1t9Z7_VHHJeQ_vgF5LHm2';

export function isProductionWorkspaceUrl(url: URL): boolean {
  const root = new URL(productionWorkspaceRoot);
  return url.origin === root.origin && url.pathname.startsWith(root.pathname);
}

export function isCleanWorkspaceUrl(url:URL):boolean {
  const app=new URL('app/',productionWorkspaceRoot);
  return url.origin===app.origin&&[app.pathname,app.pathname.slice(0,-1),app.pathname+'index.html'].includes(url.pathname);
}

export function productionWorkspaceDestination(url: URL): URL | null {
  if (!isProductionWorkspaceUrl(url) ||
      url.searchParams.get('workspace') === 'legacy' ||
      url.searchParams.get('type') === 'recovery' ||
      url.searchParams.has('code') ||
      url.searchParams.has('error') ||
      url.hash) return null;
  const destination = new URL('app/', productionWorkspaceRoot);
  const sheetsResult = url.searchParams.get('google_sheets');
  if (sheetsResult && ['connected', 'cancelled', 'error', 'reconnect_required'].includes(sheetsResult)) {
    destination.searchParams.set('route', 'integrations');
    destination.searchParams.set('google_sheets', sheetsResult);
  }
  return destination;
}

export function isProductionAuthenticationUrl(url: URL): boolean {
  if (!isProductionWorkspaceUrl(url)) return false;
  const root = new URL(productionWorkspaceRoot);
  return [
    root.pathname,
    root.pathname + 'index.html',
    new URL('login/', root).pathname,
    new URL('login/index.html', root).pathname,
    new URL('signup/', root).pathname,
    new URL('signup/index.html', root).pathname,
  ].includes(url.pathname);
}

/** Use clean, first-party authentication routes on the production origin only. */
export function productionAuthenticationDestination(url: URL): URL | null {
  if (!isProductionWorkspaceUrl(url) || url.searchParams.get('workspace') === 'legacy') return null;
  const destination = new URL('login/', productionWorkspaceRoot);
  destination.search = url.search;
  const hash = new URLSearchParams(url.hash.slice(1));
  if (url.searchParams.get('type') === 'recovery' || hash.get('type') === 'recovery') {
    destination.searchParams.set('page', 'reset');
  } else {
    destination.searchParams.delete('page');
  }
  destination.hash = url.hash;
  return destination;
}
