/** GS6.5: L1.3 unified lending statement. Pure report projection. */
import type {Transaction,LendItem} from './finance.ts';
import {buildSheetsPreview} from './mirror.ts';
import {PREMIUM_TABS,PALETTE,MONEY_FORMAT,grid,merge,formatRange,reportRows,baseFormatting,brandHeader,panelHeading,PANEL_HEADING_HEIGHT,outline,contentPanel,accountingBorders,tableBanding,reportEnd,centeredSummary,cellPadding,tableHeader,numericRange,rowHeight,checkRequestBudget,type ReportCell} from './premium-format.ts';
const round=(n:number)=>Math.round(n*100)/100;
function validDay(s:string){return /^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;}
export function lendingProjection(w:{transactions:Transaction[];lendItems:LendItem[]},today:string){
 if(!validDay(today))throw Error('invalid_report_date');
 if(buildSheetsPreview(w).warnings.length)throw Error('ledger_review');
 const loans=w.lendItems.map(l=>{
  if(!validDay(l.date)||(l.dueDate&&!validDay(l.dueDate)))throw Error('invalid_loan_date');
  const paid=round(l.settledAmount??(l.status==='settled'?l.amount:0)),remaining=round(l.amount-paid);
  const status=l.status==='settled'?'Settled':l.dueDate&&l.dueDate<today&&remaining>0?'Overdue':paid>0?'Partial':'Pending';
  return {...l,paid,remaining,displayStatus:status};
 });
 const active=loans.filter(l=>l.status==='pending').sort((a,b)=>(a.dueDate||'9999-12-31').localeCompare(b.dueDate||'9999-12-31')||b.date.localeCompare(a.date)||b.createdAt-a.createdAt||a.id.localeCompare(b.id));
 const summarize=(direction:'lent'|'borrowed')=>{const records=active.filter(l=>l.type===direction);return {records,total:round(records.reduce((s,l)=>s+l.amount,0)),paid:round(records.reduce((s,l)=>s+l.paid,0)),remaining:round(records.reduce((s,l)=>s+l.remaining,0))};};
 const settled=loans.filter(l=>l.status==='settled').sort((a,b)=>(b.settledAt||'').localeCompare(a.settledAt||'')||b.date.localeCompare(a.date)||a.id.localeCompare(b.id));
 return {lent:summarize('lent'),borrowed:summarize('borrowed'),settled};
}
/** Only for new, verified managed presentation tabs. */
export function lendingInitialRequests(w:{transactions:Transaction[];lendItems:LendItem[]},today:string,syncedAt:string){
 const p=lendingProjection(w,today),tab=PREMIUM_TABS[3],id=tab.sheetId,end=reportEnd(tab);
 const rowCount=Math.max(1000,30+p.lent.records.length+p.borrowed.records.length+p.settled.length);
 const requests:unknown[]=[...baseFormatting(tab,rowCount),...brandHeader(tab,'Lend & Borrow',syncedAt)];
 const block=(r:number,c:number,width:number,value:ReportCell,style:Record<string,unknown>={})=>{if(width>1)requests.push(merge(grid(id,r,r+1,c,c+width)));requests.push(reportRows(id,r,c,[[value]]));if(Object.keys(style).length)requests.push(formatRange(grid(id,r,r+1,c,c+width),style));};
 let r=5;
 requests.push(rowHeight(id,3,5,14));
 for(const [i,s] of [p.lent,p.borrowed].entries()){
  const color=i?PALETTE.red:PALETTE.green;
  const labels=i?['Total borrowed','Repaid','Money to repay']:['Total lent','Received','Money to receive'];
  const panelEnd=r+4+Math.max(1,s.records.length);
  requests.push(...contentPanel(grid(id,r,panelEnd,1,end)));
  block(r,1,9,i?'Money Borrowed':'Money Lent');
  requests.push(panelHeading(grid(id,r,r+1,1,end),i?PALETTE.red:PALETTE.brand));
  if(i)requests.push(formatRange(grid(id,r,r+1,1,end),{backgroundColor:{red:231/255,green:216/255,blue:213/255}}));
  requests.push(rowHeight(id,r,r+1,PANEL_HEADING_HEIGHT),rowHeight(id,r+1,r+2,46),rowHeight(id,r+2,r+3,42));
  [s.total,s.paid,s.remaining].forEach((n,j)=>{
   const c=1+j*3;
   block(r+1,c,3,labels[j]);block(r+2,c,3,n);
   requests.push(...centeredSummary(id,r+1,c,c+3,j===2?color:PALETTE.text,false,i?PALETTE.redSurface:PALETTE.surface));
   if(j>0)requests.push({updateBorders:{range:grid(id,r+1,r+3,c,c+3),left:{style:'SOLID_MEDIUM',colorStyle:{rgbColor:PALETTE.border}}}});
  });
  const header=r+3;
  requests.push(reportRows(id,header,1,[['Person','Date','Reason','Source','Amount',i?'Repaid':'Received','Remaining','Due date','Status']]),tableHeader(grid(id,header,header+1,1,end)),formatRange(grid(id,header,header+1,5,8),{horizontalAlignment:'RIGHT'}));
  requests.push(accountingBorders(grid(id,header,header+1,1,end)));
  for(const col of [2,8,9])requests.push(formatRange(grid(id,header,header+1,col,col+1),{horizontalAlignment:'CENTER'}));
  const body=s.records.map(l=>[l.personName,l.date,l.thingsOrReason||'',l.salarySource??'—',l.amount,l.paid,l.remaining,l.dueDate??'—',l.displayStatus] as ReportCell[]);
  if(body.length){
   const populated=grid(id,header+1,header+1+body.length,1,end);
   requests.push(...tableBanding(populated),accountingBorders(populated),reportRows(id,header+1,1,body),numericRange(grid(id,header+1,header+1+body.length,5,8)),formatRange(grid(id,header+1,header+1+body.length,3,4),{wrapStrategy:'WRAP'}),formatRange(grid(id,header+1,header+1+body.length,7,8),{textFormat:{fontFamily:'Arial',bold:true,foregroundColor:color}}));
   requests.push(formatRange(grid(id,header+1,header+1+body.length,1,end),{padding:cellPadding}));
   for(const col of [2,8,9])requests.push(formatRange(grid(id,header+1,header+1+body.length,col,col+1),{horizontalAlignment:'CENTER'}));
   s.records.forEach((l,j)=>requests.push(formatRange(grid(id,header+1+j,header+2+j,9,10),{textFormat:{fontFamily:'Arial',bold:true,foregroundColor:l.displayStatus==='Overdue'?PALETTE.red:PALETTE.amber}})));
  }else block(header+1,1,9,i?'No active borrowing records':'No active lending records',{textFormat:{foregroundColor:PALETTE.muted},horizontalAlignment:'CENTER'});
  requests.push(outline(grid(id,r,panelEnd,1,end)),rowHeight(id,header,panelEnd,34),
   rowHeight(id,panelEnd-1,panelEnd,body.length?34:44),rowHeight(id,panelEnd,panelEnd+1,36),
   {updateBorders:{range:grid(id,r+1,r+3,1,end),top:{style:'SOLID_MEDIUM',colorStyle:{rgbColor:color}}}});

  r=panelEnd+1;
 }
 const h=r+1;
 requests.push(...contentPanel(grid(id,r,h+1+Math.max(1,p.settled.length),1,end)));
 block(r,1,9,'Settlement History');
 requests.push(rowHeight(id,r,r+1,PANEL_HEADING_HEIGHT),panelHeading(grid(id,r,r+1,1,end)),accountingBorders(grid(id,h,h+1+p.settled.length,1,end)));
 for(const [c,width,label] of [[1,1,'Person'],[2,1,'Type'],[3,2,'Original date'],[5,2,'Amount'],[7,3,'Settled date']] as const)block(h,c,width,label);
 requests.push(tableHeader(grid(id,h,h+1,1,end)),formatRange(grid(id,h,h+1,5,7),{horizontalAlignment:'RIGHT'}));
 if(!p.settled.length)block(h+1,1,9,'No settled records',{textFormat:{foregroundColor:PALETTE.muted},horizontalAlignment:'CENTER'});
 if(p.settled.length)requests.push(...tableBanding(grid(id,h+1,h+1+p.settled.length,1,end)));
 p.settled.forEach((l,i)=>{const row=h+1+i;block(row,1,1,l.personName);block(row,2,1,l.type==='lent'?'Lent':'Borrowed');block(row,3,2,l.date);block(row,5,2,l.amount,{numberFormat:MONEY_FORMAT,horizontalAlignment:'RIGHT'});block(row,7,3,l.settledAt?.slice(0,10)||'—');});
 requests.push(rowHeight(id,h,h+1+Math.max(1,p.settled.length),34),outline(grid(id,r,h+1+Math.max(1,p.settled.length),1,end)));
 if(!p.settled.length)requests.push(rowHeight(id,h+1,h+2,44));
 checkRequestBudget(requests);return {rowCount,requests,projection:p};
}
