// Release candidate only. A verified auth identity is supplied by the server, never by the request body.
import { validateStageLedger } from '../spenddesk-qa-integrations/validation.ts';
import { applyCategoryChange } from '../spenddesk-qa-integrations/category-settings.ts';
import type { Transaction, LendItem } from '../spenddesk-qa-integrations/finance.ts';
type Rows={transactions:Transaction[];lendItems:LendItem[]};
type Obj=Record<string,any>;
const canon=(v:any):string=>Array.isArray(v)?'['+v.map(canon).join(',')+']':v!==null&&typeof v==='object'?'{'+Object.keys(v).filter(k=>v[k]!==undefined).sort().map(k=>JSON.stringify(k)+':'+canon(v[k])).join(',')+'}':JSON.stringify(v)??'null';
const hash=async(v:any)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(canon(v)))),b=>b.toString(16).padStart(2,'0')).join('');
const same=(a:any,b:any)=>canon(a)===canon(b);
const isObj=(v:any):v is Obj=>!!v&&typeof v==='object'&&!Array.isArray(v);
const isId=(v:any)=>typeof v==='string'&&v.length>0&&v.length<=256;
const validDate=(v:any)=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!Number.isNaN(Date.parse(v));
const money=(v:any)=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&Number.isSafeInteger(Math.round(v*100))&&Math.abs(v*100-Math.round(v*100))<0.00001;
function rows(w:any,email:string):Rows{
  if(w===null)return{transactions:[],lendItems:[]};
  if(!isObj(w)||w.version!==1||(w.owner!==undefined&&(typeof w.owner!=='string'||w.owner.trim().toLowerCase()!==email))||!Array.isArray(w.transactions)||!Array.isArray(w.lendItems)||!Array.isArray(w.categories)||!isObj(w.budgetConfig))throw Error('invalid_workspace');
  const txDel=w.deletedTxIds??[],loanDel=w.deletedLendIds??[];
  if(!Array.isArray(txDel)||!Array.isArray(loanDel)||!txDel.every(isId)||!loanDel.every(isId))throw Error('invalid_tombstones');
  if(w.transactions.some((t:any)=>!isObj(t)||!isId(t.id))||w.lendItems.some((l:any)=>!isObj(l)||!isId(l.id)))throw Error('invalid_records');
  const tx=w.transactions.filter((t:any)=>!txDel.includes(t.id));
  const loans=w.lendItems.filter((l:any)=>!loanDel.includes(l.id));
  if(tx.some((t:any)=>!validDate(t.date)||!money(t.amount)||typeof t.category!=='string'||!['cash_added','cash_expense','card_expense'].includes(t.type)||!['Cash','Card','Bank Transfer'].includes(t.paymentMethod))||loans.some((l:any)=>!validDate(l.date)||!money(l.amount)||typeof l.personName!=='string'||!['lent','borrowed'].includes(l.type)||!['pending','settled'].includes(l.status)))throw Error('invalid_records');
  return {transactions:tx.map((t:any)=>({...t,notes:typeof t.notes==='string'?t.notes:'',time:typeof t.time==='string'&&/^\d{1,2}:\d{2}$/.test(t.time)?t.time:undefined})),lendItems:loans};
}
function validateNext(before:any,next:any,email:string){
  if(!isObj(next)||next.owner!==email||!Number.isSafeInteger(next.updatedAt)||next.updatedAt<0||new TextEncoder().encode(JSON.stringify(next)).length>2_000_000)throw Error('invalid_workspace');
  const mutable=new Set(['owner','updatedAt','transactions','lendItems','deletedTxIds','deletedLendIds']);
  const metadata=(x:Obj)=>Object.fromEntries(Object.entries(x).filter(([k])=>!mutable.has(k)));
  if(before&&!same(metadata(before),metadata(next)))throw Error('unrelated_settings_change');
  if(!before){
    const keys=new Set(['version','owner','updatedAt','transactions','lendItems','deletedTxIds','deletedLendIds','profile','currency','dailyRefresh','categories','budgetConfig','alertPhone','telegramAlertConfig','activeSheet']);
    if(Object.keys(next).some(k=>!keys.has(k))||!isObj(next.profile)||next.profile.email!==email||typeof next.profile.name!=='string'||next.profile.name.length>100||next.activeSheet!==null||next.alertPhone!==''||!same(next.telegramAlertConfig,{enabled:false,chatId:''})||next.currency!=='LKR'||next.dailyRefresh!==true)throw Error('invalid_new_workspace');
  }
  validateStageLedger(rows(before,email),rows(next,email));
  if(new Set(next.transactions.map((x:any)=>x.id)).size!==next.transactions.length||new Set(next.lendItems.map((x:any)=>x.id)).size!==next.lendItems.length)throw Error('duplicate_records');
}

function emptyWorkspace(email: string) {
  return {
    version: 1,
    profile: { name: email.split('@')[0].slice(0, 80), email, avatar: null },
    currency: 'LKR',
    dailyRefresh: true,
    categories: [],
    budgetConfig: { monthlyBudget: 0, lowCashThreshold: 1000, dailySpendLimit: 0, notifyOnLimit: true, smsAlertNumber: '' },
    alertPhone: '',
    telegramAlertConfig: { enabled: false, chatId: '' },
    activeSheet: null,
    transactions: [],
    lendItems: [],
    deletedTxIds: [],
    deletedLendIds: [],
  };
}

export type VerifiedOwner={id:string;email:string};
export type WorkspaceStore={read(ownerId:string):Promise<unknown>;compareAndSave(ownerId:string,expected:unknown,next:unknown):Promise<'saved'|'already_saved'|'conflict'>};
export type WorkspaceReply={status:number;body:Obj};
const reply=(status:number,body:Obj):WorkspaceReply=>({status,body});
export async function handleWorkspace(owner:VerifiedOwner|null,body:unknown,store:WorkspaceStore,now=Date.now()):Promise<WorkspaceReply>{
  if(!owner||!owner.id||typeof owner.email!=='string'||!owner.email.trim())return reply(401,{error:'unauthorized'});
  const email=owner.email.trim().toLowerCase();
  if(!isObj(body))return reply(400,{error:'invalid_request'});
  const fields=body.action==='save'?['action','expected','next']:body.action==='settings'?['action','expectedHash','patch']:body.action==='capabilities'?['action']:[];
  if(!fields.length||Object.keys(body).some(k=>!fields.includes(k)))return reply(400,{error:'invalid_request'});
  if(body.action==='capabilities')return reply(200,{protocol:'workspace-v1',ownerId:owner.id,workspaceSave:true,settings:true,integrations:false});
  try{
    const current=await store.read(owner.id);
    if(current!==null)rows(current,email);
    if(body.action==='save'){
      if(!Object.hasOwn(body,'expected')||!Object.hasOwn(body,'next'))return reply(400,{error:'invalid_save'});
      if(current!==null&&same(current,body.next))return reply(200,{result:'already_saved'});
      if(!same(current,body.expected))return reply(200,{result:'conflict'});
      try{validateNext(current,body.next,email);}catch{return reply(422,{error:'ledger_validation_failed'});}
      return reply(200,{result:await store.compareAndSave(owner.id,current,body.next)});
    }
    if(typeof body.expectedHash!=='string'||await hash(current)!==body.expectedHash)return reply(200,{result:'conflict'});
    const patch=body.patch;
    if(!isObj(patch)||!Object.keys(patch).length||Object.keys(patch).some(k=>!['name','currency','dailyRefresh','category'].includes(k)))return reply(400,{error:'invalid_settings'});
    const base: Obj = current === null ? emptyWorkspace(email) : current as Obj;
    const next: Obj = {...base,owner:email,updatedAt:now};
    if('name'in patch){if(typeof patch.name!=='string'||!patch.name.trim()||patch.name.trim().length>80||/[<>\x00-\x1f]/.test(patch.name))return reply(400,{error:'invalid_name'});next.profile={...base.profile,name:patch.name.trim()};}
    if('currency'in patch){if(typeof patch.currency!=='string'||!/^[A-Z]{3}$/.test(patch.currency))return reply(400,{error:'invalid_currency'});next.currency=patch.currency;}
    if('dailyRefresh'in patch){if(typeof patch.dailyRefresh!=='boolean')return reply(400,{error:'invalid_daily_refresh'});next.dailyRefresh=patch.dailyRefresh;}
    if('category'in patch){try{next.categories=applyCategoryChange({categories:base.categories,transactions:base.transactions},patch.category);}catch{return reply(422,{error:'category_change_rejected'});}}
    if(new TextEncoder().encode(JSON.stringify(next)).length>2_000_000)return reply(413,{error:'workspace_too_large'});
    return reply(200,{result:await store.compareAndSave(owner.id,current,next)});
  }catch{return reply(409,{error:'workspace_review_required'});}
}
