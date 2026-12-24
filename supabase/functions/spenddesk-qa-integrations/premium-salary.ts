/** GS6.4: S1.4 salary statement projection and initial layout, no remote writes. */
import type {Transaction,LendItem} from './finance.ts';
import {buildSheetsPreview} from './mirror.ts';
import {salaryLedger} from './salaryLedger.ts';
import {salaryMonthKey} from './premium-filters.ts';
import {isCarryForwardTransaction} from './calculations.ts';
import {PREMIUM_TABS,PALETTE,MONEY_FORMAT,grid,merge,formatRange,reportRows,baseFormatting,brandHeader,sectionHeading,tableHeader,checkRequestBudget} from './premium-format.ts';
export const SALARY_HISTORY_COLUMNS = [
 [1,3,'Month'],[3,7,'Received dates'],[7,10,'Previous balance'],[10,13,'Salary received'],
 [13,16,'Salary used'],[16,19,'Remaining salary']
] as const;
export function migrateSalaryHistory(){
 const id=202,range=grid(id,18,31,10,16);
 const requests:unknown[]=[
  {unmergeCells:{range}},{updateCells:{range,rows:[],fields:'userEnteredValue,userEnteredFormat'}}
 ];
 for(const [left,right,title] of SALARY_HISTORY_COLUMNS.filter(column=>column[0]>=10&&column[1]<=16)){
  requests.push(reportRows(id,18,left,[[title]]));
  for(let row=18;row<31;row++)requests.push(merge(grid(id,row,row+1,left,right)));
 }
 requests.push(formatRange(range,{verticalAlignment:'MIDDLE',horizontalAlignment:'RIGHT',wrapStrategy:'WRAP',numberFormat:MONEY_FORMAT}));
 return requests;
}
const round=(n:number)=>Math.round(n*100)/100;
const names=['January','February','March','April','May','June','July','August','September','October','November','December'];
const validMonth=(m:string)=>/^\d{4}-(0[1-9]|1[0-2])$/.test(m)&&Number(m.slice(0,4))>=2000&&Number(m.slice(0,4))<=2100;
const validDay=(s:string)=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
function monthEnd(m:string){const [y,n]=m.split('-').map(Number);return new Date(Date.UTC(y,n,0)).toISOString().slice(0,10);}
export function salaryMonthProjection(rows:Transaction[],month:string,today:string){
 if(!validMonth(month)||!validDay(today)||month>today.slice(0,7))throw Error('invalid_salary_period');
 const start=month+'-01',end=monthEnd(month)<today?monthEnd(month):today;
 const prior=salaryLedger(rows.filter(t=>t.date<start)),closing=salaryLedger(rows.filter(t=>t.date<=end));
 if(closing.issues.size||prior.issues.size)throw Error('salary_ledger_review');
 const selected=rows.filter(t=>t.date>=start&&t.date<=end&&!isCarryForwardTransaction(t));
 const earnedRows=selected.filter(t=>t.type==='cash_added'&&!t.salaryMovement&&t.salarySource==='Salary');
 const sum=(list:Transaction[],funded=false)=>round(list.reduce((s,t)=>s+(funded?(closing.funding.get(t.id)?.salary||0):t.amount),0));
 const earned=sum(earnedRows),received=sum(selected.filter(t=>t.salaryMovement==='receive'),true);
 const ordinary=selected.filter(t=>!t.salaryMovement&&(t.type==='cash_expense'||t.type==='card_expense'));
 const cashSpent=sum(ordinary.filter(t=>t.type==='cash_expense'&&t.paymentMethod==='Cash'),true);
 const cardSpent=sum(ordinary.filter(t=>t.type==='card_expense'||t.type==='cash_expense'&&t.paymentMethod!=='Cash'),true);
 const lent=sum(selected.filter(t=>t.salaryMovement==='lend'),true),repay=sum(selected.filter(t=>t.salaryMovement==='repay'||t.salaryMovement==='cardpay'),true);
 const available=round(prior.unspentSalary+earned+received),used=round(available-closing.unspentSalary);
 if(Math.abs(round(used-cashSpent-cardSpent-lent-repay))>.01)throw Error('salary_reconciliation_required');
 const categories=new Map<string,number>();for(const t of ordinary){const n=closing.funding.get(t.id)?.salary||0;if(n)categories.set(t.category,round((categories.get(t.category)||0)+n));}
 return {month,opening:prior.unspentSalary,earned,received,available,used,remaining:closing.unspentSalary,cash:round(closing.salary+closing.salaryInGeneral),bank:closing.salaryInBank,cashSpent,cardSpent,lent,repay,dates:[...new Set(earnedRows.map(t=>t.date))].sort(),categories:[...categories].map(([name,amount])=>({name,amount})).sort((a,b)=>b.amount-a.amount||a.name.localeCompare(b.name))};
}
export function salaryProjection(w:{transactions:Transaction[];lendItems:LendItem[]},month:string,year:number,today:string){
 if(!Number.isInteger(year)||year<2000||year>Number(today.slice(0,4)))throw Error('invalid_salary_year');
 if(buildSheetsPreview(w).warnings.length)throw Error('ledger_review');
 const selected=salaryMonthProjection(w.transactions,month,today);
 const history=Array.from({length:12},(_,i)=>year+'-'+String(i+1).padStart(2,'0')).filter(m=>m<=today.slice(0,7)).map(m=>salaryMonthProjection(w.transactions,m,today));
 const paid=history.filter(m=>m.earned>0),total=round(paid.reduce((s,m)=>s+m.earned,0));
 return {selected,history,total,average:paid.length?round(total/paid.length):0,highest:Math.max(0,...paid.map(m=>m.earned)),paidMonths:paid.length};
}
/** Initial layout only: period selectors and refresh wiring belong to GS6.6. */
export function salaryInitialRequests(w:{transactions:Transaction[];lendItems:LendItem[]},month:string,year:number,today:string,syncedAt:string){
 const p=salaryProjection(w,month,year,today),s=p.selected,tab=PREMIUM_TABS[2],id=tab.sheetId,rowCount=Math.max(1000,65+s.categories.length);
 const requests:unknown[]=[...baseFormatting(tab,rowCount),...brandHeader(tab,'SALARY STATEMENT',syncedAt)];
 const block=(r:number,c:number,width:number,value:string|number,style:Record<string,unknown>={})=>{if(width>1)requests.push(merge(grid(id,r,r+1,c,c+width)));requests.push(reportRows(id,r,c,[[value]]));if(Object.keys(style).length)requests.push(formatRange(grid(id,r,r+1,c,c+width),style));};
 const amount=(r:number,c:number,width:number,n:number,color=PALETTE.text,size=12)=>block(r,c,width,n,{numberFormat:MONEY_FORMAT,horizontalAlignment:'RIGHT',textFormat:{fontFamily:'Arial',fontSize:size,bold:true,foregroundColor:color}});
 const heading=(r:number,c:number,width:number,title:string)=>{block(r,c,width,title);requests.push(sectionHeading(grid(id,r,r+1,c,c+width)));};
 block(4,1,3,'PERIOD');block(4,4,6,names[Number(month.slice(5))-1]+' '+month.slice(0,4),{backgroundColor:PALETTE.surface});block(4,16,3,'LKR',{horizontalAlignment:'RIGHT'});
 for(const [i,k] of ([['Available Salary',s.available,PALETTE.green],['Salary Used',s.used,PALETTE.red],['Remaining Salary',s.remaining,PALETTE.green]] as const).entries()){
 const c=1+i*6;requests.push(formatRange(grid(id,6,9,c,c+5),{backgroundColor:PALETTE.surface,borders:{top:{style:'SOLID_MEDIUM',color:k[2]}}}));block(6,c,5,k[0]);amount(7,c,5,k[1],k[2],22);}
 heading(10,1,18,'Remaining Salary Breakdown');
 for(const [i,a] of ([['Salary Cash',s.cash],['Salary in Bank',s.bank]] as const).entries()){const c=1+i*9;requests.push(formatRange(grid(id,12,14,c,c+9),{backgroundColor:PALETTE.surface}));block(12,c,9,a[0],{horizontalAlignment:'CENTER'});amount(13,c,9,a[1],PALETTE.green,18);requests.push(formatRange(grid(id,13,14,c,c+9),{horizontalAlignment:'CENTER'}));}
 heading(16,1,15,'Monthly Salary History');block(16,16,3,String(year),{horizontalAlignment:'RIGHT'});
 const cols=SALARY_HISTORY_COLUMNS.map(([left])=>left);
 const widths=SALARY_HISTORY_COLUMNS.map(([left,right])=>right-left);
 SALARY_HISTORY_COLUMNS.forEach(([left,right,title])=>block(18,left,right-left,title));
 requests.push(tableHeader(grid(id,18,19,1,19)));
 const history=Array.from({length:12},(_,i)=>p.history.find(m=>Number(m.month.slice(5))===12-i));
 history.forEach((m,i)=>{const r=19+i;
 block(r,cols[0],widths[0],m?names[Number(m.month.slice(5))-1]:'');block(r,cols[1],widths[1],m?(m.dates.join(', ')||'—'):'',{wrapStrategy:'WRAP'});
 const values=m?[m.opening,m.earned,m.used,m.remaining]:[0,0,0,0];
 values.forEach((n,j)=>amount(r,cols[j+2],widths[j+2],n,j===values.length-1?PALETTE.green:PALETTE.text));});
 requests.push({addConditionalFormatRule:{index:0,rule:{ranges:[grid(id,19,31,1,19)],booleanRule:{condition:{type:'CUSTOM_FORMULA',values:[{userEnteredValue:'=AND($B20<>"",'+salaryMonthKey+'=TEXT(DATE(VALUE($Q$17),32-ROW(),1),"yyyy-mm"))'}]},format:{backgroundColor:PALETTE.group}}}}});
 heading(33,1,18,'Annual Salary Summary');
 ([['Total salary received',p.total],['Average monthly salary',p.average],['Highest monthly salary',p.highest]] as const).forEach(([label,n],i)=>{const c=1+i*6;requests.push(formatRange(grid(id,35,37,c,c+6),{backgroundColor:PALETTE.surface}));block(35,c,6,label);amount(36,c,6,n,PALETTE.green,18);});
 heading(39,1,18,'Monthly Salary Trend');
 // Numeric chart source, one row per calendar month; missing future months remain blank.
 for(let i=0;i<12;i++){const m=p.history.find(x=>Number(x.month.slice(5))===i+1);requests.push(reportRows(id,41+i,1,[[names[i],m?.earned??null]]));}
 requests.push({addChart:{chart:{spec:{title:'Salary received',basicChart:{chartType:'COLUMN',legendPosition:'NO_LEGEND',axis:[{position:'BOTTOM_AXIS'},{position:'LEFT_AXIS',title:'LKR'}],domains:[{domain:{sourceRange:{sources:[grid(id,41,53,1,2)]}}}],series:[{series:{sourceRange:{sources:[grid(id,41,53,2,3)]}},targetAxis:'LEFT_AXIS',color:PALETTE.green}],headerCount:0}},position:{overlayPosition:{anchorCell:{sheetId:id,rowIndex:40,columnIndex:4},widthPixels:1000,heightPixels:310}}}}});
 heading(54,1,8,'Salary Usage');heading(54,10,9,'Salary Spending by Category');
 ([['Cash expenses',s.cashSpent],['Card expenses',s.cardSpent]] as const).forEach(([label,n],i)=>{block(56+i,1,5,label);amount(56+i,6,3,n);});
 s.categories.forEach((a,i)=>{block(56+i,10,5,a.name);amount(56+i,15,4,a.amount);});
 if(!s.categories.length)block(56,10,9,'No salary expenses in this period');
 checkRequestBudget(requests);return {rowCount,requests,projection:p};
}
