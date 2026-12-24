/** V2.06 staged Sheets mirror. No network calls or live writes from this module.
 * The cloud workspace is authoritative; a sheet is a one-way report, not a restore source. */
import type { CloudWorkspace } from '../lib/cloudWorkspace';
import type { RuntimeWorkspace } from './contracts';
import { calculateRunningBalances, isCarryForwardTransaction } from '../lib/calculations';
import { salaryLedger, hasSalaryMetadata, isInternalMovement } from '../lib/salaryLedger';
import { sameSnapshot } from './stage-persistence';
import { projectStageWorkspace } from './auth-stage';
import type { User } from '@supabase/supabase-js';
type Owner=Pick<User,'id'|'email'|'user_metadata'>;
type Cell=string|number|boolean;
export const MIRROR_TABS=['SD Ledger v206','SD Lending v206','SD Summary v206'] as const;
type TabName=typeof MIRROR_TABS[number];
export type MirrorTab={title:TabName;rows:Cell[][]};
export type MirrorPreview={version:206;mode:'preview_only';warnings:string[];tabs:MirrorTab[]};
const money=(n:number)=>Math.round(n*100)/100;
const sorted=<T extends {date:string;createdAt:number;id:string;time?:string}>(rows:T[])=>[...rows].sort((a,b)=>a.date.localeCompare(b.date)||(a.time||'00:00').localeCompare(b.time||'00:00')||a.createdAt-b.createdAt||a.id.localeCompare(b.id));
const checkRows=(rows:{id:string;amount:number}[])=>{if(new Set(rows.map(x=>x.id)).size!==rows.length||rows.some(x=>!x.id||!Number.isFinite(x.amount)||x.amount<0))throw Error('Invalid or duplicate ledger rows.');};
export function buildSheetsPreview(w:Pick<RuntimeWorkspace,'transactions'|'lendItems'>):MirrorPreview {
  checkRows(w.transactions);checkRows(w.lendItems);
  const tx=sorted(w.transactions),lends=sorted(w.lendItems),salary=salaryLedger(tx),modern=hasSalaryMetadata(tx),running=calculateRunningBalances(tx);
  const warnings:string[]=[];if(salary.issues.size&&modern)warnings.push('Existing salary balance or link issues require review before upload.');
  const rows:Cell[][]=[['Record ID','Date','Time','Type','Category','Amount','Payment mode','Money source (stored)','Movement','Salary cash allocation (stored)','Principal ID','Carry forward','Notes','Created at (ms)','Income','Cash expense','Card / bank expense','Wallet balance','Out of wallet change','General origin used','Salary origin used','Outside funds used','Salary lot allocations (JSON)']];
  let income=0,cash=0,card=0,outside=0;
  for(const t of tx){const carry=isCarryForwardTransaction(t),internal=isInternalMovement(t),ordinary=!carry&&!internal;
    const inc=ordinary&&t.type==='cash_added'?t.amount:0;
    const cashSpend=ordinary&&t.type==='cash_expense'&&t.paymentMethod==='Cash'?t.amount:0;
    const cardSpend=ordinary&&(t.type==='card_expense'||t.type==='cash_expense'&&t.paymentMethod!=='Cash')?t.amount:0;
    const rb=running.get(t.id),f=modern?salary.funding.get(t.id):undefined;
    income+=inc;cash+=cashSpend;card+=cardSpend;outside+=rb?.outOfWallet||0;
    rows.push([t.id,t.date,t.time||'',t.type,t.category,t.amount,t.paymentMethod,t.salarySource??'',t.salaryMovement??'',t.salaryCashAmount??'',t.salaryPrincipalId??'',carry,t.notes||'',t.createdAt,inc,cashSpend,cardSpend,rb?.balance??'',rb?.outOfWallet??'',f?.general??'',f?.salary??'',f?.outside??'',f?JSON.stringify(f.salaryLots):'']);
  }
  const lr:Cell[][]=[['Loan ID','Date','Person','Reason','Direction','Status','Principal','Repaid','Outstanding','Money source (stored)','Principal transaction ID','Last settlement ID','Settlement IDs (JSON)','Due date','Settled at','Created at (ms)']];
  for(const l of lends){const paid=l.settledAmount??(l.status==='settled'?l.amount:0);if(!Number.isFinite(paid)||paid<0||paid>l.amount||(l.status==='settled'&&paid!==l.amount)||(l.status==='pending'&&paid===l.amount&&l.amount>0))warnings.push('Existing lending balances require review before upload.');
    lr.push([l.id,l.date,l.personName,l.thingsOrReason||'',l.type,l.status,l.amount,paid,money(l.amount-paid),l.salarySource??'',l.principalTxId??'',l.settlementTxId??'',JSON.stringify(l.settlementTxIds??[]),l.dueDate??'',l.settledAt??'',l.createdAt]);}
  const last=tx.length?running.get(tx[tx.length-1].id)?.balance??0:0;
  const summary:Cell[][]=[['Metric','Value'],['Income (excludes internal movements)',money(income)],['Cash expenses',money(cash)],['Card / bank expenses',money(card)],['Total expenses',money(cash+card)],['Cash wallet',last],['Out of wallet',money(outside)],['General cash',modern?salary.general:last],['Salary cash',modern?salary.salary:0],['Salary in bank',modern?salary.salaryInBank:0],['Salary in General (legacy)',modern?salary.salaryInGeneral:0],['Total remaining salary',modern?salary.unspentSalary:0],['Lent outstanding',money(lends.filter(l=>l.type==='lent').reduce((s,l)=>s+l.amount-(l.settledAmount??(l.status==='settled'?l.amount:0)),0))],['Borrowed outstanding',money(lends.filter(l=>l.type==='borrowed').reduce((s,l)=>s+l.amount-(l.settledAmount??(l.status==='settled'?l.amount:0)),0))],['Scope','All active records · amounts in workspace currency'],['Import policy','Read-only mirror; never restore financial records from these tabs']];
  const tabs:MirrorTab[]=[{title:MIRROR_TABS[0],rows},{title:MIRROR_TABS[1],rows:lr},{title:MIRROR_TABS[2],rows:summary}];
  return {version:206,mode:'preview_only',warnings:[...new Set(warnings)],tabs};
}
/** Future server adapter must independently verify ownership of dedicated mirror tabs.
 * This planner accepts only a re-read, committed cloud snapshot matching the intended one.
 * No calls from the runtime; no permission to use existing Transactions/Dashboard tabs. */
export type MirrorTarget={title:TabName;sheetId:number;rowCount:number;columnCount:number;managed:boolean};
export function planCommittedMirror(user:Owner,expected:CloudWorkspace,confirmed:CloudWorkspace,targetId:string,targets:MirrorTarget[]){
  if(!sameSnapshot(expected,confirmed))throw Error('Cloud revision changed. Rebuild mirror from committed data.');
  if(!/^[A-Za-z0-9_-]{15,}$/.test(targetId)||confirmed.activeSheet?.id!==targetId)throw Error('Connected spreadsheet changed.');
  const preview=buildSheetsPreview(projectStageWorkspace(user,confirmed));if(preview.warnings.length)throw Error('Ledger review required.');
  if(targets.length!==3||new Set(targets.map(t=>t.sheetId)).size!==3||new Set(targets.map(t=>t.title)).size!==3)throw Error('Dedicated mirror tabs required.');
  const requests:unknown[]=[];
  for(const tab of preview.tabs){const target=targets.find(t=>t.title===tab.title);const cols=tab.rows[0].length;
    if(!target?.managed||!Number.isSafeInteger(target.sheetId)||target.sheetId<0||!Number.isSafeInteger(target.rowCount)||target.rowCount<1||!Number.isSafeInteger(target.columnCount)||target.columnCount<1)throw Error('Unverified mirror tab.');
    const rowCount=Math.max(target.rowCount,tab.rows.length),columnCount=Math.max(target.columnCount,cols);
    if(rowCount>100000||columnCount>100||rowCount*columnCount>2000000)throw Error('Mirror exceeds staging limits.');
    if(rowCount!==target.rowCount||columnCount!==target.columnCount)requests.push({updateSheetProperties:{properties:{sheetId:target.sheetId,gridProperties:{rowCount,columnCount}},fields:'gridProperties(rowCount,columnCount)'}});
    // Full dedicated range replaced in one atomic batch, clearing stale tail values.
    // Explicit typed values never interpret user-supplied strings as formulas.
    requests.push({updateCells:{range:{sheetId:target.sheetId,startRowIndex:0,endRowIndex:rowCount,startColumnIndex:0,endColumnIndex:columnCount},rows:tab.rows.map(row=>({values:row.map(value=>({userEnteredValue:typeof value==='number'?{numberValue:value}:typeof value==='boolean'?{boolValue:value}:{stringValue:value}}))})),fields:'userEnteredValue'}});
  }
  const body={requests};if(new TextEncoder().encode(JSON.stringify(body)).length>900000)throw Error('Mirror exceeds safe proxy request size.');
  return {spreadsheetId:targetId,body};
}
/** Acknowledgements are independent: a cloud save is never a Sheets success. */
export class StageMirrorAck {
  private pending:string|null=null;
  queue(revision:string){if(!revision)throw Error('Revision required.');this.pending=revision;}
  get dirty(){return this.pending!==null;}
  acknowledge(revision:string,verified:boolean){if(verified&&this.pending===revision)this.pending=null;}
}
