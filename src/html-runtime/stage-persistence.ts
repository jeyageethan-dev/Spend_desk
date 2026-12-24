import type { CloudWorkspace } from '../lib/cloudWorkspace';
import type { RuntimeWorkspace } from './contracts';
import { validateStageLedger } from './stage-ledger-validation';
import { projectStageWorkspace, stageClient } from './auth-stage';
import type { User } from '@supabase/supabase-js';

type Owner = Pick<User,'id'|'email'|'user_metadata'>;
const jsonCopy = <T>(v:T):T => JSON.parse(JSON.stringify(v));
const canonical = (v:unknown):string => {
  if(Array.isArray(v))return '['+v.map(canonical).join(',')+']';
  if(v!==null&&typeof v==='object')return '{'+Object.entries(v).filter(([,x])=>x!==undefined).sort(([a],[b])=>a.localeCompare(b)).map(([k,x])=>JSON.stringify(k)+':'+canonical(x)).join(',')+'}';
  return JSON.stringify(v) ?? 'null';
};
/** Compare JSON values without serializing large identical fields (receipts). */
export function sameSnapshot(a:unknown,b:unknown):boolean{
  if(a===b)return true;
  if(Array.isArray(a)||Array.isArray(b))return Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((v,i)=>sameSnapshot(v,b[i]));
  if(a!==null&&b!==null&&typeof a==='object'&&typeof b==='object'){
    const left=Object.entries(a).filter(([,v])=>v!==undefined),right=Object.entries(b).filter(([,v])=>v!==undefined);
    const other=b as Record<string,unknown>;
    return left.length===right.length&&left.every(([k,v])=>Object.prototype.hasOwnProperty.call(other,k)&&other[k]!==undefined&&sameSnapshot(v,other[k]));
  }
  return canonical(a)===canonical(b);
}
const deleted = (prior:string[]|undefined, before:{id:string}[], after:{id:string}[]) => {
  const active=new Set(after.map(x=>x.id));return [...new Set([...(prior||[]),...before.filter(x=>!active.has(x.id)).map(x=>x.id)])].filter(id=>!active.has(id));
};
export function buildStageCandidate(user:Owner, base:CloudWorkspace|null, draft:RuntimeWorkspace, now:number, copy=true):CloudWorkspace {
  const before=projectStageWorkspace(user,base);
  validateStageLedger(before,draft);
  const unchangedRaw=<T extends {id:string}>(old:T[],projected:T[],current:T[])=>{const raw=new Map(old.map(x=>[x.id,x]));const views=new Map(projected.map(x=>[x.id,x]));return current.map(x=>views.has(x.id)&&sameSnapshot(views.get(x.id),x)?raw.get(x.id)||x:x);};
  // Preserve all unrelated integration configuration, unknown fields, and historical data.
  const next:CloudWorkspace = {...(base||{version:1,updatedAt:0,alertPhone:'',telegramAlertConfig:{enabled:false,chatId:''},activeSheet:null,profile:draft.profile,currency:'LKR',dailyRefresh:true,categories:draft.categories,budgetConfig:draft.budget,transactions:[],lendItems:[]}),owner:user.email!.trim().toLowerCase(),updatedAt:now,transactions:unchangedRaw(base?.transactions||[],before.transactions,draft.transactions),lendItems:unchangedRaw(base?.lendItems||[],before.lendItems,draft.lendItems),deletedTxIds:deleted(base?.deletedTxIds,before.transactions,draft.transactions),deletedLendIds:deleted(base?.deletedLendIds,before.lendItems,draft.lendItems)};
  projectStageWorkspace(user,next);return copy?jsonCopy(next):next;
}
export type CommitResult = 'saved'|'already_saved'|'conflict';
export interface StageTransport { currentOwner():Promise<string|null>; compareAndSave(owner:string,base:CloudWorkspace|null,next:CloudWorkspace):Promise<CommitResult>; }
export function supabaseStageTransport(rpcName: 'spenddesk_compare_save_v203' | 'spenddesk_compare_save_qa_v2092' = 'spenddesk_compare_save_v203'):StageTransport {
  const c=stageClient();return {currentOwner:async()=>{const {data,error}=await c.auth.getUser();if(error)throw error;return data.user?.id||null;},compareAndSave:async(owner,base,next)=>{const {data,error}=await c.rpc(rpcName,{p_user_id:owner,p_expected:base,p_next:next});if(error)throw error;if(!['saved','already_saved','conflict'].includes(data))throw Error('Unexpected save acknowledgement.');return data as CommitResult;}};
}
/** QA canary: validated Edge Function rechecks the committed workspace and
 * salary/lending invariants before the existing account-scoped CAS RPC. */
export function validatedQAStageTransport():StageTransport {
  const c=stageClient();
  return {
    currentOwner:async()=>{const {data,error}=await c.auth.getUser();if(error)throw error;return data.user?.id||null;},
    compareAndSave:async(owner,base,next)=>{
      if(owner!=='936f0933-b7af-4824-a12e-c2f8bfac7d79')throw Error('QA account required.');
      const {data,error}=await c.functions.invoke('spenddesk-qa-integrations',{body:{action:'save',expected:base,next}});
      if(error)throw error;
      if(!['saved','already_saved','conflict'].includes(data?.result))throw Error('Unexpected validated save acknowledgement.');
      return data.result as CommitResult;
    },
  };
}
/** Candidate transport only after the verified capability probe. Never calls QA delivery APIs. */
export function validatedWorkspaceCandidateTransport(
  endpoint: 'spenddesk-workspace-candidate' | 'spenddesk-workspace-qa-canary' = 'spenddesk-workspace-candidate',
):StageTransport{
  const c=stageClient();
  const currentOwner=async()=>{const {data,error}=await c.auth.getUser();if(error)throw error;return data.user?.id||null;};
  return {currentOwner,compareAndSave:async(owner,base,next)=>{
    if(await currentOwner()!==owner)throw Error('Account changed.');
    const {data,error}=await c.functions.invoke(endpoint,{body:{action:'save',expected:base,next}});
    if(error||!['saved','already_saved','conflict'].includes(data?.result))throw Error('Save not confirmed.');
    if(await currentOwner()!==owner)throw Error('Account changed.');
    return data.result as CommitResult;
  }};
}
/** Compare-and-save commit. Retries reuse the identical snapshot after uncertain acknowledgement. */
export class StagePersistence {
  private pending:CloudWorkspace|null=null;
  private inFlight=false;
  constructor(private readonly user:Owner,private base:CloudWorkspace|null,private readonly transport:StageTransport) {this.base=jsonCopy(base);}
  getConfirmedSnapshot():CloudWorkspace|null {return jsonCopy(this.base);}
  hasChanges(draft:RuntimeWorkspace):boolean {const original=projectStageWorkspace(this.user,this.base);return !sameSnapshot(original.transactions,draft.transactions)||!sameSnapshot(original.lendItems,draft.lendItems);}
  async commit(draft:RuntimeWorkspace):Promise<CommitResult|'unchanged'> {
    if(this.inFlight)throw Error('Save is already running.');this.inFlight=true;
    try {
      if(await this.transport.currentOwner()!==this.user.id)throw Error('Account changed.');
      if(!this.pending&&!this.hasChanges(draft))return 'unchanged';
      const candidate=buildStageCandidate(this.user,this.base,draft,this.pending?.updatedAt??Date.now());
      if(this.pending&&!sameSnapshot(candidate,this.pending))throw Error('Resolve the previous save before editing or reloading.');
      this.pending=candidate;
      const status=await this.transport.compareAndSave(this.user.id,this.base,candidate);
      if(await this.transport.currentOwner()!==this.user.id)throw Error('Account changed during save.');
      if(status==='saved'||status==='already_saved'){this.base=jsonCopy(candidate);this.pending=null;}
      if(status==='conflict')this.pending=null;
      return status;
    } finally {this.inFlight=false;}
  }
}
