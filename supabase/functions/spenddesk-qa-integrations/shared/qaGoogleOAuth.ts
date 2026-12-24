export const QA_ORIGIN = 'https://spenddesk-staging-git-qa-native-backend-veri-a87681-jeyageethan.vercel.app';
export const QA_ID = '936f0933-b7af-4824-a12e-c2f8bfac7d79';
export const QA_EMAIL = 'spenddesk.qa@example.com';

export const qaOAuthReturnOrigin = (origin: unknown, user: { id: string; email?: string }) =>
  origin === QA_ORIGIN && user.id === QA_ID && user.email?.toLowerCase() === QA_EMAIL ? QA_ORIGIN : undefined;

export function googleOAuthReturnUrl(origin: unknown, defaultOrigin: string, userId: string, status: string) {
  if (origin === QA_ORIGIN && userId === QA_ID) {
    const target = new URL('/native-shell-preview.html', QA_ORIGIN);
    target.search = new URLSearchParams({ stage: 'auth', draft: '1', route: 'integrations', google_sheets: status }).toString();
    return target.href;
  }
  const target = new URL(defaultOrigin + '/');
  target.searchParams.set('google_sheets', status);
  return target.href;
}

export function googleTokenExchangeFailure(ok: boolean | undefined, value: unknown, requiredScopes: readonly string[]): string | null {
  if (ok === undefined) return 'network_error';
  const response = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  if (!ok) {
    const error = response.error;
    switch (error) {
      case 'invalid_client':
      case 'invalid_grant':
      case 'invalid_request':
      case 'unauthorized_client':
      case 'temporarily_unavailable':
        return error;
      default:
        return 'provider_rejected';
    }
  }
  if (typeof response.refresh_token !== 'string' || !response.refresh_token) return 'refresh_token_missing';
  if (typeof response.scope === 'string') {
    const granted = new Set(response.scope.split(/\s+/));
    if (!requiredScopes.every(scope => granted.has(scope))) return 'required_scope_missing';
  }
  return null;
}
