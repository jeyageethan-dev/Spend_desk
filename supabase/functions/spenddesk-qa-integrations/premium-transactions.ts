/** GS6.3: T3 transaction statement. Pure projection; never modifies source records. */
import type {Transaction,LendItem} from './finance.ts';
import {buildSheetsPreview} from './mirror.ts';
import {salaryLedger,fundingLabel} from './salaryLedger.ts';
import {PREMIUM_TABS,PALETTE,grid,merge,formatRange,reportRows,baseFormatting,brandHeader,outline,contentPanel,accountingBorders,tableBanding,reportEnd,cellPadding,tableHeader,numericRange,rowHeight,checkRequestBudget,type ReportCell} from './premium-format.ts';
const movementLabels={transfer:'Transfer',withdraw:'Withdrawal',cardpay:'Card settlement',lend:'Money lent',borrow:'Money borrowed',receive:'Loan received',repay:'Loan repayment',external:'External expense'} as const;
export function transactionProjection(w:{transactions:Transaction[];lendItems:LendItem[]}){
 const mirror=buildSheetsPreview(w);if(mirror.warnings.length)throw Error('ledger_review');
 const byId=new Map(w.transactions.map(t=>[t.id,t])),ledger=salaryLedger(w.transactions);
 return mirror.tabs[0].rows.slice(1).reverse().map(r=>{
  const t=byId.get(String(r[0]));if(!t)throw Error('missing_report_transaction');
  const carry=r[11]===true,move=t.salaryMovement,internal=!!move&&move!=='external';
  const kind=carry?'Opening balance':move?movementLabels[move]:t.type==='cash_added'?'Cash In':t.type==='card_expense'||t.paymentMethod!=='Cash'?'Card / Digital':'Cash Expense';
  const sign=carry||internal?0:t.type==='cash_added'?1:-1;
  const source=fundingLabel(t,ledger);
  return {id:t.id,date:t.date,tone:carry||internal?'movement':sign===1?'income':'expense',cells:[t.time||'—',kind,t.category||'—',t.notes||'—',source||'—',t.paymentMethod||'—',sign===-1?-t.amount:t.amount,r[17],Number(r[18]||0),Number(r[16]||0)] as ReportCell[]};
 });
}
export function transactionsInitialRequests(w:{transactions:Transaction[];lendItems:LendItem[]},syncedAt:string){
 const tab=PREMIUM_TABS[1],id=tab.sheetId,end=reportEnd(tab),heading=5,header=5,first=6,records=transactionProjection(w);
 const days=new Set(records.map(r=>r.date)).size,rowCount=Math.max(1000,9+records.length+days);
 const requests:unknown[]=[...baseFormatting(tab,rowCount),...brandHeader(tab,'Transactions',syncedAt)];
 // B:K: Time, Type, Category, Note, Source, Payment, Amount, Balance, OOW, Card payment.
 // Align physical widths to the ten approved visible columns.
 requests.push(rowHeight(id,3,5,14));
 requests.push(reportRows(id,header,1,[['Time','Type','Category','Note','Source','Payment','Amount','Balance','Out of Wallet','Card payment']]),
  tableHeader(grid(id,header,first,1,end)),rowHeight(id,header,first,34),
  formatRange(grid(id,header,first,7,end),{horizontalAlignment:'RIGHT'}),
  {updateSheetProperties:{properties:{sheetId:id,gridProperties:{frozenRowCount:first}},fields:'gridProperties.frozenRowCount'}});
 for(const col of [1,6])requests.push(formatRange(grid(id,header,first,col,col+1),{horizontalAlignment:'CENTER'}));
 const data:ReportCell[][]=[],groups:number[]=[],tones:{r:number;tone:string;note:string}[]=[];
 let previous='';
 for(const rec of records){
  if(rec.date!==previous){
   previous=rec.date;const d=new Date(rec.date+'T00:00:00Z');if(!Number.isFinite(d.valueOf())||d.toISOString().slice(0,10)!==rec.date)throw Error('invalid_transaction_date');
   groups.push(first+data.length);data.push([new Intl.DateTimeFormat('en-GB',{timeZone:'UTC',day:'2-digit',month:'short',year:'numeric',weekday:'long'}).format(d),...Array(9).fill(null)]);
  }
  tones.push({r:first+data.length,tone:rec.tone,note:String(rec.cells[3])});data.push(rec.cells);
 }
 if(!data.length)data.push(['No transactions yet',...Array(9).fill(null)]);
 requests.push(...contentPanel(grid(id,first,first+data.length,1,end)),accountingBorders(grid(id,header,first,1,end)),reportRows(id,first,1,data),formatRange(grid(id,first,first+data.length,1,7),{horizontalAlignment:'LEFT',padding:cellPadding}),numericRange(grid(id,first,first+data.length,7,end)));
 requests.push(rowHeight(id,first,first+data.length,34),formatRange(grid(id,first,first+data.length,4,5),{wrapStrategy:'WRAP'}));
 for(const [index,row] of groups.entries()){
  const band=grid(id,row,row+1,1,end);
  const body=grid(id,row+1,groups[index+1]??first+data.length,1,end);
  requests.push(merge(band),formatRange(band,{backgroundColor:PALETTE.group,textFormat:{fontFamily:'Arial',fontSize:11,bold:true,foregroundColor:PALETTE.green},horizontalAlignment:'LEFT'}),
   ...tableBanding(body),accountingBorders(body));
 }
 for(const {r,tone,note} of tones){
  const lines=note.split('\n').reduce((total,line)=>total+Math.max(1,Math.ceil(line.length/24)),0);
  for(const col of [1,6])requests.push(formatRange(grid(id,r,r+1,col,col+1),{horizontalAlignment:'CENTER'}));
  if(lines>1)requests.push(rowHeight(id,r,r+1,Math.min(300,12+lines*19)));
  requests.push(formatRange(grid(id,r,r+1,7,8),{textFormat:{fontFamily:'Arial',bold:true,foregroundColor:tone==='movement'?PALETTE.blue:tone==='income'?PALETTE.green:PALETTE.red}}));
 }
 requests.push(outline(grid(id,heading,first+data.length,1,end)));
 checkRequestBudget(requests);return {rowCount,requests,recordCount:records.length};
}
