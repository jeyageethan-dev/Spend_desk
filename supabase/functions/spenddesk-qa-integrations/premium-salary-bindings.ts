/** GS6.6.4b: trusted salary month and category bindings; staged, no provider calls. */
import type {Transaction,LendItem} from './finance.ts';
import {salaryMonthProjection} from './premium-salary.ts';
import {salarySelectorOptions,salaryMonthKey} from './premium-filters.ts';
import {buildSheetsPreview} from './mirror.ts';
import {grid,reportRows,checkRequestBudget,slimProgressFormula,type ReportCell} from './premium-format.ts';
type Workspace={transactions:Transaction[];lendItems:LendItem[]};
const round=(n:number)=>Math.round(n*100)/100;
const serial=(s:string)=>{const d=new Date(s+'T00:00:00Z');if(!/^\d{4}-\d{2}-\d{2}$/.test(s)||!Number.isFinite(d.valueOf())||d.toISOString().slice(0,10)!==s)throw Error('invalid_report_date');return d.valueOf()/86400000+25569;};
export function monthlySnapshot(w:Workspace,today:string){
 serial(today);const preview=buildSheetsPreview(w);if(preview.warnings.length)throw Error('ledger_review');
 const first=w.transactions.map(t=>t.date.slice(0,7)).filter(m=>m<=today.slice(0,7)).sort()[0]||today.slice(0,7);
 const months=salarySelectorOptions(first.slice(0,4)+'-01',today).months.reverse();
 if(months.length*Math.max(1,w.transactions.length)>2000000)throw Error('monthly_snapshot_work_limit');
 const rows:ReportCell[][]=[['Month','Year','Month number','Receipt dates','Opening','Earned','Returned','Available','Used','Remaining','Cash','Bank','Cash expense','Digital expense','Lent','Repayments']];
 const categories:ReportCell[][]=[['Month','Category','Salary expense']];
 for(const m of months){
  const p=salaryMonthProjection(w.transactions,m,today);
  rows.push([m,Number(m.slice(0,4)),Number(m.slice(5)),p.dates.map(date=>new Intl.DateTimeFormat('en-GB',{timeZone:'UTC',day:'2-digit',month:'short',year:'numeric'}).format(new Date(date+'T00:00:00Z'))).join(', ')||'—',p.opening,p.earned,p.received,p.available,p.used,p.remaining,p.cash,p.bank,p.cashSpent,p.cardSpent,p.lent,p.repay]);
  for(const c of p.categories)categories.push([m,c.name,c.amount]);
 }
 return {rows,categories,firstMonth:months[0]};
}
/** Separate non-overlapping helper regions M:AB and AC:AE; A:L daily data unchanged. */
export function monthlySnapshotRequests(w:Workspace,today:string,previousHeight=0){
 const p=monthlySnapshot(w,today),height=Math.max(2,previousHeight,p.rows.length,p.categories.length);
 if(!Number.isSafeInteger(height)||height>99997)throw Error('snapshot_grid_limit');
 const requests=[{updateCells:{range:grid(204,3,3+height,12,31),rows:[],fields:'userEnteredValue'}},reportRows(204,3,12,p.rows),reportRows(204,3,28,p.categories)];
 checkRequestBudget(requests);return {requests,rowCount:3+height,columnCount:31,firstMonth:p.firstMonth,categoryCount:new Set(p.categories.slice(1).map(row=>row[1])).size};
}
function formula(id:number,r:number,c:number,value:string){
 return {updateCells:{range:grid(id,r,r+1,c,c+1),rows:[{values:[{userEnteredValue:{formulaValue:value}}]}],fields:'userEnteredValue'}};
}
const h="'SD Calc v1'!";
const col=(c:string)=>h+'$'+c+'$5:$'+c;
const monthKey=col('M'),yearKey=col('N');
const selected=salaryMonthKey,year='VALUE($Q$17)';
const lookup=(key:string,c:string)=>'IFNA(INDEX('+col(c)+',MATCH('+key+','+monthKey+',0)),NA())';
export function salaryKpiBindings(){
 const map:[number,number,string][]=[[7,1,'T'],[7,7,'U'],[7,13,'V'],[13,1,'W'],[13,10,'X'],[56,6,'Y'],[57,6,'Z']];
 const requests=map.map(([r,c,v])=>formula(202,r,c,'='+lookup(selected,v)));
 requests.push(formula(202,36,1,'=SUMIF('+yearKey+','+year+','+col('R')+')'));
 requests.push(formula(202,36,7,'=IFERROR(AVERAGEIFS('+col('R')+','+yearKey+','+year+','+col('R')+',">0"),0)'));
 requests.push(formula(202,36,13,'=IFERROR(MAX(FILTER('+col('R')+','+yearKey+'='+year+')),0)'));
 checkRequestBudget(requests);return requests;
}
/** History requires a fixed 12-row, six-column display layout
 * before these bindings are applied. Blank months outside the snapshot stay blank. */
export function salaryHistoryBindings(){
 const requests:unknown[]=[];
 for(let i=0;i<12;i++){
  const key='TEXT(DATE('+year+','+(12-i)+',1),"yyyy-mm")';
  const present='COUNTIF('+monthKey+','+key+')';
  requests.push(formula(202,19+i,1,'=IF('+present+'=0,"",TEXT(DATE('+year+','+(12-i)+',1),"mmmm"))'));
  for(const [c,v] of [[3,'P'],[7,'Q'],[10,'R'],[13,'U'],[16,'V']] as const)requests.push(formula(202,19+i,c,'=IF('+present+'=0,"",'+lookup(key,v)+')'));
 }
 checkRequestBudget(requests);return requests;
}
/** Category source is typed literal data. Fixed ranked slots prevent spill into merged cells.
 * Caller must reserve and format enough slots for every distinct category. */
export function salaryCategoryBindings(slots:number){
 if(!Number.isSafeInteger(slots)||slots<1||slots>500)throw Error('category_slot_limit');
 const requests:unknown[]=[];
 const query='SORT(FILTER({'+col('AD')+','+col('AE')+'},'+col('AC')+'='+selected+'),2,FALSE,1,TRUE)';
 for(let i=0;i<slots;i++){
  const empty=i===0?'No salary spending in this period':'';
  requests.push(formula(202,56+i,10,'=IFERROR(INDEX('+query+','+(i+1)+',1),"'+empty+'")'));
  requests.push(formula(202,56+i,15,'=IFERROR(INDEX('+query+','+(i+1)+',2),"")'));
  requests.push(formula(202,56+i,17,slimProgressFormula('P'+(57+i),'MAX(1,SUM($P$57:$P$'+(56+slots)+'))')));
 }
 checkRequestBudget(requests);return requests;
}
/** Dashboard category source uses numeric dates and already classified ordinary spending. */
export function dashboardCategorySnapshot(w:Workspace){
 const p=buildSheetsPreview(w);if(p.warnings.length)throw Error('ledger_review');
 const byDay=new Map<string,Map<string,number>>();
 for(const r of p.tabs[0].rows.slice(1)){const n=Number(r[15])+Number(r[16]);if(!n)continue;const d=String(r[1]),name=String(r[4]||'Other');serial(d);const cats=byDay.get(d)||new Map<string,number>();cats.set(name,round((cats.get(name)||0)+n));byDay.set(d,cats);}
 const rows:ReportCell[][]=[['Date','Category','Spending']];
 for(const [d,cats] of byDay)for(const [name,n] of cats)rows.push([serial(d),name,n]);
 return rows;
}
export function dashboardCategorySnapshotRequests(w:Workspace,previousHeight=0){
 const rows=dashboardCategorySnapshot(w),height=Math.max(rows.length,previousHeight,2);
 if(!Number.isSafeInteger(height)||height>99997)throw Error('snapshot_grid_limit');
 const requests=[{updateCells:{range:grid(204,3,3+height,31,34),rows:[],fields:'userEnteredValue'}},reportRows(204,3,31,rows)];
 checkRequestBudget(requests);return {requests,rowCount:3+height,columnCount:34,categoryCount:new Set(rows.slice(1).map(row=>row[1])).size};
}
export function dashboardCategoryBindings(slots:number){
 if(!Number.isSafeInteger(slots)||slots<1||slots>500)throw Error('category_slot_limit');
 const requests:unknown[]=[],date=col('AF'),name=col('AG'),amount=col('AH'),start=h+'$A$2',end=h+'$B$2',valid=h+'$C$2';
 // QUERY is a fixed literal; no category or date value is interpolated into its text.
 const q='QUERY(FILTER({'+name+','+amount+'},'+date+'>='+start+','+date+'<='+end+','+name+'<>""),"select Col1,sum(Col2) group by Col1 order by sum(Col2) desc,Col1 asc label sum(Col2) \'\'",0)';
 for(let i=0;i<slots;i++){
  const r=25+i;
  for(const [c,n] of [[1,1],[4,2]] as const)requests.push(formula(200,r,c,'=IF('+valid+',IFERROR(INDEX('+q+','+(i+1)+','+n+'),""),NA())'));
  requests.push(formula(200,r,7,slimProgressFormula('E'+(r+1),'MAX(1,$N$9)')));
 }
 checkRequestBudget(requests);return requests;
}
