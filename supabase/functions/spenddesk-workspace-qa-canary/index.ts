// Temporary one-account QA endpoint for the production candidate logic.
import { handleWorkspace, type WorkspaceStore } from '../spenddesk-workspace-candidate/core.ts';
const origins = new Set(['https://spenddesk-staging-git-qa-native-backend-veri-a87681-jeyageethan.vercel.app']);
Deno.serve(async req=>{
  const origin=req.headers.get('origin')||'';
  const allowed=origins.has(origin);
  const headers={'Access-Control-Allow-Origin':allowed?origin:'','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS','Vary':'Origin','Cache-Control':'no-store','Content-Type':'application/json'};
  const send=(status:number,body:unknown)=>new Response(JSON.stringify(body),{status,headers});
  if(!allowed)return send(403,{error:'origin_not_allowed'});
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
  if(req.method!=='POST')return send(405,{error:'method_not_allowed'});
  const authorization=req.headers.get('authorization');
  const base=Deno.env.get('SUPABASE_URL')?.replace(/\/$/,'');
  const key=Deno.env.get('SUPABASE_ANON_KEY');
  if(!authorization?.startsWith('Bearer '))return send(401,{error:'unauthorized'});
  const serviceKey=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if(!base||!key||!serviceKey)return send(503,{error:'server_not_configured'});
  const ah={authorization,apikey:key,'Content-Type':'application/json'};
  try{
    const auth=await fetch(base+'/auth/v1/user',{headers:ah,redirect:'error',signal:AbortSignal.timeout(10000)});
    if(!auth.ok)return send(401,{error:'unauthorized'});
    const user=await auth.json();
    if(typeof user.id!=='string'||!/^\w{8}-\w{4}-\w{4}-\w{4}-\w{12}$/.test(user.id)||typeof user.email!=='string'||!user.email_confirmed_at||user.is_anonymous===true)return send(403,{error:'verified_email_required'});
    if (user.id !== '936f0933-b7af-4824-a12e-c2f8bfac7d79' || user.email.toLowerCase() !== 'spenddesk.qa@example.com') return send(403, { error: 'qa_account_required' });
    // Read rollout status with the user's JWT and RLS. No enrollment is created here.
    const enrollment=await fetch(base+'/rest/v1/spenddesk_validated_accounts?select=user_id&user_id=eq.'+encodeURIComponent(user.id),{headers:ah,redirect:'error',signal:AbortSignal.timeout(10000)});
    if(!enrollment.ok)return send(503,{error:'release_unavailable'});
    const enrolled=await enrollment.json();
    if(!Array.isArray(enrolled)||enrolled.length!==1||enrolled[0]?.user_id!==user.id)return send(403,{error:'account_not_enrolled'});
    const raw=await req.text();
    if(new TextEncoder().encode(raw).length>4_200_000)return send(413,{error:'request_too_large'});
    let body;try{body=JSON.parse(raw);}catch{return send(400,{error:'invalid_request'});}
    const checkOwner=(id:string)=>{if(id!==user.id)throw Error('owner_mismatch');};
    const store:WorkspaceStore={
      async read(id){checkOwner(id);const r=await fetch(base+'/rest/v1/user_workspaces?select=workspace&user_id=eq.'+encodeURIComponent(id),{headers:ah,redirect:'error',signal:AbortSignal.timeout(15000)});
        if(!r.ok)throw Error('read_failed');const j=await r.json();if(!Array.isArray(j)||j.length>1)throw Error('invalid_read');return j[0]?.workspace??null;},
      async compareAndSave(id,expected,next){checkOwner(id);const r=await fetch(base+'/rest/v1/rpc/spenddesk_compare_save_validated',{method:'POST',headers:{authorization:'Bearer '+serviceKey,apikey:serviceKey,'Content-Type':'application/json'},body:JSON.stringify({p_user_id:id,p_email:user.email.trim().toLowerCase(),p_expected:expected,p_next:next}),redirect:'error',signal:AbortSignal.timeout(15000)});
        if(!r.ok)throw Error('save_unconfirmed');const result=await r.json();if(!['saved','already_saved','conflict'].includes(result))throw Error('save_unconfirmed');return result;}
    };
    const result=await handleWorkspace({id:user.id,email:user.email},body,store);
    return send(result.status,result.body);
  }catch{return send(503,{error:'request_unconfirmed'});}
});
