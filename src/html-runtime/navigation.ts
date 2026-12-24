import { HTML_RUNTIME_ROUTES, type HtmlRuntimeRoute, isHtmlRuntimeRoute } from './contracts';

const RETURN_ROUTE_KEY = 'spenddesk_html_runtime_return_route_v1';

const HTML_RUNTIME_PATHS: Record<HtmlRuntimeRoute, string> = {
  foundation: './html-runtime.html',
  dashboard: './dashboard.html',
  records: './records.html',
  analytics: './analytics.html',
  lending: './lending.html',
  settings: './settings.html',
  integrations: './integrations.html',
  authentication: './authentication.html',
};

/** Native screen URLs are centralized here so adapters never guess a Vite
 * output filename. New MPA entries must be added alongside their route. */
export const htmlRuntimePath = (route: HtmlRuntimeRoute): string => HTML_RUNTIME_PATHS[route];

/** Do not trust a value carried through OAuth or a cross-page redirect. */
export const safeHtmlRuntimeRoute = (candidate: string | null | undefined): HtmlRuntimeRoute => {
  const route = candidate?.replace(/^\.\//, '').replace(/\.html$/, '');
  return isHtmlRuntimeRoute(route) ? route : 'foundation';
};

export const readHtmlRuntimeReturnRoute = (): HtmlRuntimeRoute => {
  try {
    return safeHtmlRuntimeRoute(sessionStorage.getItem(RETURN_ROUTE_KEY));
  } catch {
    return 'foundation';
  }
};

export const rememberHtmlRuntimeReturnRoute = (route: HtmlRuntimeRoute): void => {
  if (!HTML_RUNTIME_ROUTES.includes(route)) return;
  try {
    sessionStorage.setItem(RETURN_ROUTE_KEY, route);
  } catch {
    // A private or storage-restricted browser still has a safe foundation route.
  }
};
