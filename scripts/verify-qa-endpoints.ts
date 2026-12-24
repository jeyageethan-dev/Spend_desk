// Read-only smoke checks against the deployed QA functions. No credentials,
// ledger writes, Google requests or Telegram delivery are involved.
const root='https://nlomzcogrzaejbwnhmjx.supabase.co/functions/v1/';
const good=['https://spenddesk-staging-l4akdy9f3-jeyageethan.vercel.app','https://spenddesk-staging-git-qa-native-backend-veri-a87681-jeyageethan.vercel.app'];
const bad='https://untrusted.example.invalid';
let passed=0;
for (const slug of ['spenddesk-qa-integrations','spenddesk-qa-sheets-connect']) {
  for (const origin of [...good,bad]) {
    const res=await fetch(root+slug,{method:'OPTIONS',headers:{Origin:origin,'Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'authorization,apikey,content-type,x-client-info'},signal:AbortSignal.timeout(15000)});
    const allowed=res.headers.get('access-control-allow-origin');
    if(origin===bad ? (res.ok||allowed===origin||allowed==='*') : (!res.ok||allowed!==origin)) throw Error(slug+' origin check failed: '+origin+' '+res.status);
    console.log('PASS '+slug+' '+(origin===bad?'rejects unknown origin':'allows exact preview origin'));passed++;
  }
  const res=await fetch(root+slug,{method:'POST',headers:{Origin:good[0],'Content-Type':'application/json'},body:JSON.stringify({action:'status'}),signal:AbortSignal.timeout(15000)});
  if(![401,403].includes(res.status))throw Error(slug+' unauthorized request not rejected: '+res.status);
  console.log('PASS '+slug+' rejects missing authentication');passed++;
}
// The staged candidate must reject unknown origins and unauthenticated writes.
const candidate='spenddesk-workspace-candidate';
const blocked=await fetch(root+candidate,{method:'OPTIONS',headers:{Origin:bad,'Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'authorization,apikey,content-type'},signal:AbortSignal.timeout(15000)});
if(blocked.ok||blocked.headers.get('access-control-allow-origin')===bad||blocked.headers.get('access-control-allow-origin')==='*')throw Error('Candidate accepted unknown origin');
console.log('PASS '+candidate+' rejects unknown origin');passed++;
const missingAuth=await fetch(root+candidate,{method:'POST',headers:{Origin:good[1],'Content-Type':'application/json'},body:JSON.stringify({action:'capabilities'}),signal:AbortSignal.timeout(15000)});
if(![401,403,503].includes(missingAuth.status))throw Error('Candidate unauthenticated request not rejected: '+missingAuth.status);
console.log('PASS '+candidate+' blocks unauthenticated capability request');passed++;
// B1: the live v8 settings endpoint must reject unauthenticated writes.
for(const patch of [{dateFormat:'MM/DD/YYYY'},{avatar:null}]){
  const result=await fetch(root+'spenddesk-qa-integrations',{method:'POST',headers:{Origin:good[1],'Content-Type':'application/json'},body:JSON.stringify({action:'settings',expectedHash:'synthetic-invalid-hash',patch}),signal:AbortSignal.timeout(15000)});
  if(![401,403].includes(result.status))throw Error('QA settings write accepted without authentication: '+result.status);
  console.log('PASS QA settings rejects unauthenticated '+Object.keys(patch)[0]+' write');passed++;
}
const tgPrefUnauthorized=await fetch(root+'spenddesk-qa-integrations',{method:'POST',headers:{Origin:good[1],'Content-Type':'application/json'},body:JSON.stringify({action:'telegram_preferences',patch:{amounts:true}}),signal:AbortSignal.timeout(15000)});
if(![401,403].includes(tgPrefUnauthorized.status))throw Error('Unauthenticated Telegram preference accepted');
console.log('PASS QA Telegram preferences reject unauthenticated amount opt-in');passed++;
for(const action of ['telegram_phase2_preferences','sheets_attachment','sheets_rename','sheets_retry','drive_download','google_account']){
  const res=await fetch(root+'spenddesk-qa-integrations',{method:'POST',headers:{Origin:good[1],'Content-Type':'application/json'},body:JSON.stringify({action}),signal:AbortSignal.timeout(15000)});
  if(![401,403].includes(res.status))throw Error('QA Phase 2 action accepted without authentication: '+action);
  console.log('PASS QA Phase 2 requires authentication for '+action);passed++;
}
const sheetsApi = await fetch(root+'google-sheets-api',{
  method:'POST',
  headers:{'Content-Type':'application/json'},
  body:JSON.stringify({}),
  signal:AbortSignal.timeout(15000),
});
if(sheetsApi.status!==401)throw Error('Sheets API did not require authentication: '+sheetsApi.status);
console.log('PASS production Sheets API rejects missing authentication');passed++;

const managedSheets = 'spenddesk-managed-sheets';
const managedOrigin = await fetch(root+managedSheets,{
  method:'OPTIONS',
  headers:{Origin:bad,'Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'authorization,apikey,content-type'},
  signal:AbortSignal.timeout(15000),
});
if(managedOrigin.ok||[bad,'*'].includes(managedOrigin.headers.get('access-control-allow-origin')??'')){
  throw Error('Managed Sheets accepted an untrusted origin');
}
console.log('PASS managed Sheets rejects unknown origins');passed++;
const managedAnonymous = await fetch(root+managedSheets,{
  method:'POST',
  headers:{Origin:good[1],'Content-Type':'application/json'},
  body:JSON.stringify({action:'status'}),
  signal:AbortSignal.timeout(15000),
});
if(![401,403].includes(managedAnonymous.status)){
  throw Error('Managed Sheets did not reject the unauthenticated request: '+managedAnonymous.status);
}
console.log('PASS managed Sheets rejects missing authentication');passed++;
console.log('All '+passed+' live endpoint security checks passed.');

export {};
