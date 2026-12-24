/** GS6.6.4a: daily closing balances and trusted Dashboard formula binding.
 * Staged only; caller must install the verified helper tab and selector rules.
 * Refresh replaces helper values, not user selections. */
import type {Transaction,LendItem} from './finance.ts';
import {buildSheetsPreview} from './mirror.ts';
import {salaryLedger,salaryActive} from './salaryLedger.ts';
import {dashboardDailyWallet} from './premium-dashboard.ts';
import {isCarryForwardTransaction} from './calculations.ts';
import {grid,reportRows,checkRequestBudget,type ReportCell} from './premium-format.ts';
export const CALC_TAB={title:'SD Calc v1',sheetId:204};
const serial=(s:string)=>{const d=new Date(s+'T00:00:00Z');if(!/^\d{4}-\d{2}-\d{2}$/.test(s)||!Number.isFinite(d.valueOf())||d.toISOString().slice(0,10)!==s)throw Error('invalid_report_date');return d.valueOf()/86400000+25569;};
const round=(n:number)=>Math.round(n*100)/100;
type Workspace={transactions:Transaction[];lendItems:LendItem[]};
export function dailySnapshot(w:Workspace){
 const p=buildSheetsPreview(w);if(p.warnings.length)throw Error('ledger_review');
 const byId=new Map(w.transactions.map(t=>[t.id,t]));
 const days=new Map<string,typeof p.tabs[0]['rows']>();
 for(const row of p.tabs[0].rows.slice(1)){const d=String(row[1]);serial(d);const a=days.get(d)||[];a.push(row);days.set(d,a);}
 const dates=[...days.keys()].sort();
 // Prefix replay is deliberately bounded until the ledger exposes incremental checkpoints.
 if(dates.length*Math.max(1,w.transactions.length)>2000000)throw Error('daily_snapshot_work_limit');
 const all:ReportCell[][]=[['Date','Income','Cash expense','Digital expense','Wallet','OOW cumulative','Salary earned','Salary returned','Salary remaining','Salary cash','Salary bank','Weekday']];
 let debt=0;
 for(const day of dates){
  const rows=days.get(day)!,ledger=salaryLedger(w.transactions.filter(t=>t.date<=day));
  if(ledger.issues.size)throw Error('salary_ledger_review');
  const sum=(c:number)=>round(rows.reduce((s,r)=>s+Number(r[c]||0),0));
  debt=round(debt+sum(18));
  let earned=0,returned=0;
  for(const row of rows){const t=byId.get(String(row[0]));if(!t)throw Error('missing_transaction');if(isCarryForwardTransaction(t))continue;
   if(t.type==='cash_added'&&t.salarySource==='Salary'&&!t.salaryMovement)earned+=t.amount;
   if(t.salaryMovement==='receive')returned+=ledger.funding.get(t.id)?.salary||0;
  }
  all.push([serial(day),sum(14),sum(15),sum(16),Number(rows[rows.length-1][17]||0),debt,round(earned),round(returned),ledger.unspentSalary,round(ledger.salary+ledger.salaryInGeneral),ledger.salaryInBank,(new Date(day+'T00:00:00Z').getUTCDay()+6)%7+1]);
 }
 return all;
}
export function dailySnapshotRequests(w:Workspace,existingRows=0){
 const rows=dailySnapshot(w),height=Math.max(rows.length,existingRows,2);
 if(!Number.isSafeInteger(height)||height>100000)throw Error('snapshot_grid_limit');
 // Clear only the dedicated data region, leaving A1:D2 selector formulas intact.
 const days=[...new Set(w.transactions.map(t=>t.date))].sort();
 const daily=days.map(day=>{const v=dashboardDailyWallet(w.transactions,day);return [v.wallet,v.outOfWallet];});
 const requests=[{updateCells:{range:grid(204,3,3+height,0,12),rows:[],fields:'userEnteredValue'}},reportRows(204,3,0,rows),
 {updateCells:{range:grid(204,3,3+height,38,40),rows:[],fields:'userEnteredValue'}},
 reportRows(204,3,38,[['Daily wallet','Daily shortfall'],...daily]),reportRows(204,1,38,[[salaryActive(w.transactions)]])];
 checkRequestBudget(requests);return {requests,rowCount:3+height,dataRows:rows.length-1};
}
function formula(r:number,c:number,value:string,sheetId=200){
 return {updateCells:{range:grid(sheetId,r,r+1,c,c+1),rows:[{values:[{userEnteredValue:{formulaValue:value}}]}],fields:'userEnteredValue'}};
}
/** Bind fixed KPI coordinates. No user-supplied value enters a formula string. */
export function dashboardKpiBindings(){
 const h="'SD Calc v1'!",start=h+"$A$2",end=h+"$B$2",valid=h+"$C$2",dates=h+"$A$5:$A";
 const col=(c:string)=>h+"$"+c+"$5:$"+c;
 const period=(c:string)=>'SUMIFS('+col(c)+','+dates+',">="&'+start+','+dates+',"<="&'+end+')';
 const last=(c:string,bound:string,op:string)=>'IFNA(XLOOKUP('+bound+(op==='<'?'-1':'')+',FILTER('+dates+',ISNUMBER('+dates+')),FILTER('+col(c)+',ISNUMBER('+dates+')),0,-1,-1),0)';
 const wrap=(expr:string)=>'=IF('+valid+','+expr+',NA())';
 const opening=last('I',start,'<'),remaining=last('I',end,'<=');
 const map:[number,number,string][]=[
 [8,1,'IF('+start+'='+end+',IF('+h+'$AM$2,'+last('E',end,'<=')+',SUMIF('+dates+','+end+','+col('AM')+')),'+last('E',end,'<=')+')'],[8,7,remaining],[8,13,period('C')+'+'+period('D')],
 [12,6,period('B')],[13,6,period('C')],[14,6,period('D')],[15,6,'IF('+start+'='+end+',SUMIF('+dates+','+end+','+col('AN')+'),'+last('F',end,'<=')+')'],
 [12,15,opening],[13,15,period('G')],[14,15,opening+'+'+period('G')+'+'+period('H')+'-'+remaining],
 [20,1,last('J',end,'<=')],[20,10,last('K',end,'<=')]
 ];
 const requests=map.map(([r,c,e])=>formula(r,c,wrap(e)));
 // Keep returned principal in the utilization denominator without displaying it.
 requests.push(formula(1,7,wrap(period('H')),204));
 checkRequestBudget(requests);return requests;
}
