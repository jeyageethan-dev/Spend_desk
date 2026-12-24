type GoogleTokenResult =
  | { token: string }
  | { error: 'reconnect_required' | 'token_unavailable' };

export async function readGoogleTokenRefresh(response: Response): Promise<GoogleTokenResult> {
  const payload = await response.json().catch(() => null);
  if (response.ok && typeof payload?.access_token === 'string' && payload.access_token.trim()) {
    return { token: payload.access_token };
  }
  if (response.status === 400 && payload?.error === 'invalid_grant') {
    return { error: 'reconnect_required' };
  }
  return { error: 'token_unavailable' };
}
