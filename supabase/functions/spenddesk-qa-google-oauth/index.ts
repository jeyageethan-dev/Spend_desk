// Disposable QA OAuth connection. The production OAuth function is independent.
import { corsHeaders, decryptSecret, encryptSecret, getQAGoogleConfig, json, randomUrlToken, sha256, verifiedUser, withSecureDatabase } from '../spenddesk-qa-integrations/shared/googleSheetsSecure.ts';
import { googleOAuthReturnUrl, googleTokenExchangeFailure, QA_EMAIL, QA_ID, QA_ORIGIN, qaOAuthReturnOrigin } from '../spenddesk-qa-integrations/shared/qaGoogleOAuth.ts';

const scopes = ['https://www.googleapis.com/auth/spreadsheets', 'https://www.googleapis.com/auth/drive.file'];
const path = '/functions/v1/spenddesk-qa-google-oauth/callback';
const reply = (status: string, code = 200) => json({ status }, code);
const sendBack = (status: string) => Response.redirect(googleOAuthReturnUrl(QA_ORIGIN, QA_ORIGIN, QA_ID, status), 302);

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });
  const config = getQAGoogleConfig();
  if (!config) return json({ error: 'qa_oauth_not_configured' }, 503);
  const url = new URL(request.url);
  const redirectUri = config.supabaseUrl.replace(/\/$/, '') + path;

  if (url.pathname.endsWith('/callback') && request.method === 'GET') {
    const state = url.searchParams.get('state');
    const code = url.searchParams.get('code');
    const cancelled = url.searchParams.has('error');
    if (!state || (!code && !cancelled)) return reply('invalid_authorization_response', 400);

    try {
      const stored = await withSecureDatabase(config, async database => {
        const result = await database.queryObject<{ pkce_verifier_ciphertext: string; pkce_verifier_iv: string }>`
          update private.google_sheets_oauth_states
          set used_at = now()
          where state_hash = ${await sha256(state)} and user_id = ${QA_ID}
            and redirect_origin = ${QA_ORIGIN} and used_at is null and expires_at > now()
          returning pkce_verifier_ciphertext, pkce_verifier_iv`;
        return result.rows[0];
      });
      if (!stored) return reply('qa_authorization_expired', 400);
      if (cancelled) return sendBack('cancelled');

      const verifier = await decryptSecret(stored.pkce_verifier_ciphertext, stored.pkce_verifier_iv, config.tokenKey);
      const form = new URLSearchParams({
        code: code!, client_id: config.clientId, client_secret: config.clientSecret,
        redirect_uri: redirectUri, grant_type: 'authorization_code', code_verifier: verifier,
      });
      const exchange = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: form, redirect: 'error', signal: AbortSignal.timeout(15_000),
      }).catch(() => null);
      const result = await exchange?.json().catch(() => ({}));
      const failure = googleTokenExchangeFailure(exchange?.ok, result, scopes);
      if (failure) {
        console.warn(`spenddesk_qa_google_oauth:${failure}`);
        return sendBack('reconnect_required');
      }

      const encrypted = await encryptSecret(result.refresh_token, config.tokenKey);
      const granted = typeof result.scope === 'string' ? result.scope.split(/\s+/).filter(Boolean) : scopes;
      await withSecureDatabase(config, async database => {
        await database.queryObject`
          insert into private.google_sheets_connections
            (user_id, refresh_token_ciphertext, refresh_token_iv, encryption_key_version, granted_scopes, status, connected_at, updated_at, revoked_at)
          values (${QA_ID}, ${encrypted.ciphertext}, ${encrypted.iv}, 1, ${granted}, 'connected', now(), now(), null)
          on conflict (user_id) do update set refresh_token_ciphertext = excluded.refresh_token_ciphertext,
            refresh_token_iv = excluded.refresh_token_iv, encryption_key_version = 1,
            granted_scopes = excluded.granted_scopes, status = 'connected', updated_at = now(), revoked_at = null`;
      });
      return sendBack('connected');
    } catch {
      console.warn('spenddesk_qa_google_oauth:callback_unconfirmed');
      return sendBack('error');
    }
  }

  if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  const user = await verifiedUser(request, config);
  if (!user || user.id !== QA_ID || user.email?.toLowerCase() !== QA_EMAIL || !user.email_confirmed_at || user.is_anonymous) {
    return json({ error: 'qa_only' }, 403);
  }
  const body = await request.json().catch(() => null);
  if (body?.action !== 'start' || !qaOAuthReturnOrigin(body.returnOrigin, user)) {
    return json({ error: 'invalid_qa_request' }, 400);
  }

  const state = randomUrlToken();
  const verifier = randomUrlToken(48);
  try {
    const sealed = await encryptSecret(verifier, config.tokenKey);
    await withSecureDatabase(config, async database => {
      await database.queryObject`
        insert into private.google_sheets_oauth_states
          (user_id, state_hash, pkce_verifier_ciphertext, pkce_verifier_iv, encryption_key_version, redirect_origin, expires_at)
        values (${QA_ID}, ${await sha256(state)}, ${sealed.ciphertext}, ${sealed.iv}, 1, ${QA_ORIGIN}, now() + interval '10 minutes')`;
    });
  } catch {
    return json({ error: 'authorization_unavailable' }, 503);
  }

  const google = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  google.search = new URLSearchParams({
    client_id: config.clientId, redirect_uri: redirectUri, response_type: 'code', scope: scopes.join(' '),
    access_type: 'offline', include_granted_scopes: 'false', prompt: 'select_account consent', state,
    code_challenge: await sha256(verifier), code_challenge_method: 'S256',
  }).toString();
  return json({ authorizationUrl: google.href });
});
