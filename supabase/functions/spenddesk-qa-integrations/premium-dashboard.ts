/** GS6.2: P1.5 Dashboard projection and initial layout; no network or writes. */
import type {Transaction,LendItem} from './finance.ts';
import {buildSheetsPreview} from './mirror.ts';
import {salaryLedger,salaryActive} from './salaryLedger.ts';
import {calculateRunningBalances,sortTransactionsChronological} from './calculations.ts';
import {PREMIUM_TABS,PALETTE,MONEY_FORMAT,grid,merge,formatRange,reportRows,baseFormatting,brandHeader,sectionHeading,tableHeader,checkRequestBudget} from './premium-format.ts';
export type Period='All time'|'Today'|'This week'|'This month'|'Custom';
export type Bounds={start:string;end:string};
const round=(n:number)=>Math.round(n*100)/100;
const date=(s:string)=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(s))throw Error('invalid_report_date');const d=new Date(s+'T00:00:00Z');if(!Number.isFinite(d.valueOf())||d.toISOString().slice(0,10)!==s)throw Error('invalid_report_date');return d;};
export function dashboardBounds(period:Period,today:string,custom?:Bounds):Bounds{
 const d=date(today);
 if(period==='All time')return {start:'0001-01-01',end:'9999-12-31'};
 if(period==='Today')return {start:today,end:today};
 if(period==='This month')return {start:today.slice(0,7)+'-01',end:today};
 if(period==='This week'){d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);return {start:d.toISOString().slice(0,10),end:today};}
 if(period!=='Custom'||!custom)throw Error('custom_period_required');
 date(custom.start);date(custom.end);if(custom.start>custom.end)throw Error('invalid_report_period');return custom;
}
// Match the native Dashboard's daily wallet and shortfall semantics.
export function dashboardDailyWallet(transactions:Transaction[],day:string){
 const history=transactions.filter(t=>t.date<=day),daily=sortTransactionsChronological(history.filter(t=>t.date===day));
 const active=salaryActive(transactions);
 if(active){
  const ledger=salaryLedger(history,{generalDay:day});
  return {wallet:ledger.total,outOfWallet:Math.max(0,round(daily.reduce((n,t)=>n+(ledger.running.get(t.id)?.outOfWallet??0),0)))};
 }
 const running=calculateRunningBalances(daily),last=daily.at(-1);
 return {wallet:last?running.get(last.id)?.balance??0:0,outOfWallet:Math.max(0,round(daily.reduce((n,t)=>n+(running.get(t.id)?.outOfWallet??0),0)))};
}
export function dashboardProjection(w:{transactions:Transaction[];lendItems:LendItem[]},bounds:Bounds){
 date(bounds.start);date(bounds.end);if(bounds.start>bounds.end)throw Error('invalid_report_period');
 const mirror=buildSheetsPreview(w);if(mirror.warnings.length)throw Error('ledger_review');
 const all=mirror.tabs[0].rows.slice(1),through=all.filter(r=>String(r[1])<=bounds.end),selected=through.filter(r=>String(r[1])>=bounds.start);
 const sum=(column:number,rows=selected)=>round(rows.reduce((s,r)=>s+Number(r[column]||0),0));
 const prior=salaryLedger(w.transactions.filter(t=>t.date<bounds.start));
 const closing=salaryLedger(w.transactions.filter(t=>t.date<=bounds.end));
 const periodTx=w.transactions.filter(t=>t.date>=bounds.start&&t.date<=bounds.end&&!t.isCarryForward&&!/yesterday balance continued/i.test(t.notes||''));
 const salaryReceived=round(periodTx.filter(t=>t.type==='cash_added'&&t.salarySource==='Salary'&&!t.salaryMovement).reduce((s,t)=>s+t.amount,0));
 const loanReceived=round(periodTx.filter(t=>t.salaryMovement==='receive').reduce((s,t)=>s+(closing.funding.get(t.id)?.salary||0),0));
 const salaryUsed=round(prior.unspentSalary+salaryReceived+loanReceived-closing.unspentSalary);
 const cats=new Map<string,number>(),weekdays=Array.from({length:7},(_,i)=>({name:['Mon','Tue','Wed','Thu','Fri','Sat','Sun'][i],amount:0}));
 for(const r of selected){const n=Number(r[15])+Number(r[16]);if(!n)continue;const key=String(r[4]||'Other');cats.set(key,round((cats.get(key)||0)+n));const i=(date(String(r[1])).getUTCDay()+6)%7;weekdays[i].amount=round(weekdays[i].amount+n);}
 const spending=round(sum(15)+sum(16));
 const daily=bounds.start===bounds.end?dashboardDailyWallet(w.transactions,bounds.end):null;
 return {wallet:daily?.wallet??(through.length?Number(through[through.length-1][17]||0):0),income:sum(14),cashSpent:sum(15),digital:sum(16),spending,outOfWallet:daily?.outOfWallet??sum(18,through),opening:prior.unspentSalary,salaryReceived,loanReceived,salaryUsed,remaining:closing.unspentSalary,salaryCash:round(closing.salary+closing.salaryInGeneral),salaryBank:closing.salaryInBank,categories:[...cats].map(([name,amount])=>({name,amount,share:spending?amount/spending:0})).sort((a,b)=>b.amount-a.amount||a.name.localeCompare(b.name)),weekdays};
}
/** Initial layout only. Caller must verify a newly created managed tab.
 * Period changes require a fresh projection; no inert dropdown is installed. */
export function dashboardInitialRequests(w:{transactions:Transaction[];lendItems:LendItem[]},period:Period,today:string,syncedAt:string,custom?:Bounds){
 const bounds=dashboardBounds(period,today,custom),p=dashboardProjection(w,bounds),tab=PREMIUM_TABS[0],id=tab.sheetId;
 const rows=Math.max(1000,32+p.categories.length),requests:unknown[]=[...baseFormatting(tab,rows),...brandHeader(tab,'PERSONAL FINANCE STATEMENT',syncedAt)];
 const block=(r:number,c:number,width:number,value:string|number,style:Record<string,unknown>={})=>{if(width>1)requests.push(merge(grid(id,r,r+1,c,c+width)));requests.push(reportRows(id,r,c,[[value]]));if(Object.keys(style).length)requests.push(formatRange(grid(id,r,r+1,c,c+width),style));};
 const amount=(r:number,c:number,width:number,n:number,color=PALETTE.text,size=12)=>block(r,c,width,n,{numberFormat:MONEY_FORMAT,horizontalAlignment:'RIGHT',textFormat:{fontFamily:'Arial',fontSize:size,bold:true,foregroundColor:color}});
 block(4,1,3,'REPORTING PERIOD');block(4,4,5,period,{backgroundColor:PALETTE.surface});block(4,16,3,'LKR',{horizontalAlignment:'RIGHT'});
 if(period==='Custom'){block(5,1,8,'From: '+bounds.start);block(5,10,9,'To: '+bounds.end);}
 for(const [i,k] of ([['Cash Balance',p.wallet,PALETTE.green],['Remaining Salary',p.remaining,PALETTE.green],['Total Spending',p.spending,PALETTE.red]] as const).entries()){
 const c=1+i*6;requests.push(formatRange(grid(id,7,10,c,c+5),{backgroundColor:PALETTE.surface,borders:{top:{style:'SOLID_MEDIUM',color:k[2]}}}));block(7,c,5,k[0]);amount(8,c,5,k[1],k[2],22);
 }
 block(11,1,8,'Cash Flow');block(11,10,9,'Salary Overview');requests.push(sectionHeading(grid(id,11,12,1,9)),sectionHeading(grid(id,11,12,10,19)));
 const flow=[['Cash In',p.income],['Cash Spent',p.cashSpent],['Card & Digital',p.digital],['Out of Wallet',p.outOfWallet]] as const;
 const salary=[['Previous salary balance',p.opening],['Salary received',p.salaryReceived],['Salary used',p.salaryUsed]] as const;
 flow.forEach(([label,n],i)=>{block(13+i,1,5,label);amount(13+i,6,3,n);});
 salary.forEach(([label,n],i)=>{block(13+i,10,5,label);amount(13+i,15,4,n);});

 for(const [i,a] of ([['Salary Cash',p.salaryCash],['Salary in Bank',p.salaryBank]] as const).entries()){const c=10+i*4;requests.push(formatRange(grid(id,18,20,c,c+4),{backgroundColor:PALETTE.surface}));block(18,c,4,a[0],{horizontalAlignment:'CENTER'});amount(19,c,4,a[1],PALETTE.green,16);requests.push(formatRange(grid(id,19,20,c,c+4),{horizontalAlignment:'CENTER'}));}
 block(22,1,8,'Spending by Category');block(22,10,9,'Spending by Weekday');requests.push(sectionHeading(grid(id,22,23,1,9)),sectionHeading(grid(id,22,23,10,19)));
 block(24,1,4,'Category');block(24,5,2,'Amount');block(24,7,2,'Spending');requests.push(tableHeader(grid(id,24,25,1,9)));
 p.categories.forEach((a,i)=>{block(25+i,1,4,a.name);amount(25+i,5,2,a.amount);block(25+i,7,2,a.share,{numberFormat:{type:'PERCENT',pattern:'0.0%'},horizontalAlignment:'RIGHT'});});
 if(!p.categories.length)block(25,1,8,'No spending in this period');
 p.weekdays.forEach((a,i)=>{block(25+i,10,3,a.name);amount(25+i,13,6,a.amount);});
 requests.push({addChart:{chart:{spec:{basicChart:{chartType:'COLUMN',legendPosition:'NO_LEGEND',axis:[{position:'BOTTOM_AXIS'},{position:'LEFT_AXIS',title:'LKR'}],domains:[{domain:{sourceRange:{sources:[grid(id,25,32,10,11)]}}}],series:[{series:{sourceRange:{sources:[grid(id,25,32,13,14)]}},targetAxis:'LEFT_AXIS',color:PALETTE.green}],headerCount:0}},position:{overlayPosition:{anchorCell:{sheetId:id,rowIndex:24,columnIndex:10},widthPixels:640,heightPixels:255}}}}});
 checkRequestBudget(requests);return {rowCount:rows,requests,projection:p};
}
