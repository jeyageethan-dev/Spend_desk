import { QA_ORIGIN } from '../spenddesk-qa-integrations/shared/qaGoogleOAuth.ts';
// V2.09.5: QA-only bridge. Never receives a spreadsheet ID, Google token or write request.
const QA_ID = '936f0933-b7af-4824-a12e-c2f8bfac7d79';
const origins = new Set([
  'https://spenddesk-staging-git-development-jeyageethan.vercel.app',
  'https://spenddesk-staging.vercel.app','https://spenddesk-staging-l4akdy9f3-jeyageethan.vercel.app','https://spenddesk-staging-git-qa-native-backend-veri-a87681-jeyageethan.vercel.app',
  'https://spenddesk-staging-jeyageethan.vercel.app',
  'http://localhost:3000',
]);
Deno.serve(async (req: Request) => {
  const origin = req.headers.get('origin') || '';
  const headers = {
    'Access-Control-Allow-Origin': origins.has(origin) ? origin : '',
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
    'Cache-Control': 'no-store',
    'Content-Type': 'application/json',
  };
  const reply = (body: Record<string, unknown>, status = 200) => new Response(JSON.stringify(body), {status, headers});
  if (!origins.has(origin)) return reply({error:'origin_not_allowed'},403);
  if (req.method === 'OPTIONS') return new Response(null,{status:204,headers});
  if (req.method !== 'POST') return reply({error:'method_not_allowed'},405);
  const authorization = req.headers.get('authorization');
  if (!authorization?.startsWith('Bearer ')) return reply({error:'unauthorized'},401);
  const base = Deno.env.get('SUPABASE_URL')?.replace(/\/$/,'');
  const key = Deno.env.get('SUPABASE_ANON_KEY');
  if (!base || !key) return reply({error:'server_not_configured'},503);
  try {
    const auth = await fetch(base+'/auth/v1/user',{headers:{authorization,apikey:key},redirect:'error'});
    if (!auth.ok) return reply({error:'unauthorized'},401);
    const user = await auth.json();
    if (user.id !== QA_ID || user.email?.toLowerCase() !== 'spenddesk.qa@example.com') return reply({error:'qa_only'},403);
    const body = await req.json().catch(()=>null);
    if (!body || !['status','start'].includes(body.action)) return reply({error:'invalid_action'},400);
    const endpoint = origin === QA_ORIGIN && body.action === 'start'
      ? 'spenddesk-qa-google-oauth'
      : 'google-sheets-oauth';
    const upstream = await fetch(base+'/functions/v1/'+endpoint,{method:'POST',headers:{authorization,apikey:key,'Content-Type':'application/json'},body:JSON.stringify({action:body.action,returnOrigin:origin}),redirect:'error'});
    if (!upstream.ok) return reply({error:'sheets_oauth_unavailable'},502);
    const data = await upstream.json();
    if (body.action === 'status') {
      if (!['connected','disconnected','reconnect_required'].includes(data.status)) return reply({error:'invalid_status'},502);
      return reply({status:data.status,connected:data.status==='connected'});
    }
    if (typeof data.authorizationUrl !== 'string') return reply({error:'invalid_authorization_url'},502);
    const url = new URL(data.authorizationUrl);
    if (url.origin !== 'https://accounts.google.com' || url.pathname !== '/o/oauth2/v2/auth' || url.username || url.password) return reply({error:'invalid_authorization_url'},502);
    return reply({authorizationUrl:url.href});
  } catch { return reply({error:'sheets_connection_unavailable'},502); }
});
