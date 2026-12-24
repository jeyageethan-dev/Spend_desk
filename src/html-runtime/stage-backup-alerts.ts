/** V2.07 rehearsal only: local encrypted ledger backup, read-only preview and
 * plain-text notification plan. No automatic restore, Drive upload or Telegram send. */
import type { RuntimeWorkspace } from './contracts';
import type { CloudWorkspace } from '../lib/cloudWorkspace';
import type { User } from '@supabase/supabase-js';
import type { Transaction, LendItem } from '../types/finance';
import { projectStageWorkspace, stageClient } from './auth-stage';
import { sameSnapshot } from './stage-persistence';
import { validateStageLedger } from './stage-ledger-validation';
import { buildSheetsPreview } from './stage-sheets';
type Owner=Pick<User,'id'|'email'|'user_metadata'>;
type Rows=Pick<RuntimeWorkspace,'transactions'|'lendItems'>;
const MAX_BYTES=10_000_000;
const enc=new TextEncoder();
const txKeys=['id','date','time','type','category','amount','paymentMethod','notes','createdAt','isCarryForward','salarySource','salaryCashAmount','salaryPrincipalId','salaryMovement'] as const;
const loanKeys=['id','personName','thingsOrReason','amount','type','status','date','dueDate','settledAt','settlementTxId','settledAmount','settlementTxIds','salarySource','principalTxId','createdAt'] as const;
function pick<T extends object>(x:T,keys:readonly (keyof T)[]):T {return Object.fromEntries(keys.filter(k=>x[k]!==undefined).map(k=>[k,x[k]])) as T;}
function ledger(rows:Rows):Rows {return {transactions:rows.transactions.map(x=>pick(x,txKeys)),lendItems:rows.lendItems.map(x=>pick(x,loanKeys))};}
function validateRows(user:Owner,base:CloudWorkspace|null,rows:Rows){
  const before=projectStageWorkspace(user,base);
  const next=projectStageWorkspace(user,{...base,version:1,owner:user.email,transactions:rows.transactions,lendItems:rows.lendItems,deletedTxIds:[],deletedLendIds:[],categories:before.categories,budgetConfig:before.budget} as CloudWorkspace);
  validateStageLedger(before,next);
  return next;
}
const b64=(a:Uint8Array)=>{let s='';for(let i=0;i<a.length;i+=8192)s+=String.fromCharCode(...a.subarray(i,i+8192));return btoa(s);};
const unb64=(s:string)=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const aad=enc.encode('SpendDesk ledger backup v1 / PBKDF2-SHA256 / AES-256-GCM');
export const minimumBackupPasswordLength=4;
export function validBackupPassword(password:string):boolean{
  return password.length>minimumBackupPasswordLength&&password.length<=1024||/^[0-9]{4}$/.test(password);
}
async function key(password:string,salt:Uint8Array<ArrayBuffer>,usage:KeyUsage){
  if(!validBackupPassword(password))throw Error('Use four digits or a longer backup password.');
  const material=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:310000},material,{name:'AES-GCM',length:256},false,[usage]);
}
export async function exportLedgerBackup(user:Owner,base:CloudWorkspace|null,rows:Rows,password:string,now=Date.now()){
  if(!user.id||!Number.isFinite(now))throw Error('Invalid backup context.');
  const data=ledger(rows);validateRows(user,base,data);
  const bytes=enc.encode(JSON.stringify({version:1,ownerId:user.id,createdAt:now,mode:'ledger_only',...data}));
  if(bytes.length>MAX_BYTES)throw Error('Backup exceeds local size limit.');
  const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
  const ciphertext=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad},await key(password,salt,'encrypt'),bytes);
  return JSON.stringify({format:'spenddesk-ledger-backup',version:1,salt:b64(salt),iv:b64(iv),ciphertext:b64(new Uint8Array(ciphertext))});
}
async function readLedgerBackup(user:Owner,base:CloudWorkspace|null,raw:string,password:string){
  if(raw.length>MAX_BYTES*2)throw Error('Backup exceeds local size limit.');
  const outer=JSON.parse(raw);
  if(outer?.format!=='spenddesk-ledger-backup'||outer.version!==1||typeof outer.salt!=='string'||typeof outer.iv!=='string'||typeof outer.ciphertext!=='string')throw Error('Unsupported backup format.');
  const salt=unb64(outer.salt),iv=unb64(outer.iv),ciphertext=unb64(outer.ciphertext);
  if(salt.length!==16||iv.length!==12||ciphertext.length>MAX_BYTES+16)throw Error('Invalid backup envelope.');
  const plaintext=await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:aad},await key(password,salt,'decrypt'),ciphertext);
  const data=JSON.parse(new TextDecoder().decode(plaintext));
  if(data?.version!==1||data.mode!=='ledger_only'||data.ownerId!==user.id||!Number.isFinite(data.createdAt)||!Array.isArray(data.transactions)||!Array.isArray(data.lendItems))throw Error('Backup belongs to another account or is invalid.');
  const rows=ledger(data);validateRows(user,base,rows);
  return {rows,createdAt:data.createdAt as number};
}
/** Restore only authenticated QA ledger rows. Never replace integration settings.
 * Refuse changes that would lose fields deliberately excluded from the backup. */
export async function prepareLedgerRestore(user:Owner,base:CloudWorkspace|null,current:Rows,raw:string,password:string):Promise<Rows>{
  const {rows}=await readLedgerBackup(user,base,raw,password);
  const protect=<T extends {id:string}>(before:T[],after:T[],keys:readonly (keyof T)[]):T[]=>{
    const map=new Map(after.map(x=>[x.id,x]));
    const previous=new Map(before.map(x=>[x.id,x]));
    for(const old of before){
      const next=map.get(old.id);
      const extras=Object.keys(old).filter(k=>!keys.includes(k as keyof T)&&old[k as keyof T]!==undefined&&old[k as keyof T]!==null&&old[k as keyof T]!=='');
      if(extras.length&&(!next||!sameSnapshot(pick(old,keys),next)))throw Error('Restore would change or remove a record with fields excluded from this backup.');
    }
    return after.map(x=>{const old=previous.get(x.id);return old&&sameSnapshot(pick(old,keys),x)?old:x;});
  };
  const next={transactions:protect(current.transactions,rows.transactions,txKeys),lendItems:protect(current.lendItems,rows.lendItems,loanKeys)};
  validateRows(user,base,next);validateStageLedger(current,next);
  return next;
}
export async function previewLedgerBackup(user:Owner,base:CloudWorkspace|null,current:Rows,raw:string,password:string){
  const {rows,createdAt}=await readLedgerBackup(user,base,raw,password);
  const counts=<T extends {id:string}>(before:T[],after:T[])=>{const a=new Map(before.map(x=>[x.id,x])),b=new Map(after.map(x=>[x.id,x]));return {added:after.filter(x=>!a.has(x.id)).length,changed:after.filter(x=>a.has(x.id)&&!sameSnapshot(a.get(x.id),x)).length,missing:before.filter(x=>!b.has(x.id)).length};};
  const view=buildSheetsPreview(rows);
  return {createdAt,transactions:rows.transactions.length,lendItems:rows.lendItems.length,transactionChanges:counts(ledger(current).transactions,rows.transactions),lendingChanges:counts(ledger(current).lendItems,rows.lendItems),warnings:view.warnings,summary:Object.fromEntries(view.tabs[2].rows.slice(1))};
}
/** Prepare a replacement and an encrypted recovery copy before mutating anything. */
export async function prepareProtectedRestore(user:Owner,base:CloudWorkspace|null,current:Rows,raw:string,password:string){
  const frozen:Rows=JSON.parse(JSON.stringify({transactions:current.transactions,lendItems:current.lendItems}));
  const preview=await previewLedgerBackup(user,base,frozen,raw,password);
  if(preview.warnings.length)throw Error('Ledger needs review.');
  const next=await prepareLedgerRestore(user,base,frozen,raw,password);
  const recovery=await exportLedgerBackup(user,base,frozen,password);
  return {preview,next,recovery,before:frozen};
}
/** Legacy v3 exports are plaintext, lack an authenticated owner ID and contain
 * settings. Only a locally selected, explicitly acknowledged file may be
 * imported; never treat a Drive download as a legacy file or import settings.
 * Reject fields the privacy-minimized recovery format cannot preserve. */
export function isLegacyLocalBackup(raw:string):boolean{
  if(raw.length>MAX_BYTES*2)return false;
  try{const d=JSON.parse(raw);return d?.version==='3.0.0'&&typeof d.exportedAt==='string'&&Number.isFinite(Date.parse(d.exportedAt))&&Array.isArray(d.transactions)&&Array.isArray(d.lendItems)&&Array.isArray(d.categories)&&!!d.budgetConfig&&typeof d.budgetConfig==='object'&&typeof d.alertPhone==='string';}catch{return false;}
}
export async function prepareProtectedLegacyRestore(user:Owner,base:CloudWorkspace|null,current:Rows,raw:string,recoveryPassword:string,ownerConfirmed:boolean){
  if(ownerConfirmed!==true||!isLegacyLocalBackup(raw))throw Error('Legacy backup requires explicit owner confirmation.');
  const d=JSON.parse(raw);
  const check=<T extends {id:string}>(incoming:T[],prior:T[],keys:readonly (keyof T)[])=>{
    const byId=new Map(prior.map(x=>[x.id,x]));
    for(const x of incoming){
      if(!x||typeof x!=='object'||Array.isArray(x)||typeof x.id!=='string'||!x.id)throw Error('Invalid legacy record.');
      const old=byId.get(x.id);
      const extras=Object.keys(x).filter(k=>!keys.includes(k as keyof T)&&x[k as keyof T]!==undefined&&x[k as keyof T]!==null&&x[k as keyof T]!=='');
      if(extras.some(k=>!old||!sameSnapshot(old[k as keyof T],x[k as keyof T])))throw Error('Legacy backup contains protected record fields that cannot safely be imported.');
    }
  };
  check<Transaction>(d.transactions,current.transactions,txKeys);
  check<LendItem>(d.lendItems,current.lendItems,loanKeys);
  // Normal encrypted restore path validates IDs, account context, ledger
  // balances and current protected fields; it also creates the recovery file.
  const rows={transactions:d.transactions,lendItems:d.lendItems};
  const converted=await exportLedgerBackup(user,base,rows,recoveryPassword,Date.parse(d.exportedAt));
  return prepareProtectedRestore(user,base,current,converted,recoveryPassword);
}
const label=(t:Transaction)=>{switch(t.salaryMovement){case 'withdraw':return 'Salary bank to cash withdrawal';case 'transfer':return 'Internal salary transfer';case 'lend':return 'Money lent';case 'borrow':return 'Money borrowed';case 'receive':return 'Loan repayment received';case 'repay':return 'Loan repayment paid';case 'cardpay':return 'Legacy card repayment';case 'external':return 'Out of wallet movement';default:return t.type==='cash_added'?(t.salarySource==='Salary'?'Salary received':'Income received'):t.type==='card_expense'?'Card expense':'Cash expense';}};
export function buildAlertPreview(before:Rows,after:Rows,currency='LKR'){
  const a=new Map(before.transactions.map(x=>[x.id,x])),b=new Map(after.transactions.map(x=>[x.id,x]));
  if(a.size!==before.transactions.length||b.size!==after.transactions.length)throw Error('Duplicate transaction IDs.');
  const out:{recordId:string;kind:'added'|'edited'|'deleted';message:string}[]=[];
  const add=(t:Transaction,kind:'added'|'edited'|'deleted')=>{if(t.isCarryForward)return;if(!Number.isFinite(t.amount)||t.amount<=0)throw Error('Invalid amount.');out.push({recordId:t.id,kind,message:`${kind==='added'?'Saved':kind==='edited'?'Edited':'Deleted'}: ${label(t)}\nAmount: ${currency} ${t.amount.toFixed(2)}\nSource: ${t.salarySource??'General (legacy)'}\nDate: ${t.date}`});};
  for(const t of after.transactions){const old=a.get(t.id);if(!old)add(t,'added');else if(!sameSnapshot(pick(old,txKeys),pick(t,txKeys)))add(t,'edited');}
  for(const t of before.transactions)if(!b.has(t.id))add(t,'deleted');
  return out;
}
/** Server adapter must authenticate owner, prove the commit and persist IDs before send.
 * Telegram has no exactly-once delivery guarantee; never auto-retry ambiguous sends. */
export function planCommittedAlerts(user:Owner,before:CloudWorkspace|null,expected:CloudWorkspace,confirmed:CloudWorkspace,revisionId:string,enabled:boolean){
  if(!revisionId||!sameSnapshot(expected,confirmed))throw Error('Commit not verified.');
  const prior=projectStageWorkspace(user,before),next=projectStageWorkspace(user,confirmed);validateStageLedger(prior,next);
  return enabled?buildAlertPreview(prior,next,confirmed.currency).map(x=>({...x,eventKey:JSON.stringify([user.id,revisionId,x.recordId,x.kind])})):[];
}
/** Read only, never obtains a chat ID or invokes a Telegram function. */
export async function readTelegramStageStatus(ownerId:string){
  const c=stageClient();const first=await c.auth.getUser();if(first.error||first.data.user?.id!==ownerId)throw Error('Account changed.');
  const {data,error}=await c.from('telegram_links').select('alerts_enabled').eq('user_id',ownerId).maybeSingle();if(error)throw error;
  const last=await c.auth.getUser();if(last.error||last.data.user?.id!==ownerId)throw Error('Account changed.');
  return !data?'disconnected':data.alerts_enabled?'enabled':'paused';
}
