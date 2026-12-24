import type { Transaction, LendItem } from './finance.ts';
import { calculateRunningBalances, isCarryForwardTransaction } from './calculations.ts';
import { salaryLedger, hasSalaryMetadata, isInternalMovement } from './salaryLedger.ts';
type RuntimeWorkspace={transactions:Transaction[];lendItems:LendItem[]};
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
