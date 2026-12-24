import { dueLoanCount, phase2Message, reminderWindow, validBackupVersion, validManagedTitle } from './phase-2.ts';
import { adminClient, getConfig, getQAGoogleConfig, googleAccessToken, withSecureDatabase } from './shared/googleSheetsSecure.ts';
import { QA_ID, QA_EMAIL, QA_ORIGIN } from './shared/qaGoogleOAuth.ts';
import { isManagedSheetsPilotOrigin, managedSheetsPilotOwner, managedSheetsAction, managedSheetsEnrollmentMatches, managedSheetsOrigin, managedSheetsOwner } from './managed-sheets-access.ts';
import { buildSheetsPreview, MIRROR_TABS } from './mirror.ts';
import { planOwnedPremiumInstallation, PREMIUM_CATEGORY_CAPACITY } from './premium-install.ts';
import { PREMIUM_TEMPLATE_VERSION, PREMIUM_REQUEST_MAX_BYTES } from './premium-format.ts';
import { legacySheetId, planLegacySheetAdoption } from './legacy-sheet-adoption.ts';
import { assertPremiumOwnership, assertPremiumInstallAvailable } from './premium-ownership.ts';
import { planFullPremiumRefresh } from './premium-full-refresh.ts';
import { validateStageLedger } from './validation.ts';
import { applyCategoryChange } from './category-settings.ts';
import { validDateFormat, validProfileAvatar } from './profile-settings.ts';
import { validTelegramPreference, bankingMessages, type TelegramSnapshot } from './telegram-preferences.ts';
import { dashboardDailyWallet } from './premium-dashboard.ts';
import type { Transaction, LendItem } from './finance.ts';

const qaOrigins=new Set(['https://spenddesk-staging-git-development-jeyageethan.vercel.app','https://spenddesk-staging.vercel.app','https://spenddesk-staging-l4akdy9f3-jeyageethan.vercel.app','https://spenddesk-staging-git-qa-native-backend-veri-a87681-jeyageethan.vercel.app','https://spenddesk-staging-jeyageethan.vercel.app','http://localhost:3000']);
type Kind='sheets'|'drive'|'telegram';
type State={kind:Kind;resource_id:string|null;revision:string|null;state:'ready'|'busy'|'review';auto_enabled:boolean;confirmed_at?:Date|string|null;telegram_amounts?:boolean;telegram_language?:'English'|'தமிழ்';sheet_title?:string;sheet_attached?:boolean;reminder_enabled?:boolean;reminder_time?:string;reminder_zone?:string;backup_success?:boolean;backup_failure?:boolean;telegram_baseline?:TelegramSnapshot|null};
type BackupVersion={id:string;resource_id:string;ciphertext_hash:string|null;byte_count:number|null;automatic:boolean|null;created_at:string};
type Rows={transactions:Transaction[];lendItems:LendItem[]};
type Obj=Record<string,any>;
const canon=(v:any):string=>Array.isArray(v)?'['+v.map(canon).join(',')+']':v!==null&&typeof v==='object'?'{'+Object.keys(v).filter(k=>v[k]!==undefined).sort().map(k=>JSON.stringify(k)+':'+canon(v[k])).join(',')+'}':JSON.stringify(v)??'null';
const hash=async(v:any)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(canon(v)))),b=>b.toString(16).padStart(2,'0')).join('');
const same=(a:any,b:any)=>canon(a)===canon(b);
const premiumFields='spreadsheetId,developerMetadata,sheets(properties(sheetId,title,hidden,gridProperties),developerMetadata,charts(chartId,spec(basicChart(domains)),position),conditionalFormats)';
const reportDay=(d:Date)=>{const p=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Colombo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(d);return ['year','month','day'].map(k=>p.find(x=>x.type===k)!.value).join('-');};
const isObj=(v:any):v is Obj=>!!v&&typeof v==='object'&&!Array.isArray(v);
const isId=(v:any)=>typeof v==='string'&&v.length>0&&v.length<=256;
const validDate=(v:any)=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!Number.isNaN(Date.parse(v));
const money=(v:any)=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&Number.isSafeInteger(Math.round(v*100))&&Math.abs(v*100-Math.round(v*100))<0.00001;
function workspaceRows(w:any,email:string):Rows{
  if(w===null)return{transactions:[],lendItems:[]};
  if(!isObj(w)||w.version!==1||(w.owner!==undefined&&w.owner!==email)||!Array.isArray(w.transactions)||!Array.isArray(w.lendItems)||!Array.isArray(w.categories)||!isObj(w.budgetConfig))throw Error('invalid_workspace');
  const txDel=w.deletedTxIds??[],loanDel=w.deletedLendIds??[];
  if(!Array.isArray(txDel)||!Array.isArray(loanDel)||!txDel.every(isId)||!loanDel.every(isId))throw Error('invalid_tombstones');
  if(w.transactions.some((t:any)=>!isObj(t)||!isId(t.id))||w.lendItems.some((l:any)=>!isObj(l)||!isId(l.id)))throw Error('invalid_records');
  const tx=w.transactions.filter((t:any)=>!txDel.includes(t.id));
  const loans=w.lendItems.filter((l:any)=>!loanDel.includes(l.id));
  if(tx.some((t:any)=>!validDate(t.date)||!money(t.amount)||typeof t.category!=='string'||!['cash_added','cash_expense','card_expense'].includes(t.type)||!['Cash','Card','Bank Transfer'].includes(t.paymentMethod))||loans.some((l:any)=>!validDate(l.date)||!money(l.amount)||typeof l.personName!=='string'||!['lent','borrowed'].includes(l.type)||!['pending','settled'].includes(l.status)))throw Error('invalid_records');
  return {transactions:tx.map((t:any)=>({...t,notes:typeof t.notes==='string'?t.notes:'',time:typeof t.time==='string'&&/^\d{1,2}:\d{2}$/.test(t.time)?t.time:undefined})),lendItems:loans};
}
function validateNext(before:any,next:any){
  if(!isObj(next)||next.owner!==QA_EMAIL||!Number.isSafeInteger(next.updatedAt)||next.updatedAt<0||new TextEncoder().encode(JSON.stringify(next)).length>2_000_000)throw Error('invalid_workspace');
  const mutable=new Set(['owner','updatedAt','transactions','lendItems','deletedTxIds','deletedLendIds']);
  const metadata=(x:Obj)=>Object.fromEntries(Object.entries(x).filter(([k])=>!mutable.has(k)));
  if(before&&!same(metadata(before),metadata(next)))throw Error('unrelated_settings_change');
  if(!before&&(!isObj(next.profile)||next.profile.email!==QA_EMAIL||next.activeSheet!==null||next.telegramAlertConfig?.enabled!==false))throw Error('invalid_new_workspace');
  validateStageLedger(workspaceRows(before,QA_EMAIL),workspaceRows(next,QA_EMAIL));
  if(new Set(next.transactions.map((x:any)=>x.id)).size!==next.transactions.length||new Set(next.lendItems.map((x:any)=>x.id)).size!==next.lendItems.length)throw Error('duplicate_records');
}
const googleJson=async(url:string,token:string,method='GET',body?:unknown)=>{
  const r=await fetch(url,{method,headers:{Authorization:'Bearer '+token,...(body!==undefined?{'Content-Type':'application/json'}:{})},body:body===undefined?undefined:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(25000)});
  if(!r.ok){
    if(method==='POST'&&url.endsWith(':batchUpdate')){
      const error=await r.json().catch(()=>null);
      const rejected=typeof error?.error?.message==='string'?error.error.message.match(/Invalid requests\[(\d+)\]\.([a-zA-Z]+)/):null;
      console.warn('qa_sheet_batch_rejected',{status:r.status,requestIndex:rejected?.[1],requestType:rejected?.[2]});
    }
    throw Error('google_request_failed');
  }
  return await r.json();
};

export async function handleIntegrations(req:Request, mode:'qa'|'managed-sheets'){
  const managed = mode === 'managed-sheets';
  const configuredOrigin = managed ? managedSheetsOrigin(Deno.env.get('SPENDDESK_MANAGED_SHEETS_ORIGIN')) : null;
  const origin=req.headers.get('origin')||'';
  const pilot=managed&&isManagedSheetsPilotOrigin(origin,Deno.env.get('SPENDDESK_MANAGED_SHEETS_QA_PILOT_ENABLED')==='true');
  const originAllowed=managed ? pilot||origin!==QA_ORIGIN&&origin===configuredOrigin : qaOrigins.has(origin);
  // Never expand the disposable pilot's allowlist. Production delivery needs
  // the existing verified-owner/enrollment gates AND a separate server flag.
  const productionDelivery=managed&&!pilot&&originAllowed&&Deno.env.get('SPENDDESK_PRODUCTION_INTEGRATIONS_ENABLED')==='true';
  const fullDelivery=!managed||productionDelivery;
  const headers={'Access-Control-Allow-Origin':originAllowed?origin:'','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS','Vary':'Origin','Cache-Control':'no-store','Content-Type':'application/json'};
  const reply=(body:Obj,status=200)=>new Response(JSON.stringify(body),{status,headers});
  if(!originAllowed)return reply({error:'origin_not_allowed'},403);
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
  if(req.method!=='POST')return reply({error:'method_not_allowed'},405);
  if(managed&&!pilot&&Deno.env.get('SPENDDESK_MANAGED_SHEETS_ENABLED')!=='true')return reply({error:'release_disabled'},503);
  const authorization=req.headers.get('authorization');
  const base=Deno.env.get('SUPABASE_URL')?.replace(/\/$/,'');
  const key=Deno.env.get('SUPABASE_ANON_KEY');
  if(!authorization?.startsWith('Bearer '))return reply({error:'unauthorized'},401);
  if(!base||!key)return reply({error:'server_not_configured'},503);
  const ah={authorization,apikey:key,'Content-Type':'application/json'};
  try{
    const auth=await fetch(base+'/auth/v1/user',{headers:ah,redirect:'error'});
    if(!auth.ok)return reply({error:'unauthorized'},401);
    const user=await auth.json();
    const owner = pilot ? managedSheetsPilotOwner(user) : managed ? managedSheetsOwner(user) :
      user.id===QA_ID && user.email?.toLowerCase()===QA_EMAIL ? { id:QA_ID,email:QA_EMAIL } : null;
    if(!owner)return reply({error:managed?'verified_email_required':'qa_only'},403);
    if(managed&&!pilot){
      const enrollment = await fetch(base+'/rest/v1/spenddesk_validated_accounts?select=user_id&user_id=eq.'+encodeURIComponent(owner.id),
        {headers:ah,redirect:'error',signal:AbortSignal.timeout(10000)});
      if(!enrollment.ok)return reply({error:'release_unavailable'},503);
      if(!managedSheetsEnrollmentMatches(owner.id,await enrollment.json()))return reply({error:'account_not_enrolled'},403);
    }
    const userId=owner.id;
    const rows=(workspace:any)=>workspaceRows(workspace,owner.email);
    const premiumOrigin=managed||origin===QA_ORIGIN;
    const premiumEnabled=managed||Deno.env.get('SPENDDESK_QA_PREMIUM_ENABLED')==='true';
    const mirrorTitle=pilot?'SpendDesk QA — Premium pilot':managed?'SpendDesk — managed mirror':'SpendDesk QA — managed mirror';
    const sheetsKind=pilot?'managed_sheets_pilot':'sheets';
    const syncEvent=pilot?'managed_sheet_pilot_sync':'sheet_sync';
    const storageKind=(kind:Kind)=>kind==='sheets'?sheetsKind:kind;
    // The server-owned account/resource pair also scopes the workbook marker.
    const premiumIdentity=async(id:string)=>(await hash([pilot?'spenddesk-managed-premium-pilot-v1':managed?'spenddesk-managed-premium-v1':'spenddesk-qa-premium-v1',userId,id])).slice(0,32);

    const raw=await req.text();if(new TextEncoder().encode(raw).length>4_200_000)return reply({error:'request_too_large'},413);
    const body=JSON.parse(raw);if(!isObj(body)||managed&&!managedSheetsAction(body,productionDelivery))return reply({error:'invalid_request'},400);
    const read=async()=>{
      const r=await fetch(base+'/rest/v1/user_workspaces?select=workspace&user_id=eq.'+userId,{headers:ah,redirect:'error'});
      if(!r.ok)throw Error('workspace_unavailable');const j=await r.json();
      if(!Array.isArray(j)||j.length>1)throw Error('workspace_unavailable');return j[0]?.workspace??null;
    };
    const cas=async(expected:any,next:any)=>{
      const r=await fetch(base+'/rest/v1/rpc/spenddesk_compare_save_qa_v2092',{method:'POST',headers:ah,body:JSON.stringify({p_user_id:userId,p_expected:expected,p_next:next}),redirect:'error'});
      if(!r.ok)throw Error('save_unconfirmed');
      const result=await r.json();if(!['saved','already_saved','conflict'].includes(result))throw Error('save_unconfirmed');return result;
    };
    if(body.action==='save'){
      const current=await read();
      if(!Object.hasOwn(body,'expected')||!Object.hasOwn(body,'next'))return reply({error:'invalid_save'},400);
      if(same(current,body.next)&&current!==null)return reply({result:'already_saved'});
      if(!same(current,body.expected))return reply({result:'conflict'});
      try{validateNext(current,body.next);}catch{return reply({error:'ledger_validation_failed'},422);}
      return reply({result:await cas(current,body.next)});
    }
    if(body.action==='settings'){
      const current=await read();if(!current||typeof body.expectedHash!=='string'||await hash(current)!==body.expectedHash)return reply({result:'conflict'});
      const patch=body.patch;if(!isObj(patch)||Object.keys(patch).some(k=>!['name','currency','dailyRefresh','category','avatar','dateFormat'].includes(k))||!Object.keys(patch).length)return reply({error:'invalid_settings'},400);
      const next={...current,updatedAt:Date.now()};
      if('name'in patch){if(typeof patch.name!=='string'||!patch.name.trim()||patch.name.trim().length>80||/[<>\x00-\x1f]/.test(patch.name))return reply({error:'invalid_name'},400);next.profile={...current.profile,name:patch.name.trim()};}
      if('currency'in patch){if(typeof patch.currency!=='string'||!/^[A-Z]{3}$/.test(patch.currency))return reply({error:'invalid_currency'},400);next.currency=patch.currency.trim();}
      if(('avatar'in patch||'dateFormat'in patch)&&origin!==QA_ORIGIN)return reply({error:'qa_origin_required'},403);
      if('avatar'in patch){if(!validProfileAvatar(patch.avatar))return reply({error:'invalid_avatar'},400);next.profile={...next.profile,avatar:patch.avatar};}
      if('dateFormat'in patch){if(!validDateFormat(patch.dateFormat))return reply({error:'invalid_date_format'},400);next.dateFormat=patch.dateFormat;}
      if('dailyRefresh'in patch){if(typeof patch.dailyRefresh!=='boolean')return reply({error:'invalid_daily_refresh'},400);next.dailyRefresh=patch.dailyRefresh;}
      if('category'in patch){try{next.categories=applyCategoryChange(current,patch.category);}catch{return reply({error:'category_change_rejected'},422);}}
      if(new TextEncoder().encode(JSON.stringify(next)).length>2_000_000)return reply({error:'workspace_too_large'},413);
      return reply({result:await cas(current,next)});
    }
    const config=(pilot||!managed&&origin===QA_ORIGIN)?getQAGoogleConfig(true):getConfig();if(!config)return reply({error:'integration_config_unavailable'},503);
    const db=adminClient(config);
    const sheetCredential=()=>googleAccessToken(db,userId,config,pilot?{readOnly:true}:undefined);
    const googleConnection=()=>withSecureDatabase(config,async c=>(await c.queryObject<{status:string;revision:string}>`
      select status,updated_at::text as revision from private.google_sheets_connections where user_id=${userId}`).rows[0]);
    if(body.action==='google_account'){
      if(origin!==QA_ORIGIN&&!productionDelivery)return reply({error:'origin_not_allowed'},403);
      const connection=await googleConnection();
      if(connection?.status!=='connected'||connection.revision!==body.revision)return reply({email:null});
      try{
        const signal=AbortSignal.timeout(5000);
        const access=await googleAccessToken(db,userId,config,{readOnly:true,signal});
        if('error'in access)return reply({email:null});
        const response=await fetch('https://www.googleapis.com/drive/v3/about?fields=user%28emailAddress%29',{
          headers:{Authorization:'Bearer '+access.token},redirect:'error',signal,
        });
        if(!response.ok)return reply({email:null});
        const result=await response.json();
        const email=result?.user?.emailAddress;
        const current=await googleConnection();
        if(current?.status!=='connected'||current.revision!==connection.revision)return reply({email:null});
        return reply({email:typeof email==='string'&&email.length<=254&&/^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(email)?email:null});
      }catch{return reply({email:null});}
    }
    const get=async(kind:Kind)=>withSecureDatabase(config,async c=>(await c.queryObject<State>`select kind,resource_id,revision,state,auto_enabled,confirmed_at,telegram_amounts,telegram_language,sheet_title,sheet_attached,reminder_enabled,reminder_time,reminder_zone,backup_success,backup_failure from private.spenddesk_qa_delivery where user_id=${userId} and kind=${storageKind(kind)}`).rows[0]);
    const lockedGoogle=async<T>(work:(c:Parameters<Parameters<typeof withSecureDatabase>[1]>[0])=>Promise<T>)=>withSecureDatabase(config,async c=>{await c.queryObject`begin`;try{await c.queryObject`select pg_advisory_xact_lock(hashtext(${userId}),hashtext('spenddesk-qa-google-delivery'))`;const result=await work(c);await c.queryObject`commit`;return result;}catch(e){await c.queryObject`rollback`;throw e;}});
    const claim=async(kind:Kind)=>lockedGoogle(async c=>{if(kind!=='telegram'){const active=(await c.queryObject<{connected:boolean}>`select exists(select 1 from private.google_sheets_connections where user_id=${userId} and status='connected') as connected`).rows[0];if(!active?.connected)return undefined;}return (await c.queryObject<State>`insert into private.spenddesk_qa_delivery(user_id,kind,state) values(${userId},${storageKind(kind)},'busy') on conflict(user_id,kind) do update set state='busy',updated_at=now() where private.spenddesk_qa_delivery.state='ready' returning kind,resource_id,revision,state,auto_enabled,telegram_amounts,telegram_language,sheet_attached,telegram_baseline`).rows[0];});
    const finish=async(kind:Kind,state:'ready'|'review',resource:string|null,revision:string|null,confirmed=false)=>withSecureDatabase(config,async c=>{await c.queryObject`update private.spenddesk_qa_delivery set state=${state},resource_id=${resource},revision=${revision},confirmed_at=case when ${confirmed} then now() else confirmed_at end,updated_at=now() where user_id=${userId} and kind=${storageKind(kind)} and state='busy'`;});
    const setAuto=async(kind:Kind,enabled:boolean,revision:string|null,current:any)=>lockedGoogle(async c=>{if(kind==='sheets'&&enabled){const active=(await c.queryObject<{connected:boolean}>`select exists(select 1 from private.google_sheets_connections where user_id=${userId} and status='connected') as connected`).rows[0];if(!active?.connected)return undefined;}return (await c.queryObject<State>`insert into private.spenddesk_qa_delivery(user_id,kind,auto_enabled,revision,telegram_baseline) values(${userId},${storageKind(kind)},${enabled},${revision},case when ${kind==='telegram'&&enabled} then private.spenddesk_telegram_snapshot(${JSON.stringify(current)}::jsonb) else null end) on conflict(user_id,kind) do update set auto_enabled=excluded.auto_enabled,revision=case when excluded.kind='telegram' and excluded.auto_enabled then excluded.revision else private.spenddesk_qa_delivery.revision end,telegram_baseline=case when excluded.kind='telegram' then excluded.telegram_baseline else private.spenddesk_qa_delivery.telegram_baseline end,updated_at=now() where private.spenddesk_qa_delivery.state='ready' returning kind,resource_id,revision,state,auto_enabled`).rows[0];});
    const token=async()=>{const t=await sheetCredential();if('error'in t)throw Error('google_reconnect_required');return t.token;};
    const link=async()=>{const r=await fetch(base+'/rest/v1/telegram_links?select=chat_id,alerts_enabled&user_id=eq.'+userId,{headers:ah,redirect:'error'});if(!r.ok)throw Error('telegram_unavailable');const j=await r.json();return j[0]??null;};
    const history = () => withSecureDatabase(config, async c => (await c.queryObject<BackupVersion>`
      select id,resource_id,ciphertext_hash,byte_count,automatic,created_at from private.spenddesk_qa_backup_versions
      where user_id=${userId} order by created_at desc,id desc limit 30`).rows);
    const notifyPhase2 = async (kind:'reminder'|'backup_success'|'backup_failure', eventKey:string, count=0) => {
      const pref=await get('telegram');
      if(!pref || !(kind==='reminder'?pref.reminder_enabled:pref[kind]))return 'disabled';
      const destination=await link(), bot=Deno.env.get('TELEGRAM_BOT_TOKEN');
      if(!bot||!destination?.alerts_enabled||!/^\d{1,20}$/.test(String(destination.chat_id)))return 'not_linked';
      const reserved=await withSecureDatabase(config,async c=>(await c.queryObject`
        insert into private.spenddesk_qa_delivery_events(user_id,kind,event_key,status)
        values(${userId},${kind},${eventKey},'reserved') on conflict do nothing returning event_key`).rows.length>0);
      if(!reserved)return 'already_reserved';
      let confirmed=false;
      try {
        const current=await link(), latest=await get('telegram');
        if(current?.alerts_enabled===true&&String(current.chat_id)===String(destination.chat_id)&&latest&&(kind==='reminder'?latest.reminder_enabled:latest[kind])){
          const response=await fetch('https://api.telegram.org/bot'+bot+'/sendMessage',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({chat_id:String(current.chat_id),text:phase2Message(kind,latest.telegram_language==='தமிழ்',count),parse_mode:'HTML'}),redirect:'error',signal:AbortSignal.timeout(15000)});
          confirmed=response.ok&&(await response.json()).ok===true;
        }
      } catch { /* Provider delivery may be uncertain. Never blindly resend. */ }
      await withSecureDatabase(config,async c=>{await c.queryObject`update private.spenddesk_qa_delivery_events
        set status=${confirmed?'confirmed':'review'} where user_id=${userId} and kind=${kind} and event_key=${eventKey}`;});
      return confirmed?'sent':'review';
    };
    if(body.action==='telegram_phase2_preferences'){
      const p=body.patch;if(!isObj(p)||!Object.keys(p).length||Object.keys(p).some(k=>!['reminders','time','zone','backupSuccess','backupFailure'].includes(k)))return reply({error:'invalid_preference'},400);
      if(['reminders','backupSuccess','backupFailure'].some(k=>Object.hasOwn(p,k)&&typeof p[k]!=='boolean') ||
        ((Object.hasOwn(p,'time')||Object.hasOwn(p,'zone'))&&!reminderWindow(new Date(),p.time,p.zone)))return reply({error:'invalid_preference'},400);
      const destination=await link();if(!destination?.alerts_enabled||!/^\d{1,20}$/.test(String(destination.chat_id)))return reply({error:'private_test_chat_required'},409);
      await withSecureDatabase(config,async c=>{await c.queryObject`
        insert into private.spenddesk_qa_delivery(user_id,kind,reminder_enabled,reminder_time,reminder_zone,backup_success,backup_failure)
        values(${userId},'telegram',${p.reminders??false},${p.time??'09:00'},${p.zone??'Asia/Colombo'},${p.backupSuccess??false},${p.backupFailure??false})
        on conflict(user_id,kind) do update set reminder_enabled=coalesce(${p.reminders??null},private.spenddesk_qa_delivery.reminder_enabled),
          reminder_time=coalesce(${p.time??null},private.spenddesk_qa_delivery.reminder_time),reminder_zone=coalesce(${p.zone??null},private.spenddesk_qa_delivery.reminder_zone),
          backup_success=coalesce(${p.backupSuccess??null},private.spenddesk_qa_delivery.backup_success),backup_failure=coalesce(${p.backupFailure??null},private.spenddesk_qa_delivery.backup_failure)`;});
      return reply({saved:true});
    }
    if(body.action==='telegram_reminder_tick'){
      const state=await get('telegram');if(!state?.reminder_enabled)return reply({delivery:'disabled'});
      const slot=reminderWindow(new Date(),state.reminder_time,state.reminder_zone);
      if(!slot?.due)return reply({delivery:'not_due'});
      const count=dueLoanCount(rows(await read()).lendItems,slot.day);
      return reply({delivery:count?await notifyPhase2('reminder',slot.day,count):'nothing_due'});
    }
    const status=async()=>{
      const [s,d,t,conn,l]=await Promise.all([get('sheets'),fullDelivery?get('drive'):null,fullDelivery?get('telegram'):null,googleConnection(),fullDelivery?link():null]);
      const [versions,sheetHistory]=await Promise.all([fullDelivery?history():[],withSecureDatabase(config,async c=>(await c.queryObject<{created_at:string}>`
        select created_at from private.spenddesk_qa_delivery_events where user_id=${userId} and kind=${syncEvent} and status='confirmed'
        order by created_at desc limit 30`).rows.map(row=>row.created_at))]);
      return {google:conn?.status??'disconnected',googleRevision:(origin===QA_ORIGIN||productionDelivery)&&conn?.status==='connected'?conn.revision:null,sheets:{title:(s?.sheet_title==='SpendDesk QA — managed mirror'&&managed?mirrorTitle:s?.sheet_title)??mirrorTitle,history:sheetHistory,state:s?.state??'ready',configured:!!s?.resource_id&&s.sheet_attached!==false,available:!!s?.resource_id,auto:!!s?.auto_enabled,revision:s?.revision??null,confirmedAt:s?.confirmed_at??null,url:s?.resource_id?'https://docs.google.com/spreadsheets/d/'+s.resource_id+'/edit':null},drive:{versions:versions.map(({id,created_at,automatic,byte_count})=>({id,createdAt:created_at,automatic,bytes:byte_count})),state:d?.state??'ready',available:!!d?.resource_id,revision:d?.revision??null,confirmedAt:d?.confirmed_at??null},telegram:{reminders:t?.reminder_enabled??false,time:t?.reminder_time??'09:00',zone:t?.reminder_zone??'Asia/Colombo',backupSuccess:t?.backup_success??false,backupFailure:t?.backup_failure??false,state:t?.state??'ready',linked:!!l,enabled:!!l?.alerts_enabled,auto:!!t?.auto_enabled,confirmedAt:t?.confirmed_at??null,amounts:t?.telegram_amounts===true,language:t?.telegram_language==='தமிழ்'?'தமிழ்':'English'}};
    };
    if(body.action==='status')return reply(await status());
    if(body.action==='telegram_preferences'){
      if((origin!==QA_ORIGIN&&!productionDelivery)||!validTelegramPreference(body.patch))return reply({error:'invalid_preference'},400);
      const l=await link();if(!l)return reply({error:'telegram_not_linked'},409);
      const p=body.patch;
      const result=await lockedGoogle(async c=>(await c.queryObject<State>`insert into private.spenddesk_qa_delivery(user_id,kind,telegram_amounts,telegram_language) values(${userId},'telegram',${p.amounts??false},${p.language??'English'}) on conflict(user_id,kind) do update set telegram_amounts=coalesce(${p.amounts??null},private.spenddesk_qa_delivery.telegram_amounts),telegram_language=coalesce(${p.language??null},private.spenddesk_qa_delivery.telegram_language),updated_at=now() where private.spenddesk_qa_delivery.state='ready' returning telegram_amounts,telegram_language`).rows[0]);
      if(!result)return reply({error:'delivery_needs_review'},409);
      return reply({amounts:result.telegram_amounts===true,language:result.telegram_language==='தமிழ்'?'தமிழ்':'English'});
    }
    if(body.action==='google_disconnect'){
      if((origin!==QA_ORIGIN&&!productionDelivery)||body.confirm!==true)return reply({error:'disconnect_confirmation_required'},400);
      // Remove only the verified owner's credential. Never revoke the shared Google grant.
      const outcome=await lockedGoogle(async c=>{
        const busy=(await c.queryObject<{busy:boolean}>`select exists(select 1 from private.spenddesk_qa_delivery where user_id=${userId} and kind in ('sheets','drive') and state='busy') as busy`).rows[0];
        if(busy?.busy)return 'busy';
        const auth=(await c.queryObject<{active:boolean}>`select exists(select 1 from private.google_sheets_oauth_states where user_id=${userId} and expires_at>now()) as active`).rows[0];
        if(auth?.active)return 'authorization_pending';
        await c.queryObject`update private.spenddesk_qa_delivery set auto_enabled=false,updated_at=now() where user_id=${userId} and kind in ('sheets','drive')`;
        await c.queryObject`delete from private.google_sheets_connections where user_id=${userId}`;
        return 'disconnected';
      });
      if(outcome!=='disconnected')return reply({error:outcome},409);
      return reply({disconnected:true});
    }
    // GS6.6.2: authenticated, read-only installation preflight. No Google
    // spreadsheet writes until refresh/ownership verification is ready.
    if(body.action==='sheets_premium_preflight'){
      if(!premiumOrigin)return reply({error:'qa_origin_required'},403);
      if(typeof body.expectedHash!=='string'||! /^[a-f0-9]{64}$/.test(body.expectedHash))return reply({error:'invalid_revision'},400);
      const current=await read();
      if(await hash(current)!==body.expectedHash)return reply({error:'cloud_changed'},409);
      const existing=await get('sheets');
      if(!existing?.resource_id||existing.sheet_attached===false||existing.state!=='ready'||! /^[A-Za-z0-9_-]{15,}$/.test(existing.resource_id))return reply({error:'managed_sheet_required'},409);
      const connection=await googleConnection();
      if(connection?.status!=='connected')return reply({error:'google_reconnect_required'},409);
      try{
        const access=await googleAccessToken(db,userId,config,{readOnly:true,signal:AbortSignal.timeout(10000)});
        if('error'in access)return reply({error:'google_reconnect_required'},409);
        const actual=await googleJson('https://sheets.googleapis.com/v4/spreadsheets/'+existing.resource_id+'?fields='+encodeURIComponent(premiumFields),access.token);
        const now=new Date();
        const today=reportDay(now),identity=await premiumIdentity(existing.resource_id);
        let install=true;
        try{assertPremiumInstallAvailable(actual,existing.resource_id);}catch{install=false;}
        const plan=install?planOwnedPremiumInstallation(rows(current),actual,existing.resource_id,identity,today,now.toISOString()):planFullPremiumRefresh(rows(current),actual,existing.resource_id,identity,today,now.toISOString(),PREMIUM_CATEGORY_CAPACITY,true,existing.revision===body.expectedHash);
        const latest=await get('sheets'),latestConnection=await googleConnection();
        if(latest?.resource_id!==existing.resource_id||latest?.state!=='ready'||latest?.sheet_attached===false||latestConnection?.status!=='connected'||latestConnection.revision!==connection.revision||await hash(await read())!==body.expectedHash)return reply({error:'preflight_stale'},409);
        return reply({mode:'read_only_preflight',templateVersion:PREMIUM_TEMPLATE_VERSION,requestCount:plan.requests.length,operation:install?'install':'refresh',activationReady:false});
      }catch{return reply({error:'premium_preflight_failed'},409);}
    }
    // Explicit QA installation only. No activation on legacy setup or ordinary sync.
    // Keep the existing delivery lock and do not replay an uncertain provider write.
    if(body.action==='sheets_premium_install'){
      if(!premiumOrigin)return reply({error:'qa_origin_required'},403);
      if(!premiumEnabled)return reply({error:'premium_activation_disabled'},409);
      if(typeof body.expectedHash!=='string'||! /^[a-f0-9]{64}$/.test(body.expectedHash))return reply({error:'invalid_revision'},400);
      const existing=await get('sheets');
      if(!existing?.resource_id||existing.state!=='ready'||existing.sheet_attached===false||! /^[A-Za-z0-9_-]{15,}$/.test(existing.resource_id))return reply({error:'managed_sheet_required'},409);
      const current=await read();
      if(!current||await hash(current)!==body.expectedHash)return reply({error:'cloud_changed'},409);
      const access=await token(),locked=await claim('sheets');
      if(!locked)return reply({error:'delivery_needs_review'},409);
      const id=locked.resource_id;
      if(id!==existing.resource_id||locked.sheet_attached===false){await finish('sheets','ready',id,locked.revision);return reply({error:'preflight_stale'},409);}
      let attempted=false;
      try{
        const endpoint='https://sheets.googleapis.com/v4/spreadsheets/'+id;
        const connection=await googleConnection();
        if(connection?.status!=='connected')throw Error('google_reconnect_required');
        const actual=await googleJson(endpoint+'?fields='+encodeURIComponent(premiumFields),access);
        const identity=await premiumIdentity(id),now=new Date();
        const plan=planOwnedPremiumInstallation(rows(current),actual,id,identity,reportDay(now),now.toISOString());
        const latest=await googleConnection();
        if(latest?.status!=='connected'||latest.revision!==connection.revision||await hash(await read())!==body.expectedHash)throw Error('preflight_stale');
        attempted=true;
        await googleJson(endpoint+':batchUpdate',access,'POST',{requests:plan.requests});
        const confirmed=await googleJson(endpoint+'?fields='+encodeURIComponent(premiumFields),access);
        assertPremiumOwnership(confirmed,id,identity);
        await finish('sheets','ready',id,body.expectedHash,true);
        return reply({installed:true,templateVersion:PREMIUM_TEMPLATE_VERSION,revision:body.expectedHash});
      }catch{await finish('sheets',attempted?'review':'ready',id,locked.revision);return reply({error:attempted?'premium_install_unconfirmed':'premium_install_rejected'},409);}
    }
    if(body.action==='sheets_adopt_legacy'){
      if(!productionDelivery||body.confirm!==true||typeof body.expectedHash!=='string')return reply({error:'legacy_adoption_confirmation_required'},400);
      const current=await read(),id=legacySheetId(current);
      if(!id||await hash(current)!==body.expectedHash)return reply({error:'legacy_sheet_or_revision_invalid'},409);
      const previous=await get('sheets');
      if(previous?.state==='busy'||previous?.state==='review')return reply({error:'delivery_needs_review'},409);
      if(previous?.resource_id)return previous.resource_id===id
        ?reply({configured:true,url:'https://docs.google.com/spreadsheets/d/'+id+'/edit'})
        :reply({error:'existing_managed_sheet_conflict'},409);
      const connection=await googleConnection();
      if(connection?.status!=='connected')return reply({error:'google_reconnect_required'},409);
      const credential=await sheetCredential();
      if('error'in credential)return reply({error:'google_reconnect_required'},409);
      const access=credential.token,endpoint='https://sheets.googleapis.com/v4/spreadsheets/'+id;
      const inspect=async()=>{
        // The ID comes only from this authenticated account's saved workspace.
        // Require the connected Google account to own the file, not merely edit it.
        const drive=await googleJson('https://www.googleapis.com/drive/v3/files/'+id+'?fields=id,ownedByMe,trashed,capabilities(canEdit),mimeType',access);
        if(drive.id!==id||drive.ownedByMe!==true||drive.trashed!==false||drive.capabilities?.canEdit!==true||drive.mimeType!=='application/vnd.google-apps.spreadsheet')throw Error('legacy_file_not_owned');
        const book=await googleJson(endpoint+'?fields='+encodeURIComponent(premiumFields),access);
        const now=new Date();
        return planLegacySheetAdoption(rows(current),book,id,await premiumIdentity(id),reportDay(now),now.toISOString());
      };
      try{await inspect();}catch{return reply({error:'legacy_adoption_preflight_failed'},409);}
      const reserved=await lockedGoogle(async c=>{
        await c.queryObject`select pg_advisory_xact_lock(hashtext(${id}),hashtext('spenddesk-workbook-adoption'))`;
        const conflicts=(await c.queryObject<{conflict:boolean}>`select exists(select 1 from private.spenddesk_qa_delivery where resource_id=${id} and user_id<>${userId} and kind in ('sheets','managed_sheets_pilot')) or exists(select 1 from public.user_workspaces where user_id<>${userId} and workspace->'activeSheet'->>'id'=${id}) as conflict`).rows[0];
        if(conflicts?.conflict!==false)return false;
        const own=(await c.queryObject<{workspace:unknown}>`select workspace from public.user_workspaces where user_id=${userId}`).rows[0];
        const conn=(await c.queryObject<{status:string;revision:string}>`select status,updated_at::text as revision from private.google_sheets_connections where user_id=${userId}`).rows[0];
        if(!own||await hash(own.workspace)!==body.expectedHash||conn?.status!=='connected'||conn.revision!==connection.revision)return false;
        return (await c.queryObject`insert into private.spenddesk_qa_delivery(user_id,kind,state,resource_id,auto_enabled) values(${userId},'sheets','busy',${id},false) on conflict(user_id,kind) do update set state='busy',resource_id=excluded.resource_id,auto_enabled=false,updated_at=now() where private.spenddesk_qa_delivery.state='ready' and private.spenddesk_qa_delivery.resource_id is null returning resource_id`).rows.length===1;
      });
      if(!reserved)return reply({error:'legacy_adoption_conflict'},409);
      let attempted=false;
      try{
        const plan=await inspect(),latest=await googleConnection();
        if(latest?.status!=='connected'||latest.revision!==connection.revision||await hash(await read())!==body.expectedHash)throw Error('legacy_preflight_stale');
        attempted=true;
        await googleJson(endpoint+':batchUpdate',access,'POST',{requests:plan.requests});
        const book=await googleJson(endpoint+'?fields='+encodeURIComponent(premiumFields),access);
        if(assertPremiumOwnership(book,id,await premiumIdentity(id)).version!==PREMIUM_TEMPLATE_VERSION)throw Error('premium_version_unconfirmed');
        await finish('sheets','ready',id,body.expectedHash,true);
        return reply({configured:true,adopted:true,url:'https://docs.google.com/spreadsheets/d/'+id+'/edit'});
      }catch{
        // A possibly completed provider write must never be blindly replayed.
        await finish('sheets',attempted?'review':'ready',attempted?id:null,null);
        return reply({error:attempted?'legacy_adoption_unconfirmed':'legacy_adoption_preflight_failed'},409);
      }
    }
    // Review is not a permanent lock. Recover only the already-linked, owned
    // workbook, never create a second file or clear unknown sheet contents.
    const recoverReviewedSheet=async():Promise<'installed'|'ready'|'review'>=>{
      const old=await get('sheets');
      if(old?.state!=='review')return 'ready';
      const id=old.resource_id;
      if(!productionDelivery||!id||old.sheet_attached===false||! /^[A-Za-z0-9_-]{15,256}$/.test(id))return 'review';
      let claimed=false,phase='provider_check';
      try{
        const access=await token();const connection=await googleConnection();if(connection?.status!=='connected')return 'review';
        const endpoint='https://sheets.googleapis.com/v4/spreadsheets/'+id;
        const file=await googleJson('https://www.googleapis.com/drive/v3/files/'+id+'?fields=id,name,ownedByMe,trashed,mimeType',access);
        if(file.id!==id||file.ownedByMe!==true||file.trashed!==false||file.mimeType!=='application/vnd.google-apps.spreadsheet')return 'review';
        const book=await googleJson(endpoint+'?fields='+encodeURIComponent(premiumFields),access);
        const identity=await premiumIdentity(id);
        let installed=false;try{assertPremiumOwnership(book,id,identity);installed=true;}catch{/* Only an entirely empty initial mirror may be installed below. */}
        let requests:unknown[]|null=null,revision:string|null=null;
        if(!installed){
          phase='blank_mirror_check';
          assertPremiumInstallAvailable(book,id);
          if(book.sheets?.length!==MIRROR_TABS.length||!MIRROR_TABS.every((title,i)=>book.sheets.some((s:any)=>s.properties?.sheetId===100+i&&s.properties?.title===title&&!s.properties?.hidden)))return 'review';
          const query=new URLSearchParams({valueRenderOption:'FORMULA'});
          for(const title of MIRROR_TABS)query.append('ranges',"'"+title+"'");
          const values=await googleJson(endpoint+'/values:batchGet?'+query,access);
          if(!Array.isArray(values.valueRanges)||values.valueRanges.length!==MIRROR_TABS.length||values.valueRanges.some((r:any)=>r.values?.some((row:any[])=>row.some(value=>value!==''&&value!==null))))return 'review';
          phase='plan';const current=await read();if(!current)return 'review';revision=await hash(current);
          const now=new Date();requests=planOwnedPremiumInstallation(rows(current),book,id,identity,reportDay(now),now.toISOString()).requests;
        }
        phase='claim';
        claimed=await lockedGoogle(async c=>{
          const active=(await c.queryObject<{connected:boolean}>`select exists(select 1 from private.google_sheets_connections where user_id=${userId} and status='connected' and updated_at::text=${connection.revision}) as connected`).rows[0];
          if(!active?.connected)return false;
          const other=(await c.queryObject<{conflict:boolean}>`select exists(select 1 from private.spenddesk_qa_delivery where resource_id=${id} and user_id<>${userId} and kind in ('sheets','managed_sheets_pilot')) or exists(select 1 from public.user_workspaces where user_id<>${userId} and workspace->'activeSheet'->>'id'=${id}) as conflict`).rows[0];
          if(other?.conflict)return false;
          return (await c.queryObject`update private.spenddesk_qa_delivery set state='busy',updated_at=now() where user_id=${userId} and kind=${sheetsKind} and resource_id=${id} and state='review' and sheet_attached is not false returning resource_id`).rows.length===1;
        });
        if(!claimed)return 'review';
        if(requests){
          phase='install_recheck';
          const latest=await googleConnection();if(latest?.status!=='connected'||latest.revision!==connection.revision||await hash(await read())!==revision)throw Error('preflight_stale');
          // Read values again after acquiring the operation lock.
          const fresh=await googleJson(endpoint+'?fields='+encodeURIComponent(premiumFields),access);assertPremiumInstallAvailable(fresh,id);
          if(fresh.sheets?.length!==MIRROR_TABS.length||!MIRROR_TABS.every((title,i)=>fresh.sheets.some((s:any)=>s.properties?.sheetId===100+i&&s.properties?.title===title&&!s.properties?.hidden)))throw Error('mirror_changed');
          const query=new URLSearchParams({valueRenderOption:'FORMULA'});for(const title of MIRROR_TABS)query.append('ranges',"'"+title+"'");
          const values=await googleJson(endpoint+'/values:batchGet?'+query,access);
          if(!Array.isArray(values.valueRanges)||values.valueRanges.length!==MIRROR_TABS.length||values.valueRanges.some((r:any)=>r.values?.some((row:any[])=>row.some(value=>value!==''&&value!==null))))throw Error('mirror_not_empty');
          phase='install';await googleJson(endpoint+':batchUpdate',access,'POST',{requests});
          phase='verify';if(assertPremiumOwnership(await googleJson(endpoint+'?fields='+encodeURIComponent(premiumFields),access),id,identity).version!==PREMIUM_TEMPLATE_VERSION)throw Error('premium_version_unconfirmed');
          // A confirmed installation may be behind a concurrent cloud edit. The
          // recorded revision remains the actual installed snapshot, never the latest guessed value.
        }
        await lockedGoogle(async c=>{
          await c.queryObject`update private.spenddesk_qa_delivery set state='ready',sheet_title=${typeof file.name==='string'?file.name:mirrorTitle},revision=${revision},confirmed_at=case when ${revision!==null} then now() else null end,updated_at=now() where user_id=${userId} and kind=${sheetsKind} and resource_id=${id} and state='busy'`;
          if(revision)await c.queryObject`insert into private.spenddesk_qa_delivery_events(user_id,kind,event_key,status) values(${userId},${syncEvent},${id+':'+revision},'confirmed') on conflict do nothing`;
        });
        return requests?'installed':'ready';
      }catch(error){
        // No private values or provider response bodies in logs.
        const reason=error instanceof Error&&/^[a-z_]{1,65}$/.test(error.message)?error.message:'unconfirmed';
        console.warn('managed_sheet_recovery_failed',{phase,reason});
        if(claimed)await finish('sheets','review',id,old.revision);
        return 'review';
      }
    };
    if(body.action==='sheets_setup'){
      if(body.title!==undefined&&(!productionDelivery||!validManagedTitle(body.title)))return reply({error:'invalid_sheet_title'},400);
      const replacing=productionDelivery&&body.replace===true;
      if(body.replace!==undefined&&(!replacing||!validManagedTitle(body.title)||(body.expectedResource!==null&&(typeof body.expectedResource!=='string'||!/^[A-Za-z0-9_-]{15,}$/.test(body.expectedResource)))))return reply({error:'invalid_sheet_replacement'},400);
      const createTitle=typeof body.title==='string'?body.title.trim():mirrorTitle;
      const old=await get('sheets');if(managed&&old?.state==='review'){
        const recovered=await recoverReviewedSheet();if(recovered==='review')return reply({error:'delivery_needs_review'},409);
        const current=await get('sheets');if(!current?.resource_id)return reply({error:'delivery_needs_review'},409);
        return reply({configured:true,recovered:true,url:'https://docs.google.com/spreadsheets/d/'+current.resource_id+'/edit'});
      }
      // Never silently create a replacement workbook for an existing legacy link.
      if(managed&&!pilot&&!old?.resource_id&&!replacing){
        const current=await read();
        if(current?.activeSheet!=null)return reply({error:'legacy_sheet_adoption_required'},409);
      }
      if(replacing&&(old?.resource_id??null)!==body.expectedResource)return reply({error:'sheet_selection_changed'},409);
      if(!replacing&&old?.resource_id)return reply({configured:true,url:'https://docs.google.com/spreadsheets/d/'+old.resource_id+'/edit'});
      const access=await token();const locked=await claim('sheets');if(!locked)return reply({error:'delivery_needs_review'},409);
      if(replacing&&(locked.resource_id??null)!==body.expectedResource){await finish('sheets','ready',locked.resource_id,locked.revision);return reply({error:'sheet_selection_changed'},409);}
      if(!replacing&&locked.resource_id){await finish('sheets','ready',locked.resource_id,locked.revision);return reply({configured:true,url:'https://docs.google.com/spreadsheets/d/'+locked.resource_id+'/edit'});}
      let resource:string|null=null;
      try{
        const made=await googleJson('https://sheets.googleapis.com/v4/spreadsheets',access,'POST',{properties:{title:createTitle},sheets:MIRROR_TABS.map((title,i)=>({properties:{title,sheetId:100+i,gridProperties:{rowCount:1000,columnCount:30}}}))});
        if(typeof made.spreadsheetId!=='string'||!/^[A-Za-z0-9_-]{15,}$/.test(made.spreadsheetId))throw Error('invalid_sheet_id');
        const id=made.spreadsheetId as string;
        resource=id;
        let revision:string|null=null;
        if(premiumOrigin&&premiumEnabled){
          const current=await read(), now=new Date(), identity=await premiumIdentity(id);
          const endpoint='https://sheets.googleapis.com/v4/spreadsheets/'+id;
          const book=await googleJson(endpoint+'?fields='+encodeURIComponent(premiumFields),access);
          const plan=planOwnedPremiumInstallation(rows(current),book,id,identity,reportDay(now),now.toISOString());
          if(await hash(await read())!==await hash(current))throw Error('preflight_stale');
          await googleJson(endpoint+':batchUpdate',access,'POST',{requests:plan.requests});
          const confirmed=await googleJson(endpoint+'?fields='+encodeURIComponent(premiumFields),access);
          if(assertPremiumOwnership(confirmed,id,identity).version!==PREMIUM_TEMPLATE_VERSION)throw Error('premium_version_unconfirmed');
          revision=current===null?null:await hash(current);
        }
        if(body.title!==undefined){
          await lockedGoogle(async c=>{await c.queryObject`update private.spenddesk_qa_delivery set sheet_title=${createTitle},sheet_attached=true,state='ready',resource_id=${id},revision=${revision},confirmed_at=case when ${revision!==null} then now() else null end,updated_at=now() where user_id=${userId} and kind=${sheetsKind} and state='busy'`;});
        }else await finish('sheets','ready',id,revision,revision!==null);
        return reply({configured:true,url:'https://docs.google.com/spreadsheets/d/'+id+'/edit'});
      }catch(error){const reason=error instanceof Error&&/^[a-z_]{1,65}$/.test(error.message)?error.message:'unconfirmed';console.warn('managed_sheet_creation_failed',{reason,resourceCreated:resource!==null});if(resource){
          // The provider returned an exact new file ID. Preserve it for recovery
          // and never retry creation of a second file for this failed install.
          await lockedGoogle(async c=>{await c.queryObject`update private.spenddesk_qa_delivery set state='review',resource_id=${resource},sheet_title=${createTitle},sheet_attached=true,revision=null,confirmed_at=null,updated_at=now() where user_id=${userId} and kind=${sheetsKind} and state='busy'`;});
        }else await finish('sheets','review',locked.resource_id,locked.revision);
        return reply({error:'sheet_creation_unconfirmed'},409);}
    }
    // List only accessible, owned SpendDesk workbooks. Listing never changes the active link.
    if(body.action==='sheets_list'){
      if(!productionDelivery)return reply({error:'production_required'},403);
      const access=await token();
      const current=await get('sheets');
      const query=new URLSearchParams({q:"trashed = false and mimeType = 'application/vnd.google-apps.spreadsheet' and 'me' in owners",fields:'nextPageToken,files(id,name,createdTime)',orderBy:'createdTime desc',pageSize:'100'});
      const candidates:any[]=[];let nextPageToken:string|undefined;
      for(let page=0;page<5;page++){
        if(nextPageToken)query.set('pageToken',nextPageToken);
        const listed=await googleJson('https://www.googleapis.com/drive/v3/files?'+query,access);
        if(Array.isArray(listed.files))candidates.push(...listed.files);
        nextPageToken=typeof listed.nextPageToken==='string'?listed.nextPageToken:undefined;
        if(!nextPageToken)break;
      }
      const legacy=legacySheetId(await read());
      for(const id of new Set([current?.resource_id,legacy].filter((id):id is string=>typeof id==='string'&&/^[A-Za-z0-9_-]{15,256}$/.test(id)))){
        if(candidates.some(file=>file.id===id))continue;
        try{const file=await googleJson('https://www.googleapis.com/drive/v3/files/'+id+'?fields=id,name,createdTime,ownedByMe,trashed,mimeType',access);if(file.id===id&&file.ownedByMe===true&&file.trashed===false&&file.mimeType==='application/vnd.google-apps.spreadsheet')candidates.push(file);}catch{/* No access: never fabricate an entry. */}
      }
      const files:{id:string;name:string;created:string}[]=[];
      for(let i=0;i<candidates.length;i+=4){
        const batch=await Promise.all(candidates.slice(i,i+4).map(async(file:any)=>{
          if(typeof file.id!=='string'||!/^[A-Za-z0-9_-]{15,256}$/.test(file.id)||typeof file.name!=='string'||typeof file.createdTime!=='string')return null;
          try{
            const book=await googleJson('https://sheets.googleapis.com/v4/spreadsheets/'+file.id+'?fields='+encodeURIComponent('spreadsheetId,developerMetadata,sheets(properties(sheetId,title,hidden),developerMetadata)'),access);
            assertPremiumOwnership(book,file.id,await premiumIdentity(file.id));
            return {id:file.id,name:file.name,created:file.createdTime};
          }catch{return null;}
        }));
        files.push(...batch.filter((v):v is NonNullable<typeof v>=>v!==null));
      }
      return reply({files,activeId:current?.sheet_attached!==false?current?.resource_id??null:null,limited:!!nextPageToken});
    }
    if(body.action==='sheets_select'){
      if(!productionDelivery||typeof body.id!=='string'||!/^[A-Za-z0-9_-]{15,256}$/.test(body.id)||(body.expectedResource!==null&&(typeof body.expectedResource!=='string'||!/^[A-Za-z0-9_-]{15,256}$/.test(body.expectedResource))))return reply({error:'invalid_sheet_selection'},400);
      const id=body.id,existing=await get('sheets');
      if((existing?.resource_id??null)!==body.expectedResource||(existing&&existing.state!=='ready'))return reply({error:'sheet_selection_changed'},409);
      const access=await token(),locked=await claim('sheets');
      if(!locked)return reply({error:'delivery_needs_review'},409);
      if((locked.resource_id??null)!==body.expectedResource){await finish('sheets','ready',locked.resource_id,locked.revision);return reply({error:'sheet_selection_changed'},409);}
      try{
        const file=await googleJson('https://www.googleapis.com/drive/v3/files/'+id+'?fields=id,name,ownedByMe,trashed,mimeType,capabilities(canEdit)',access);
        if(file.id!==id||file.ownedByMe!==true||file.trashed!==false||file.mimeType!=='application/vnd.google-apps.spreadsheet'||file.capabilities?.canEdit!==true||typeof file.name!=='string')throw Error('sheet_not_owned');
        const book=await googleJson('https://sheets.googleapis.com/v4/spreadsheets/'+id+'?fields='+encodeURIComponent(premiumFields),access);
        assertPremiumOwnership(book,id,await premiumIdentity(id));
        const changed=await lockedGoogle(async c=>{
          await c.queryObject`select pg_advisory_xact_lock(hashtext(${id}),hashtext('spenddesk-workbook-adoption'))`;
          const conflict=await c.queryObject<{conflict:boolean}>`select exists(select 1 from private.spenddesk_qa_delivery where resource_id=${id} and user_id<>${userId} and kind in ('sheets','managed_sheets_pilot')) or exists(select 1 from public.user_workspaces where user_id<>${userId} and workspace->'activeSheet'->>'id'=${id}) as conflict`;
          if(conflict.rows[0]?.conflict!==false)return false;
          const changed=await c.queryObject`update private.spenddesk_qa_delivery set resource_id=${id},sheet_title=${file.name},sheet_attached=true,state='ready',revision=case when resource_id=${id} then revision else null end,confirmed_at=case when resource_id=${id} then confirmed_at else null end,updated_at=now() where user_id=${userId} and kind=${sheetsKind} and state='busy' returning resource_id`;
          return changed.rows.length===1;
        });
        if(!changed)throw Error('sheet_selection_conflict');
        return reply({selected:true,id});
      }catch{await finish('sheets','ready',locked.resource_id,locked.revision);return reply({error:'sheet_selection_unconfirmed'},409);}
    }
    if(body.action==='sheets_trash'){
      if(!productionDelivery||body.confirm!==true||typeof body.expectedResource!=='string'||!/^[A-Za-z0-9_-]{15,}$/.test(body.expectedResource))return reply({error:'invalid_sheet_selection'},400);
      const existing=await get('sheets');
      if(existing?.resource_id!==body.expectedResource||existing.state!=='ready')return reply({error:'sheet_selection_changed'},409);
      const access=await token(),locked=await claim('sheets');
      if(!locked)return reply({error:'delivery_needs_review'},409);
      const id=locked.resource_id;
      if(!id||id!==body.expectedResource){await finish('sheets','ready',id,locked.revision);return reply({error:'sheet_selection_changed'},409);}
      let attempted=false;
      try{
        const conflict=await lockedGoogle(async c=>(await c.queryObject<{conflict:boolean}>`select exists(select 1 from private.spenddesk_qa_delivery where resource_id=${id} and user_id<>${userId} and kind in ('sheets','managed_sheets_pilot')) or exists(select 1 from public.user_workspaces where user_id<>${userId} and workspace->'activeSheet'->>'id'=${id}) as conflict`).rows[0]?.conflict);
        if(conflict!==false)throw Error('sheet_shared_with_other_account');
        const fileUrl='https://www.googleapis.com/drive/v3/files/'+id;
        const file=await googleJson(fileUrl+'?fields=id,ownedByMe,trashed,mimeType,capabilities(canTrash)',access);
        if(file.id!==id||file.ownedByMe!==true||file.trashed!==false||file.mimeType!=='application/vnd.google-apps.spreadsheet'||file.capabilities?.canTrash!==true)throw Error('sheet_not_owned');
        const book=await googleJson('https://sheets.googleapis.com/v4/spreadsheets/'+id+'?fields='+encodeURIComponent(premiumFields),access);
        assertPremiumOwnership(book,id,await premiumIdentity(id));
        attempted=true;
        await googleJson(fileUrl+'?fields=id,trashed',access,'PATCH',{trashed:true});
        const result=await googleJson(fileUrl+'?fields=id,trashed',access);
        if(result.id!==id||result.trashed!==true)throw Error('trash_not_confirmed');
        await lockedGoogle(async c=>{await c.queryObject`update private.spenddesk_qa_delivery set state='ready',resource_id=null,revision=null,confirmed_at=null,auto_enabled=false,sheet_attached=false,updated_at=now() where user_id=${userId} and kind=${sheetsKind} and resource_id=${id} and state='busy'`;});
        return reply({trashed:true});
      }catch{await finish('sheets',attempted?'review':'ready',id,locked.revision);return reply({error:'sheet_trash_unconfirmed'},409);}
    }
    if(body.action==='sheets_attachment'){
      if(typeof body.attached!=='boolean')return reply({error:'invalid_sheet_attachment'},400);
      const existing=await get('sheets');
      if(!existing?.resource_id||!/^[A-Za-z0-9_-]{15,}$/.test(existing.resource_id))return reply({error:'managed_sheet_required'},409);
      if(body.attached){
        const access=await token();
        const fields=managed?encodeURIComponent(premiumFields):'sheets(properties(sheetId,title))';
        const actual=await googleJson('https://sheets.googleapis.com/v4/spreadsheets/'+existing.resource_id+'?fields='+fields,access);
        if(managed){
          assertPremiumOwnership(actual,existing.resource_id,await premiumIdentity(existing.resource_id));
        }else if(!MIRROR_TABS.every((title,i)=>actual.sheets?.some((tab:any)=>tab.properties?.sheetId===100+i&&tab.properties?.title===title))){
          return reply({error:'managed_tab_missing'},409);
        }
      }
      const updated=await lockedGoogle(async c=>(await c.queryObject<{sheet_attached:boolean}>`
        update private.spenddesk_qa_delivery set sheet_attached=${body.attached},auto_enabled=false,updated_at=now()
        where user_id=${userId} and kind=${sheetsKind} and resource_id=${existing.resource_id} and state='ready' returning sheet_attached`).rows[0]);
      return updated?reply({attached:updated.sheet_attached}):reply({error:'delivery_needs_review'},409);
    }
    if(body.action==='sheets_rename'){
      if(!validManagedTitle(body.title))return reply({error:'invalid_sheet_title'},400);
      const title=body.title.trim(), access=await token(), locked=await claim('sheets');
      if(!locked)return reply({error:'delivery_needs_review'},409);
      const id=locked.resource_id;
      if(!id||!/^[A-Za-z0-9_-]{15,}$/.test(id)){await finish('sheets','ready',id,locked.revision);return reply({error:'managed_sheet_required'},409);}
      try{
        const endpoint='https://sheets.googleapis.com/v4/spreadsheets/'+id;
        if(managed){
          const actual=await googleJson(endpoint+'?fields='+encodeURIComponent(premiumFields),access);
          assertPremiumOwnership(actual,id,await premiumIdentity(id));
        }
        await googleJson(endpoint+':batchUpdate',access,'POST',
          {requests:[{updateSpreadsheetProperties:{properties:{title},fields:'title'}}]});
        await withSecureDatabase(config,async c=>{await c.queryObject`update private.spenddesk_qa_delivery set sheet_title=${title},state='ready',updated_at=now()
          where user_id=${userId} and kind=${sheetsKind} and resource_id=${id} and state='busy'`;});
        return reply({title});
      }catch{await finish('sheets','ready',id,locked.revision);return reply({error:'rename_unconfirmed'},502);}
    }
    if(body.action==='sheets_auto'||body.action==='telegram_auto'){
      if(typeof body.enabled!=='boolean')return reply({error:'invalid_preference'},400);
      const kind:Kind=body.action==='sheets_auto'?'sheets':'telegram';
      if(kind==='sheets'&&body.enabled&&(await get(kind))?.state==='review'&&await recoverReviewedSheet()==='review')return reply({error:'delivery_needs_review'},409);
      const old=await get(kind);
      if(body.enabled&&kind==='sheets'&&(!old?.resource_id||old.sheet_attached===false))return reply({error:'create_test_sheet_first'},409);
      if(body.enabled&&kind==='telegram'){const l=await link();if(!l||l.alerts_enabled!==true)return reply({error:'link_and_enable_telegram_first'},409);}
      const current=await read();const saved=await setAuto(kind,body.enabled,current===null?null:await hash(current),current);
      return saved?reply({enabled:saved.auto_enabled}):reply({error:'delivery_needs_review'},409);
    }
    const syncSheet=async(current:any,revision:string,automatic:boolean,repairPremium=false)=>{
      let old=await get('sheets');
      if(!automatic&&old?.state==='review'){const recovery=await recoverReviewedSheet();if(recovery==='review')return 'review';old=await get('sheets');if(recovery==='installed'&&old?.revision===revision)return 'synced';}
      if(!old?.resource_id||old.sheet_attached===false||(automatic&&!old.auto_enabled))return 'disabled';
      if(old.state!=='ready')return old.state==='busy'?'retry_required':'review';
      if(!repairPremium&&old.revision===revision&&(!productionDelivery||automatic))return 'already_synced';
      const preview=buildSheetsPreview(rows(current));if(preview.warnings.length)return 'ledger_review';
      const credential=await sheetCredential();
      if('error' in credential)return credential.error==='token_unavailable'?'retry_required':'unavailable';
      const access=credential.token;const locked=await claim('sheets');if(!locked)return 'retry_required';
      const id=locked.resource_id;
      if(!id||!/^[A-Za-z0-9_-]{15,}$/.test(id)){await finish('sheets','review',id,locked.revision);return 'review';}
      if(locked.sheet_attached===false){await finish('sheets','ready',id,locked.revision);return 'disabled';}
      if(!repairPremium&&locked.revision===revision&&(!productionDelivery||automatic)){await finish('sheets','ready',id,revision);return 'already_synced';}
      try{
        const actual=await read();if(await hash(actual)!==revision){await finish('sheets','ready',id,locked.revision);return 'cloud_changed';}
        if(automatic&&!locked.auto_enabled){await finish('sheets','ready',id,locked.revision);return 'disabled';}
        const endpoint='https://sheets.googleapis.com/v4/spreadsheets/'+id;
        const sheet=await googleJson(endpoint+'?fields='+encodeURIComponent(premiumFields),access);
        if(productionDelivery&&!repairPremium&&locked.revision===revision&&assertPremiumOwnership(sheet,id,await premiumIdentity(id)).version===PREMIUM_TEMPLATE_VERSION){await finish('sheets','ready',id,revision);return 'already_synced';}
        let premium=managed;
        if(!managed)try{assertPremiumInstallAvailable(sheet,id);}catch{premium=true;}
        if(repairPremium&&!premium){await finish('sheets','ready',id,locked.revision);return 'not_installed';}
        const requests:any[]=[];
        if(premium){
          if(!premiumOrigin||!premiumEnabled){await finish('sheets','review',id,locked.revision);return 'review';}
          const now=new Date();
          try{requests.push(...planFullPremiumRefresh(rows(current),sheet,id,await premiumIdentity(id),reportDay(now),now.toISOString(),PREMIUM_CATEGORY_CAPACITY,repairPremium,locked.revision===revision).requests);}
          catch{await finish('sheets',repairPremium?'ready':'review',id,locked.revision);return repairPremium?'repair_rejected':'review';}
        }else for(let i=0;i<preview.tabs.length;i++){
          const tab=preview.tabs[i];const props=sheet.sheets?.find((x:any)=>x.properties?.sheetId===100+i)?.properties;
          if(props?.title!==tab.title||!props.gridProperties)throw Error('managed_tab_missing');
          const r=Math.max(props.gridProperties.rowCount,tab.rows.length),c=Math.max(props.gridProperties.columnCount,tab.rows[0].length);
          if(!Number.isSafeInteger(r)||!Number.isSafeInteger(c)||r*c>2_000_000||c>100||r>100000)throw Error('grid_limit');
          if(r!==props.gridProperties.rowCount||c!==props.gridProperties.columnCount)requests.push({updateSheetProperties:{properties:{sheetId:100+i,gridProperties:{rowCount:r,columnCount:c}},fields:'gridProperties(rowCount,columnCount)'}});
          requests.push({updateCells:{range:{sheetId:100+i,startRowIndex:0,endRowIndex:r,startColumnIndex:0,endColumnIndex:c},rows:tab.rows.map(row=>({values:row.map(value=>({userEnteredValue:typeof value==='number'?{numberValue:value}:typeof value==='boolean'?{boolValue:value}:{stringValue:value}}))})),fields:'userEnteredValue'}});
        }
        if(new TextEncoder().encode(JSON.stringify({requests})).length>(premium?PREMIUM_REQUEST_MAX_BYTES:900000))throw Error('mirror_too_large');
        if(await hash(await read())!==revision){await finish('sheets','ready',id,locked.revision);return 'cloud_changed';}
        await googleJson(endpoint+':batchUpdate',access,'POST',{requests});
        if(premium&&assertPremiumOwnership(await googleJson(endpoint+'?fields='+encodeURIComponent(premiumFields),access),id,await premiumIdentity(id)).version!==PREMIUM_TEMPLATE_VERSION)throw Error('premium_version_unconfirmed');
        await lockedGoogle(async c=>{
          await c.queryObject`insert into private.spenddesk_qa_delivery_events(user_id,kind,event_key,status)
            values(${userId},${syncEvent},${id+':'+revision},'confirmed') on conflict do nothing`;
          await c.queryObject`update private.spenddesk_qa_delivery set state='ready',revision=${revision},confirmed_at=now(),updated_at=now()
            where user_id=${userId} and kind=${sheetsKind} and resource_id=${id} and state='busy'`;
        });return 'synced';
      }catch{await finish('sheets','ready',id,locked.revision);return 'retry_required';}
    };
    const notify=async(current:any,revision:string)=>{
      const old=await get('telegram');if(!old?.auto_enabled)return 'disabled';if(old.state!=='ready')return old.state==='busy'?'retry_required':'review';if(old.revision===revision)return 'already_sent';
      const l=await link();if(!l||l.alerts_enabled!==true||!(productionDelivery?/^\d{1,20}$/:/^-?\d{1,20}$/).test(String(l.chat_id)))return 'not_linked';
      const bot=Deno.env.get('TELEGRAM_BOT_TOKEN');if(!bot)return 'not_configured';
      const locked=await claim('telegram');if(!locked)return 'retry_required';
      if(!locked.auto_enabled||locked.revision===revision||await hash(await read())!==revision){await finish('telegram','ready',null,locked.revision);return 'skipped';}
      try{
        const currentLink=await link();if(!currentLink||currentLink.alerts_enabled!==true||String(currentLink.chat_id)!==String(l.chat_id)){await finish('telegram','ready',null,locked.revision);return 'not_linked';}
        const view=buildSheetsPreview(rows(current));if(view.warnings.length){await finish('telegram','ready',null,locked.revision);return 'ledger_review';}
        const summary=Object.fromEntries(view.tabs[2].rows.slice(1));const currency=typeof current.currency==='string'?current.currency:'LKR';
        const snapshot=await withSecureDatabase(config,async c=>(await c.queryObject<{snapshot:TelegramSnapshot}>`select private.spenddesk_telegram_snapshot(${JSON.stringify(current)}::jsonb) as snapshot`).rows[0].snapshot);
        const prefs={amounts:locked.telegram_amounts===true,language:locked.telegram_language==='தமிழ்'?'தமிழ்' as const:'English' as const};
        const messages=bankingMessages(prefs,locked.telegram_baseline??null,snapshot,{currency,cash:dashboardDailyWallet(rows(current).transactions,reportDay(new Date())).wallet,salary:summary['Total remaining salary']});
        // Send one bounded message for a confirmed save, preserving per-record
        // headings for ordinary changes; avoid flooding on a large restore.
        let msg=messages.join('\n\n');
        if(msg.length>3400)msg=prefs.language==='தமிழ்'?'<b>SpendDesk | பதிவுகள் புதுப்பிக்கப்பட்டன</b>\n\n'+messages.length+' பதிவுகள் புதுப்பிக்கப்பட்டன. விவரங்களைச் செயலியில் பார்க்கவும்.':'<b>SpendDesk | Records Updated</b>\n\n'+messages.length+' changes recorded. Open SpendDesk for details.';
        if(messages.length){
          const latest=await get('telegram'),destination=await link();
          if(!latest?.auto_enabled||latest.telegram_amounts!==locked.telegram_amounts||latest.telegram_language!==locked.telegram_language||!destination?.alerts_enabled||String(destination.chat_id)!==String(l.chat_id)){
            await finish('telegram','ready',null,locked.revision);return 'skipped';
          }
          const res=await fetch('https://api.telegram.org/bot'+bot+'/sendMessage',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({chat_id:String(l.chat_id),text:msg,parse_mode:'HTML'}),redirect:'error',signal:AbortSignal.timeout(20000)});
          const j=await res.json();if(!res.ok||j.ok!==true)throw Error('telegram_send_unconfirmed');
        }
        await withSecureDatabase(config,async c=>{await c.queryObject`update private.spenddesk_qa_delivery set state='ready',revision=${revision},telegram_baseline=${JSON.stringify(snapshot)}::jsonb,confirmed_at=case when ${messages.length>0} then now() else confirmed_at end,updated_at=now() where user_id=${userId} and kind='telegram' and state='busy'`;});
        return messages.length?'sent':'unchanged';
      }catch{await finish('telegram','review',null,revision);return 'review';}
    };
    if(body.action==='sheets_sync'||body.action==='sheets_retry'||body.action==='after_save'||body.action==='sheets_premium_refresh'){
      const repairPremium=body.action==='sheets_premium_refresh';
      if(repairPremium&&(!premiumOrigin||!premiumEnabled))return reply({error:'premium_activation_disabled'},403);
      const current=await read();if(!current)return reply({error:'workspace_missing'},409);
      const revision=await hash(current);
      if(body.expectedHash!==revision)return reply({error:'cloud_changed'},409);
      let sheets='unavailable';try{sheets=await syncSheet(current,revision,!repairPremium&&body.action!=='sheets_sync',repairPremium);}catch{/* independent delivery failure */}
      let telegram='not_requested';if(fullDelivery&&body.action==='after_save'){try{telegram=await notify(current,revision);}catch{telegram='review';}}
      return reply({revision,sheets,telegram});
    }
    if(body.action==='drive_upload'){
      const current=await read();if(!current||body.expectedHash!==await hash(current))return reply({error:'cloud_changed'},409);
      const data=body.backup;if(typeof data!=='string'||new TextEncoder().encode(data).length>2_000_000)return reply({error:'invalid_backup'},400);
      const envelope=JSON.parse(data);
      if(!isObj(envelope)||Object.keys(envelope).sort().join(',')!=='ciphertext,format,iv,salt,version'||envelope.format!=='spenddesk-ledger-backup'||envelope.version!==1||typeof envelope.salt!=='string'||typeof envelope.iv!=='string'||typeof envelope.ciphertext!=='string'||atob(envelope.salt).length!==16||atob(envelope.iv).length!==12||atob(envelope.ciphertext).length<17)return reply({error:'invalid_backup'},400);
      const access=await token();const locked=await claim('drive');if(!locked)return reply({error:'delivery_needs_review'},409);
      let resource=locked.resource_id;
      const operation=crypto.randomUUID();
      try{
        const boundary='sdqa-'+crypto.randomUUID();const metadata=JSON.stringify({name:(productionDelivery?'SpendDesk-':'SpendDesk-QA-')+new Date().toISOString().replace(/[:.]/g,'-')+'.json',mimeType:'application/json'});
        const r=await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id',{method:'POST',headers:{Authorization:'Bearer '+access,'Content-Type':'multipart/related; boundary='+boundary},body:'--'+boundary+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n'+metadata+'\r\n--'+boundary+'\r\nContent-Type: application/json\r\n\r\n'+data+'\r\n--'+boundary+'--',redirect:'error',signal:AbortSignal.timeout(30000)});
        const j=await r.json();if(!r.ok||typeof j.id!=='string'||!/^[A-Za-z0-9_-]{10,}$/.test(j.id))throw Error('drive_upload_unconfirmed');resource=j.id;
        const sha=await hash(data), byteCount=new TextEncoder().encode(data).length;
        await lockedGoogle(async c=>{
          await c.queryObject`insert into private.spenddesk_qa_backup_versions(user_id,resource_id,ciphertext_hash,byte_count,automatic)
            values(${userId},${resource},${sha},${byteCount},${body.automatic===true})`;
          await c.queryObject`update private.spenddesk_qa_delivery set state='ready',resource_id=${resource},revision=${body.expectedHash},confirmed_at=now(),updated_at=now()
            where user_id=${userId} and kind='drive' and state='busy'`;
        });
        const notification=await notifyPhase2('backup_success',operation).catch(()=> 'review');
        return reply({uploaded:true,notification});
      }catch{
        await finish('drive','review',locked.resource_id,locked.revision);
        await notifyPhase2('backup_failure',operation).catch(()=> 'review');
        return reply({error:'drive_upload_unconfirmed'},409);
      }
    }
    if(body.action==='drive_trash'){
      if(!productionDelivery||body.confirm!==true||typeof body.version!=='string'||body.version==='legacy'||!validBackupVersion(body.version))return reply({error:'invalid_backup_version'},400);
      const access=await token();
      // The owner-scoped manifest, never a client-supplied Drive ID, selects the file.
      // Serialize against upload/disconnect and preserve at least one confirmed backup.
      try{
        return await lockedGoogle(async c=>{
          const state=(await c.queryObject<State>`select state,resource_id,revision from private.spenddesk_qa_delivery where user_id=${userId} and kind='drive' for update`).rows[0];
          if(!state||state.state!=='ready')return reply({error:'delivery_needs_review'},409);
          const versions=(await c.queryObject<BackupVersion>`select id,resource_id,ciphertext_hash,byte_count,automatic,created_at from private.spenddesk_qa_backup_versions where user_id=${userId} order by created_at desc,id desc`).rows;
          const target=versions.find(v=>v.id===body.version);
          if(!target)return reply({error:'backup_not_available'},404);
          const safeId=(id:string)=>/^[A-Za-z0-9_-]{10,}$/.test(id);
          if(!safeId(target.resource_id)||versions.some(v=>v.id!==target.id&&v.resource_id===target.resource_id))return reply({error:'backup_not_available'},409);
          const inspect=async(id:string)=>googleJson('https://www.googleapis.com/drive/v3/files/'+id+'?fields=id,trashed,ownedByMe,mimeType,capabilities(canTrash)',access);
          let survivor:BackupVersion|undefined;
          for(const v of versions.filter(v=>v.id!==target.id&&v.ciphertext_hash&&safeId(v.resource_id)).slice(0,30)){
            try{const info=await inspect(v.resource_id);if(info.id===v.resource_id&&info.ownedByMe===true&&info.trashed===false&&info.mimeType==='application/json'){survivor=v;break;}}catch{/* never count inaccessible backups as a safe survivor */}
          }
          if(!survivor)return reply({error:'last_valid_backup_protected'},409);
          const info=await inspect(target.resource_id);
          if(info.id!==target.resource_id||info.ownedByMe!==true||info.mimeType!=='application/json')return reply({error:'backup_not_owned'},409);
          if(info.trashed!==true){
            if(info.capabilities?.canTrash!==true)return reply({error:'backup_not_owned'},409);
            await googleJson('https://www.googleapis.com/drive/v3/files/'+target.resource_id+'?fields=id,trashed',access,'PATCH',{trashed:true});
          }
          const confirmed=await inspect(target.resource_id);
          if(confirmed.id!==target.resource_id||confirmed.trashed!==true)throw Error('trash_not_confirmed');
          if(state.resource_id===target.resource_id){
            await c.queryObject`update private.spenddesk_qa_delivery set resource_id=${survivor.resource_id},revision=null,confirmed_at=${survivor.created_at},updated_at=now() where user_id=${userId} and kind='drive'`;
          }
          await c.queryObject`delete from private.spenddesk_qa_backup_versions where user_id=${userId} and id=${target.id}::uuid and resource_id=${target.resource_id}`;
          return reply({trashed:true,version:target.id});
        });
      }catch{return reply({error:'backup_trash_unconfirmed'},409);}
    }
    if(body.action==='drive_download'){
      if(body.version!==undefined&&!validBackupVersion(body.version))return reply({error:'invalid_backup_version'},400);
      const version=typeof body.version==='string'&&body.version!=='legacy'?await withSecureDatabase(config,async c=>(await c.queryObject<BackupVersion>`
        select resource_id,ciphertext_hash from private.spenddesk_qa_backup_versions where user_id=${userId} and id=${body.version}::uuid`).rows[0]):null;
      if(body.version&&body.version!=='legacy'&&!version)return reply({error:'backup_not_available'},409);
      const latest=version?null:await get('drive');
      const id=version?.resource_id??(latest?.state==='ready'?latest?.resource_id:null);
      if(!id||!/^[A-Za-z0-9_-]{10,}$/.test(id))return reply({error:'backup_not_available'},409);
      const manifest=version??await withSecureDatabase(config,async c=>(await c.queryObject<BackupVersion>`
        select ciphertext_hash from private.spenddesk_qa_backup_versions where user_id=${userId} and resource_id=${id}`).rows[0]);
      const access=await token();const r=await fetch('https://www.googleapis.com/drive/v3/files/'+id+'?alt=media',{headers:{Authorization:'Bearer '+access},redirect:'error',signal:AbortSignal.timeout(25000)});
      if(!r.ok)return reply({error:'backup_download_failed'},502);const data=await r.text();if(new TextEncoder().encode(data).length>2_000_000)return reply({error:'backup_too_large'},413);if(manifest?.ciphertext_hash&&await hash(data)!==manifest.ciphertext_hash)return reply({error:'backup_integrity_failed'},409);return reply({backup:data});
    }
    return reply({error:'invalid_action'},400);
  }catch{return reply({error:'request_unconfirmed'},502);}
}
