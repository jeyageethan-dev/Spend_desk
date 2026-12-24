const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),ts=require('typescript');
let count=0; const check=async(name,fn)=>{await fn();count++;console.log('PASS',name)};
const compile=(path,requires,fetch)=>{let handler;const code=ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;vm.runInNewContext(code,{exports:{},require:requires,Deno:{serve:fn=>handler=fn,env:{get:()=> 'test-config'}},Request,Response,Headers,TextEncoder,TextDecoder,crypto,fetch,console});return handler;};
(async()=>{
let link=null,linkError=null,user={id:'qa-a'},sent=[];
const telegram=compile('supabase/functions/telegram-alert/index.ts',()=>({createClient:()=>({auth:{getUser:async()=>({data:{user},error:null})},from:t=>{assert.equal(t,'telegram_links');return{select:()=>({eq:(k,v)=>{assert.equal(k,'user_id');assert.equal(v,'qa-a');return{maybeSingle:async()=>({data:link,error:linkError})}}})}}})}),async(url,opts)=>{sent.push(JSON.parse(opts.body));return new Response(JSON.stringify({ok:true}),{status:200});});
const request=()=>new Request('https://qa.example.test/',{method:'POST',headers:{Authorization:'Bearer mock','Content-Type':'application/json'},body:JSON.stringify({chatId:'999999',message:'test'})});
await check('unlinked user cannot target arbitrary chat',async()=>{assert.equal((await telegram(request())).status,400);assert.equal(sent.length,0)});
await check('lookup failure does not send',async()=>{linkError={message:'network'};assert.equal((await telegram(request())).status,503);assert.equal(sent.length,0);linkError=null});
await check('paused verified link suppresses delivery',async()=>{link={chat_id:'123456',alerts_enabled:false};assert.equal((await (await telegram(request())).json()).suppressed,true);assert.equal(sent.length,0)});
await check('linked user only sends to server-owned destination',async()=>{link.alerts_enabled=true;assert.equal((await telegram(request())).status,200);assert.equal(sent.length,1);assert.equal(sent[0].chat_id,'123456')});
await check('missing identity does not send',async()=>{user=null;assert.equal((await telegram(request())).status,401);assert.equal(sent.length,1)});
let calls=0;const drive=compile('supabase/functions/google-drive-backups/index.ts',()=>({config:()=>({}),adminClient:()=>({from:()=>{calls++;throw Error('unexpected write')}}),privateDb:()=>({from:()=>{calls++;throw Error('unexpected write')}}),verifiedUser:async()=>({id:'qa-a'}),json:(b,s=200)=>new Response(JSON.stringify(b),{status:s}),corsHeaders:{}}),async()=>{calls++;throw Error('unexpected fetch')});
await check('Drive restore fails closed without database writes',async()=>{const req=new Request('https://qa.example.test/',{method:'POST',body:JSON.stringify({action:'restore',confirmation:'RESTORE',restoreRequestId:'mock'})});const res=await drive(req);assert.equal(res.status,503);assert.equal((await res.json()).error,'restore_not_enabled');assert.equal(calls,0)});
console.log(`${count} release gate checks passed`);
})().catch(e=>{console.error(e);process.exitCode=1});
