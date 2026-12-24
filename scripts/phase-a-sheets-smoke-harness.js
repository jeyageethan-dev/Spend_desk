/*
 * Phase A authenticated smoke harness — run only as a Chrome DevTools Snippet
 * while the page origin is https://jeyageethan-official.github.io/spend-desk/.
 *
 * This is intentionally not bundled, deployed, or imported by Spend Desk.
 * It retains dedicated test-user sessions only in this snippet's memory and
 * never logs, displays, exports, or stores passwords, JWTs, OAuth codes,
 * refresh tokens, or Google API response bodies.
 */
(() => {
  const supabaseUrl = 'https://nlomzcogrzaejbwnhmjx.supabase.co';
  const anonKey = 'sb_publishable_uuEEz0Pmx_1t9Z7_VHHJeQ_vgF5LHm2';
  const expectedOrigin = 'https://jeyageethan-official.github.io';
  const expectedPath = '/spend-desk/';
  let userOne = null;
  let userTwo = null;
  let disposableSpreadsheetId = null;
  let pollTimer = null;

  if (location.origin !== expectedOrigin || !location.pathname.startsWith(expectedPath)) {
    alert('Open the production Spend Desk page before running this dedicated-test-user harness.');
    return;
  }

  const root = document.createElement('section');
  root.id = 'spenddesk-phase-a-smoke-harness';
  root.style.cssText = 'position:fixed;z-index:2147483647;right:16px;bottom:16px;width:min(440px,calc(100vw - 32px));max-height:85vh;overflow:auto;padding:16px;border-radius:14px;background:#0f172a;color:#f8fafc;font:13px system-ui;box-shadow:0 20px 60px #0008';
  root.innerHTML = `
    <div style="display:flex;justify-content:space-between;gap:12px;align-items:center"><strong>Spend Desk · Phase A test-only harness</strong><button data-action="close">Close</button></div>
    <p style="color:#cbd5e1">Dedicated test accounts only. Sessions remain in memory and are never shown or stored.</p>
    <label>Test User 1 email <input data-field="u1-email" type="email" autocomplete="username"></label>
    <label>Test User 1 password <input data-field="u1-password" type="password" autocomplete="current-password"></label>
    <button data-action="sign-in-1">Sign in Test User 1</button>
    <hr>
    <label>Test User 2 email <input data-field="u2-email" type="email" autocomplete="username"></label>
    <label>Test User 2 password <input data-field="u2-password" type="password" autocomplete="current-password"></label>
    <button data-action="sign-in-2">Sign in Test User 2</button>
    <hr>
    <button data-action="connect">1. Connect Test User 1 to Google Sheets</button>
    <button data-action="refresh">2. Verify server-side token refresh</button>
    <button data-action="sheet">3. Create and read a disposable spreadsheet</button>
    <button data-action="isolation">4. Verify Test User 2 isolation</button>
    <button data-action="disconnect">5. Disconnect Test User 1</button>
    <button data-action="reconnect">6. Reconnect Test User 1</button>
    <pre data-field="result" style="white-space:pre-wrap;background:#020617;padding:10px;border-radius:8px;min-height:90px"></pre>
  `;
  document.body.append(root);
  root.querySelectorAll('input,button').forEach((element) => {
    element.style.cssText = 'display:block;width:100%;box-sizing:border-box;margin:7px 0;padding:8px;border-radius:7px;border:1px solid #475569;background:#fff;color:#0f172a';
  });
  root.querySelector('[data-action="close"]').style.width = 'auto';

  const result = root.querySelector('[data-field="result"]');
  const field = (name) => root.querySelector(`[data-field="${name}"]`);
  const report = (name, status, detail = '') => { result.textContent += `${new Date().toLocaleTimeString()} ${name}: ${status}${detail ? ` — ${detail}` : ''}\n`; };
  const requireUser = (user, label) => { if (!user) throw new Error(`${label} must sign in first.`); return user; };

  const signIn = async (email, password) => {
    if (!email || !password) throw new Error('Enter the dedicated test-user email and password in this local harness.');
    const response = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: { apikey: anonKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok || typeof body.access_token !== 'string') throw new Error('Dedicated test-user sign-in failed.');
    return { accessToken: body.access_token };
  };

  const invoke = async (user, functionName, payload) => {
    const response = await fetch(`${supabaseUrl}/functions/v1/${functionName}`, {
      method: 'POST',
      headers: { apikey: anonKey, Authorization: `Bearer ${requireUser(user, 'Test user').accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw Object.assign(new Error(typeof body.error === 'string' ? body.error : 'Function request failed.'), { status: response.status, code: body.error });
    return body;
  };

  const connected = async () => invoke(userOne, 'google-sheets-oauth', { action: 'status' });
  const startConnect = async () => {
    const started = await invoke(userOne, 'google-sheets-oauth', { action: 'start' });
    if (!/^https:\/\/accounts\.google\.com\//.test(started.authorizationUrl || '')) throw new Error('OAuth start did not return Google authorization URL.');
    const popup = window.open(started.authorizationUrl, 'spenddesk-phase-a-google-oauth', 'popup,width=560,height=720');
    if (!popup) throw new Error('Allow the Google authorization popup, then retry.');
    if (pollTimer) clearInterval(pollTimer);
    pollTimer = setInterval(async () => {
      try {
        const status = await connected();
        if (status.connected) { clearInterval(pollTimer); pollTimer = null; report('OAuth connect', 'PASS', 'server-side connection stored; no credential displayed'); }
      } catch { /* Keep polling without exposing transient details. */ }
    }, 3000);
    const closedPopupTimer = setInterval(async () => {
      if (!popup.closed) return;
      clearInterval(closedPopupTimer);
      if (!pollTimer) return;
      clearInterval(pollTimer); pollTimer = null;
      try {
        const status = await connected();
        if (status.connected) report('OAuth connect', 'PASS', 'server-side connection stored; no credential displayed');
        else report('OAuth connect', 'FAIL', 'callback ended without a server-side connection; inspect redacted callback stage logs.');
      } catch { report('OAuth connect', 'FAIL', 'callback ended and connection status could not be verified.'); }
    }, 1000);
    report('OAuth connect', 'WAITING', 'complete Google consent in the popup using Test User 1');
  };

  root.addEventListener('click', async (event) => {
    const action = event.target?.dataset?.action;
    if (!action) return;
    try {
      if (action === 'close') { if (pollTimer) clearInterval(pollTimer); root.remove(); return; }
      if (action === 'sign-in-1') { userOne = await signIn(field('u1-email').value, field('u1-password').value); field('u1-password').value = ''; report('Test User 1 sign-in', 'PASS'); }
      if (action === 'sign-in-2') { userTwo = await signIn(field('u2-email').value, field('u2-password').value); field('u2-password').value = ''; report('Test User 2 sign-in', 'PASS'); }
      if (action === 'connect' || action === 'reconnect') { requireUser(userOne, 'Test User 1'); await startConnect(); }
      if (action === 'refresh') {
        await invoke(userOne, 'google-sheets-api', { url: 'https://www.googleapis.com/oauth2/v3/userinfo', method: 'GET' });
        report('Server-side token refresh', 'PASS', 'Google response body intentionally suppressed');
      }
      if (action === 'sheet') {
        const created = await invoke(userOne, 'google-sheets-api', { url: 'https://sheets.googleapis.com/v4/spreadsheets', method: 'POST', body: JSON.stringify({ properties: { title: `SpendDesk Phase A disposable ${Date.now()}` } }) });
        const parsed = JSON.parse(created.body || '{}');
        if (typeof parsed.spreadsheetId !== 'string') throw new Error('Disposable spreadsheet was not created.');
        disposableSpreadsheetId = parsed.spreadsheetId;
        await invoke(userOne, 'google-sheets-api', { url: `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(disposableSpreadsheetId)}?fields=properties.title`, method: 'GET' });
        report('Disposable spreadsheet create/read', 'PASS', 'identifier and Google response body intentionally suppressed');
      }
      if (action === 'isolation') {
        requireUser(userTwo, 'Test User 2');
        const secondStatus = await invoke(userTwo, 'google-sheets-oauth', { action: 'status' });
        if (secondStatus.connected) throw new Error('Test User 2 unexpectedly has a connection; reset this dedicated test account before isolation testing.');
        try { await invoke(userTwo, 'google-sheets-api', { url: 'https://www.googleapis.com/oauth2/v3/userinfo', method: 'GET' }); throw new Error('Unexpected cross-user Sheets access.'); }
        catch (error) { if (error?.code !== 'reconnect_required') throw error; }
        report('Cross-user token isolation', 'PASS', 'Test User 2 could not use Test User 1 connection');
      }
      if (action === 'disconnect') {
        requireUser(userOne, 'Test User 1');
        if (!window.confirm('Disconnect Google Sheets for Test User 1 only? This deletes only that dedicated test connection.')) return;
        await invoke(userOne, 'google-sheets-oauth', { action: 'disconnect' });
        const status = await connected();
        if (status.connected) throw new Error('Dedicated test connection still appears connected.');
        report('Disconnect', 'PASS', 'Test User 1 only');
      }
    } catch (error) {
      report(action, 'FAIL', error instanceof Error ? error.message : 'Unexpected test-harness failure.');
    }
  });
})();
