// Local deterministic harness: no Supabase calls or credentials beyond public client setup.
const fs=require('node:fs'),assert=require('node:assert/strict'),ts=require('typescript'),Module=require('node:module');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,f);
const storage=new Map();global.localStorage={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,String(v)),removeItem:k=>storage.delete(k)};
global.location={href:'https://example.com/spend-desk/authentication.html?stage=auth',search:'?stage=auth',replace:url=>{global.location.href=url;}};
const user={id:'user-a',email:'a@example.test',user_metadata:{full_name:'Test A'}};
const other={id:'user-b',email:'b@example.test',user_metadata:{}};
const tx={id:'tx-1',amount:1000,date:'2026-12-01',time:'12:00',type:'cash_added',paymentMethod:'Cash',category:'Salary',notes:'Salary',createdAt:1,salarySource:'Salary',salaryCashAmount:0};
const remote={version:1,owner:user.email,transactions:[tx],lendItems:[],categories:[],budgetConfig:{monthlyBudget:0,lowCashThreshold:0,dailySpendLimit:0,notifyOnLimit:false},profile:{name:'Test',email:user.email,avatar:null},currency:'LKR'};
let state, callback, clientOpts, unsubscribed=0, queries=[], signouts=[];
const reset=(options={})=>{state={session:{user},remote,...options};queries=[];unsubscribed=0;callback=null;};reset();
const fake={auth:{onAuthStateChange:cb=>{callback=cb;return{data:{subscription:{unsubscribe:()=>{unsubscribed++;}}}}},getSession:async()=>({data:{session:state.session},error:null}),getUser:async()=>({data:{user:state.session?.user??null},error:state.authError??null}),signOut:async opts=>{signouts.push(opts);return{error:null}}},from:table=>({select:cols=>({eq:(col,id)=>({maybeSingle:async()=>{queries.push({table,cols,col,id});if(state.switchDuringRead){state.session={user:other};callback('SIGNED_IN',state.session);}return{data:state.remote?{workspace:state.remote}:null,error:state.readError??null}}})})})};
const orig=Module._load;Module._load=function(name,parent,main){if(name==='@supabase/supabase-js')return{createClient:(_url,_key,opts)=>{clientOpts=opts;return fake;}};if(name==='../lib/supabase')return{isLocalIsolation:()=>false};if(name==='../lib/cloudWorkspace')return{fetchCloudWorkspace:()=>{throw Error('legacy cloud call');},subscribeToCloudWorkspace:()=>{throw Error('legacy subscription');},unsubscribeFromCloudWorkspace:()=>{}};return orig.call(this,name,parent,main);};
const {projectStageWorkspace,loadStageWorkspace,stageSignOut,stageUrl,isAuthStage}=require('../src/html-runtime/auth-stage.ts');
const {WorkspaceController}=require('../src/html-runtime/workspace-controller.ts');
const {HtmlRuntimeStore}=require('../src/html-runtime/store.ts');
const {createInitialHtmlRuntimeState}=require('../src/html-runtime/contracts.ts');
const {SettingsController}=require('../src/html-runtime/settings-controller.ts');
let passed=0;async function test(name,fn){await fn();console.log('PASS',name);passed++;}
(async()=>{
 await test('explicit staging route and GitHub Pages relative URL',()=>{assert.equal(isAuthStage(),true);assert.equal(stageUrl('shell').pathname,'/spend-desk/native-shell-preview.html');assert.equal(stageUrl('auth',true).search,'?stage=auth&page=reset');});
 await test('salary allocation is preserved in memory, no remote mutation',()=>{const original=JSON.stringify(remote);const result=projectStageWorkspace(user,remote);assert.equal(result.transactions[0].salaryCashAmount,0);assert.equal(JSON.stringify(remote),original);assert.equal(result.profile.email,user.email);});
 await test('reject owner mismatch and invalid workspace version',()=>{assert.throws(()=>projectStageWorkspace(other,remote));assert.throws(()=>projectStageWorkspace(user,{...remote,version:2}));});
 await test('empty workspace and legacy owner accepted without seeding',()=>{assert.equal(projectStageWorkspace(user,null).transactions.length,0);assert.equal(projectStageWorkspace(user,{...remote,owner:undefined}).transactions.length,1);});
 await test('deleted IDs do not reappear',()=>{assert.equal(projectStageWorkspace(user,{...remote,deletedTxIds:['tx-1']}).transactions.length,0);});
 await test('no session never reads workspace',async()=>{reset({session:null});assert.equal(await loadStageWorkspace(()=>{}),null);assert.equal(queries.length,0);});
 await test('verified account query and separate PKCE session',async()=>{reset();const result=await loadStageWorkspace(()=>{});assert.equal(result.user.id,user.id);assert.deepEqual(queries,[{table:'user_workspaces',cols:'workspace',col:'user_id',id:user.id}]);assert.equal(clientOpts.auth.storageKey,'spenddesk_v202_stage_auth');assert.equal(clientOpts.auth.flowType,'pkce');result.dispose();});
 await test('account switch during query discards snapshot',async()=>{reset({switchDuringRead:true});let invalid=0;assert.equal(await loadStageWorkspace(()=>invalid++),null);assert.equal(invalid,1);});
 await test('session loss after read invalidates mounted stage',async()=>{reset();let invalid=0;const result=await loadStageWorkspace(()=>invalid++);callback('SIGNED_OUT',null);assert.equal(invalid,1);result.dispose();});
 await test('read errors do not fall back to guest',async()=>{reset({readError:new Error('read failed')});await assert.rejects(loadStageWorkspace(()=>{}));});
 await test('read-only workspace prevents local writes, clears and settings changes',async()=>{storage.clear();const store=new HtmlRuntimeStore(createInitialHtmlRuntimeState('dashboard'));const w=new WorkspaceController(store);w.initializeReadOnly(user,projectStageWorkspace(user,remote),remote);assert.equal(w.getScope(),'stage:'+user.id);assert.equal(store.getState().identity.authStatus,'signed_in');assert.throws(()=>w.persistTransactions([]));assert.throws(()=>w.persistLendItems([]));assert.throws(()=>w.applyCloudWorkspace(remote));await assert.rejects(w.clearLocalData());await assert.rejects(w.initialize());await assert.rejects(w.hydrateCloudWorkspace());const s=new SettingsController(store,w);assert.throws(()=>s.updateProfile({name:'unsafe'}));assert.throws(()=>s.setCurrency('USD'));assert.equal(storage.size,0);});
 await test('sign out only this staged session',async()=>{await stageSignOut();assert.deepEqual(signouts,[{scope:'local'}]);assert.match(location.href,/authentication\.html\?stage=auth$/);});
 console.log(`${passed} auth staging checks passed`);
})().catch(e=>{console.error(e);process.exitCode=1;});
