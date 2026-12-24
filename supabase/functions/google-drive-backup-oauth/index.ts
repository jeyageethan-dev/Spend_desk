import { adminClient, config, corsHeaders, decryptSecret, encryptSecret, json, privateDb, randomUrlToken, sha256, verifiedUser } from '../_shared/googleDriveBackupSecure.ts';

const callbackPath = '/functions/v1/google-drive-backup-oauth/callback';
const driveScope = 'https://www.googleapis.com/auth/drive.file';

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  const settings = config(); if (!settings) return json({ error: 'server_not_configured' }, 503);
  const db = adminClient(settings); const secure = privateDb(db); const url = new URL(request.url);
  // OAuth codes must return to the server-side Edge Function, not the static
  // application origin. APP_ORIGIN is used only after a verified callback.
  const callback = `${settings.supabaseUrl.replace(/\/$/, '')}${callbackPath}`;
  if (url.pathname.endsWith('/callback')) {
    const state = url.searchParams.get('state'); const code = url.searchParams.get('code');
    if (!state || !code) return new Response('Invalid authorization response.', { status: 400 });
    const { data: attempt } = await secure.from('google_drive_backup_oauth_states').select('*').eq('state_hash', await sha256(state)).is('used_at', null).gt('expires_at', new Date().toISOString()).maybeSingle();
    if (!attempt) return new Response('Authorization request expired or invalid.', { status: 400 });
    await secure.from('google_drive_backup_oauth_states').update({ used_at: new Date().toISOString() }).eq('id', attempt.id);
    try {
      const verifier = await decryptSecret(attempt.pkce_verifier_ciphertext, attempt.pkce_verifier_iv, settings.tokenKey);
      const body = new URLSearchParams({ code, client_id: settings.clientId, client_secret: settings.clientSecret, redirect_uri: callback, grant_type: 'authorization_code', code_verifier: verifier });
      const response = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body }); const tokens = await response.json().catch(() => ({}));
      if (!response.ok || typeof tokens.refresh_token !== 'string') return Response.redirect(`${settings.appOrigin}/?drive_backup=reconnect_required`, 302);
      const encrypted = await encryptSecret(tokens.refresh_token, settings.tokenKey);
      await secure.from('google_drive_backup_connections').upsert({ user_id: attempt.user_id, refresh_token_ciphertext: encrypted.ciphertext, refresh_token_iv: encrypted.iv, encryption_key_version: 1, status: 'connected', updated_at: new Date().toISOString(), revoked_at: null });
      return Response.redirect(`${settings.appOrigin}/?drive_backup=connected`, 302);
    } catch { return Response.redirect(`${settings.appOrigin}/?drive_backup=error`, 302); }
  }
  if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  const user = await verifiedUser(request, settings); if (!user) return json({ error: 'unauthorized' }, 401);
  const payload = await request.json().catch(() => ({}));
  if (payload.action === 'status') { const { data } = await secure.from('google_drive_backup_connections').select('status, connected_at').eq('user_id', user.id).maybeSingle(); return json({ connected: data?.status === 'connected', status: data?.status || 'disconnected', connectedAt: data?.connected_at || null }); }
  if (payload.action === 'disconnect') { await secure.from('google_drive_backup_connections').delete().eq('user_id', user.id); return json({ disconnected: true }); }
  if (payload.action !== 'start') return json({ error: 'invalid_action' }, 400);
  const state = randomUrlToken(); const verifier = randomUrlToken(48); const encrypted = await encryptSecret(verifier, settings.tokenKey);
  await secure.from('google_drive_backup_oauth_states').delete().eq('user_id', user.id).lt('expires_at', new Date().toISOString());
  const { error } = await secure.from('google_drive_backup_oauth_states').insert({ user_id: user.id, state_hash: await sha256(state), pkce_verifier_ciphertext: encrypted.ciphertext, pkce_verifier_iv: encrypted.iv, expires_at: new Date(Date.now() + 600000).toISOString() });
  if (error) return json({ error: 'authorization_unavailable' }, 503);
  const authorizationUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  authorizationUrl.search = new URLSearchParams({ client_id: settings.clientId, redirect_uri: callback, response_type: 'code', scope: driveScope, access_type: 'offline', prompt: 'consent', state, code_challenge: await sha256(verifier), code_challenge_method: 'S256' }).toString();
  return json({ authorizationUrl: authorizationUrl.toString() });
});
