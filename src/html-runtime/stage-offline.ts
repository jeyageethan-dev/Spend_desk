/** V2.04 local staging journal. Never sends writes to the live database. */
import type { CloudWorkspace } from '../lib/cloudWorkspace';
import type { RuntimeWorkspace } from './contracts';
import type { User } from '@supabase/supabase-js';
import { projectStageWorkspace, stageClient } from './auth-stage';
import { buildStageCandidate, sameSnapshot } from './stage-persistence';

type Owner = Pick<User,'id'|'email'|'user_metadata'>;
type Rows = Pick<RuntimeWorkspace,'transactions'|'lendItems'>;
type Journal = { version:1; ownerId:string; baseHash:string; savedAt:number; baseRows?:Rows } & Rows;
export type StorageLike = Pick<Storage,'getItem'|'setItem'|'removeItem'>;
const canonical=(v:unknown):string=>Array.isArray(v)?'['+v.map(canonical).join(',')+']':v!==null&&typeof v==='object'?'{'+Object.entries(v).filter(([,x])=>x!==undefined).sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,x])=>JSON.stringify(k)+':'+canonical(x)).join(',')+'}':JSON.stringify(v)??'null';
export async function snapshotHash(remote:CloudWorkspace|null):Promise<string>{
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(canonical(remote)));
  return Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,'0')).join('');
}
export const draftKey=(id:string)=>'spenddesk:v204:draft:'+id;
const equalRows=<T extends {id:string}>(a:T[],b:T[]):boolean=>{
  if(a===b)return true;if(a.length!==b.length)return false;
  const map=new Map(b.map(row=>[row.id,row]));
  return map.size===b.length&&new Set(a.map(row=>row.id)).size===a.length&&a.every(row=>map.has(row.id)&&sameSnapshot(row,map.get(row.id)));
};
export const sameLedgerRows=(a:Rows,b:Rows)=>equalRows(a.transactions,b.transactions)&&equalRows(a.lendItems,b.lendItems);
const ledgerRows=(w:Rows):Rows=>({transactions:w.transactions,lendItems:w.lendItems});
/** Three-way merge by stable ID. A remote deletion is not a local edit, and
 * conflicting changes to the same record are never guessed or overwritten. */
export function mergeStageRows(base:Rows,local:Rows,remote:Rows):Rows|null{
  const merge=<T extends {id:string}>(before:T[],draft:T[],cloud:T[]):T[]|null=>{
    const b=new Map(before.map(x=>[x.id,x])),l=new Map(draft.map(x=>[x.id,x])),r=new Map(cloud.map(x=>[x.id,x]));
    if(b.size!==before.length||l.size!==draft.length||r.size!==cloud.length)return null;
    const ids=new Set([...r.keys(),...l.keys(),...b.keys()]);const out:T[]=[];
    for(const id of ids){const original=b.get(id),left=l.get(id),right=r.get(id);
      const localChanged=canonical(left)!==canonical(original),remoteChanged=canonical(right)!==canonical(original);
      if(localChanged&&remoteChanged&&canonical(left)!==canonical(right))return null;
      const value=localChanged?left:right;if(value)out.push(value);
    }
    return out;
  };
  const transactions=merge(base.transactions,local.transactions,remote.transactions),lendItems=merge(base.lendItems,local.lendItems,remote.lendItems);
  return transactions&&lendItems?{transactions,lendItems}:null;
}
export const recoveryDraftPrefix=(id:string)=>draftKey(id)+':recovery:';
export function latestRecoveryDraft(ownerId:string,storage:Storage):string|null{
  const prefix=recoveryDraftPrefix(ownerId);const keys:string[]=[];
  for(let i=0;i<storage.length;i++){const key=storage.key(i);if(key?.startsWith(prefix))keys.push(key);}
  return keys.sort().at(-1)||null;
}
export class StageOfflineJournal {
  private raw:string|null;
  private record:Journal|null=null;
  private revision=0;
  readonly conflict:boolean;
  readonly legacyConflict:boolean;
  constructor(private user:Owner,private base:CloudWorkspace|null,private baseHash:string,private storage:StorageLike,previous?:{hash:string;rows:Rows}){
    this.raw=storage.getItem(draftKey(user.id));
    if(this.raw!==null){
      const r=JSON.parse(this.raw) as Journal;
      if(!r||r.version!==1||r.ownerId!==user.id||! /^[0-9a-f]{64}$/.test(r.baseHash)||!Number.isFinite(r.savedAt)||!Array.isArray(r.transactions)||!Array.isArray(r.lendItems))throw Error('Local draft needs review; it has not been removed.');
      this.record=r;
      // Validate without applying remote tombstones to locally retained draft rows.
      const defaults=buildStageCandidate(user,base,projectStageWorkspace(user,base),0);
      projectStageWorkspace(user,{...defaults,transactions:r.transactions,lendItems:r.lendItems,deletedTxIds:[],deletedLendIds:[]});
      if(new Set(r.transactions.map(t=>t.id)).size!==r.transactions.length||new Set(r.lendItems.map(l=>l.id)).size!==r.lendItems.length)throw Error('Duplicate IDs in local draft.');
    }
    // Reconcile equal ledgers regardless of array order. Otherwise replay only
    // independent row changes against a known baseline; legacy drafts with
    // no baseline stay intact for explicit recovery.
    if(this.record&&this.record.baseHash!==baseHash){
      const confirmed=projectStageWorkspace(user,base);
      if(sameLedgerRows(this.record,confirmed)){
        this.check();this.storage.removeItem(draftKey(user.id));this.raw=null;this.record=null;
      }else{
        const baseline=this.record.baseRows??(previous?.hash===this.record.baseHash?previous.rows:undefined);
        if(baseline&&Array.isArray(baseline.transactions)&&Array.isArray(baseline.lendItems)){
          let merged:Rows|null=null;
          try{
            merged=mergeStageRows(baseline,this.record,confirmed);
            if(merged)buildStageCandidate(user,base,{...confirmed,...merged},this.record.savedAt);
          }catch{merged=null;}
          if(merged){
            this.check();
            if(sameLedgerRows(merged,confirmed)){this.storage.removeItem(draftKey(user.id));this.raw=null;this.record=null;}
            else{const next:Journal={...this.record,...merged,baseHash,baseRows:ledgerRows(confirmed)};const raw=JSON.stringify(next);this.storage.setItem(draftKey(user.id),raw);this.raw=raw;this.record=next;this.revision++;}
          }
        }
      }
    }
    this.conflict=!!this.record&&this.record.baseHash!==baseHash;
    this.legacyConflict=this.conflict&&!this.record?.baseRows&&previous?.hash!==this.record?.baseHash;
    if(this.record&&!this.conflict)buildStageCandidate(user,base,this.restore(projectStageWorkspace(user,base)),this.record.savedAt);
  }
  get hasDraft(){return this.record!==null;}
  get draftRevision(){return this.revision;}
  restore(workspace:RuntimeWorkspace):RuntimeWorkspace{return this.record?{...workspace,transactions:this.record.transactions,lendItems:this.record.lendItems}:workspace;}
  private check(){if(this.storage.getItem(draftKey(this.user.id))!==this.raw)throw Error('Draft changed in another tab. Reload before editing.');}
  save(workspace:RuntimeWorkspace){
    if(this.conflict)throw Error('Cloud changed. Export or discard the retained draft before editing.');
    this.check();
    buildStageCandidate(this.user,this.base,workspace,Date.now(),false);
    const original=projectStageWorkspace(this.user,this.base);
    if(sameLedgerRows(workspace,original)){this.discard();return;}
    // Keep only ledger rows, not the full cloud snapshot or integration credentials.
    const record:Journal={version:1,ownerId:this.user.id,baseHash:this.baseHash,savedAt:Date.now(),baseRows:ledgerRows(original),transactions:workspace.transactions,lendItems:workspace.lendItems};
    // Full candidate validation above is retained; only the unnecessary copy is skipped.
    const raw=JSON.stringify(record);this.storage.setItem(draftKey(this.user.id),raw);this.raw=raw;this.record=JSON.parse(raw);this.revision++;
  }
  discard(){this.check();this.storage.removeItem(draftKey(this.user.id));this.raw=null;this.record=null;this.revision++;}
  archive(){if(!this.record||!this.raw)throw Error('No local draft.');this.check();const key=recoveryDraftPrefix(this.user.id)+String(Date.now()).padStart(16,'0')+':'+crypto.randomUUID();this.storage.setItem(key,this.raw);if(this.storage.getItem(key)!==this.raw)throw Error('Unable to verify recovery copy.');this.discard();return key;}
  /** Old journals lack a verified ancestor. Preserve their exact bytes before
   * reopening the verified cloud; never infer deletions from an unknown base. */
  recoverLegacyConflict():StageOfflineJournal{
    if(!this.legacyConflict)return this;
    this.archive();
    return new StageOfflineJournal(this.user,this.base,this.baseHash,this.storage);
  }
  exportJson(){if(!this.record)throw Error('No local draft.');return JSON.stringify(this.record,null,2);}
}
/** Same-origin, same-account exclusive editor. No unsafe fallback if Web Locks is missing. */
export async function acquireDraftLock(ownerId:string,slot=''):Promise<()=>void>{
  if(!navigator.locks)throw Error('This browser cannot safely lock a local draft. Use read-only staging.');
  return new Promise((resolve,reject)=>{
    void navigator.locks.request(draftKey(ownerId)+slot,{ifAvailable:true},async lock=>{
      if(!lock){reject(Error('This account already has a draft open in another tab.'));return;}
      await new Promise<void>(release=>resolve(release));
    }).catch(reject);
  });
}
/** If an exclusive editor cannot be acquired, allow only a verified cloud preview.
 * Never steal a lock or read/modify another tab's local journal. */
export async function tryAcquireDraftLock(ownerId:string,slot=''):Promise<(()=>void)|null>{
  try{return await acquireDraftLock(ownerId,slot);}catch{return null;}
}
/** Each editable tab has its own persistent journal. The lock protects only
 * that journal, not the account; server CAS and three-way merge protect cloud.
 * Duplicated tabs can copy sessionStorage, so always verify slot ownership.
 * A new tab may recover an abandoned journal only after acquiring its lock. */
export function tabDraftStorage(ownerId:string,slot:string,storage:StorageLike):StorageLike{
 const base=draftKey(ownerId),key=(k:string)=>k===base?base+slot:k;
 return {getItem:k=>storage.getItem(key(k)),setItem:(k,v)=>storage.setItem(key(k),v),removeItem:k=>storage.removeItem(key(k))};
}
export async function openTabDraft(ownerId:string,storage:Storage=localStorage,session:Storage=sessionStorage):Promise<{release:()=>void;storage:StorageLike}|null>{
 if(!navigator.locks)return null;
 const base=draftKey(ownerId),sessionKey=base+':tab-slot';
 const valid=(s:string)=>s===''||/^:tab:[0-9a-f-]{36}$/.test(s);
 const preferred=session.getItem(sessionKey);
 const slots:string[]=[];
 if(preferred!==null&&valid(preferred))slots.push(preferred);
 // Recover abandoned unsynced journals without touching any live tab.
 for(let i=0;i<storage.length;i++){const key=storage.key(i);if(key?.startsWith(base+':tab:')){const slot=key.slice(base.length);if(valid(slot))slots.push(slot);}}
 slots.push('',':tab:'+crypto.randomUUID());
 for(const slot of new Set(slots)){
  const release=await tryAcquireDraftLock(ownerId,slot);if(!release)continue;
  try{session.setItem(sessionKey,slot);return {release,storage:tabDraftStorage(ownerId,slot,storage)};}catch(error){release();throw error;}
 }
 return null;
}
let watchSequence=0;
export type RemoteNotice='checking'|'current'|'changed'|'offline'|'unavailable';
/** Events are invalidation hints only, never authoritative workspace payloads. */
export function watchStageRemote(user:Owner,baseHash:string,notice:(state:RemoteNotice, snapshot?:{remote:CloudWorkspace|null;workspace:RuntimeWorkspace;hash:string})=>void){
  const c=stageClient();let disposed=false,running=false,again=false,subscribed=false,checked=false,lastChecked=0;let timer:ReturnType<typeof setInterval>|undefined;
  const report=(s:RemoteNotice,snapshot?:{remote:CloudWorkspace|null;workspace:RuntimeWorkspace;hash:string})=>{if(!disposed)notice(s,snapshot);};
  const check=async()=>{
    if(disposed)return;if(running){again=true;return;}if(!navigator.onLine){report('offline');return;}
    running=true;if(!checked)report('checking');
    try{
      const first=await c.auth.getUser();if(first.error||first.data.user?.id!==user.id)throw Error('Account changed or unverified');
      const {data,error}=await c.from('user_workspaces').select('workspace').eq('user_id',user.id).maybeSingle();if(error)throw error;
      const last=await c.auth.getUser();if(last.error||last.data.user?.id!==user.id)throw Error('Account changed or unverified');
      const remote=(data?.workspace??null) as CloudWorkspace|null;const workspace=projectStageWorkspace(user,remote);
      const hash=await snapshotHash(remote);
      report(navigator.onLine?(hash===baseHash?'current':'changed'):'offline',navigator.onLine?{remote,workspace,hash}:undefined);
    }catch{report(navigator.onLine?'unavailable':'offline');}finally{checked=true;lastChecked=Date.now();running=false;if(again&&!disposed){again=false;void check();}}
  };
  const channel=c.channel('stage-v204:'+user.id+':'+(++watchSequence))
    .on('postgres_changes',{event:'*',schema:'public',table:'user_workspaces',filter:'user_id=eq.'+user.id},()=>void check())
    .subscribe(status=>{
      subscribed=status==='SUBSCRIBED';if(subscribed)void check();
      // If the event stream drops, verify through the authenticated workspace read.
      if(!running&&(status==='CHANNEL_ERROR'||status==='TIMED_OUT'||status==='CLOSED'))void check();
    });
  const offline=()=>report('offline');const visible=()=>{if(document.visibilityState==='visible')void check();};
  window.addEventListener('online',check);window.addEventListener('offline',offline);window.addEventListener('focus',visible);document.addEventListener('visibilitychange',visible);
  // Reconcile missed events (including DELETE filter limitations) while visible.
  timer=setInterval(()=>{if(Date.now()-lastChecked>=(subscribed?15000:3000))visible();},3000);void check();
  return ()=>{disposed=true;clearInterval(timer);window.removeEventListener('online',check);window.removeEventListener('offline',offline);window.removeEventListener('focus',visible);document.removeEventListener('visibilitychange',visible);void c.removeChannel(channel);};
}
