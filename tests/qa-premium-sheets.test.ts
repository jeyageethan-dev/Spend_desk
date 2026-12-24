import assert from 'node:assert/strict';
import test from 'node:test';
import {MIRROR_TABS} from '../supabase/functions/spenddesk-qa-integrations/mirror.ts';
import {planOwnedPremiumInstallation,PREMIUM_CATEGORY_CAPACITY} from '../supabase/functions/spenddesk-qa-integrations/premium-install.ts';
import {planFullPremiumRefresh} from '../supabase/functions/spenddesk-qa-integrations/premium-full-refresh.ts';
import {assertPremiumOwnership} from '../supabase/functions/spenddesk-qa-integrations/premium-ownership.ts';
import {salaryMonthProjection} from '../supabase/functions/spenddesk-qa-integrations/premium-salary.ts';
import {lendingProjection} from '../supabase/functions/spenddesk-qa-integrations/premium-lending.ts';
import {literalCell,PREMIUM_REQUEST_MAX_BYTES} from '../supabase/functions/spenddesk-qa-integrations/premium-format.ts';
import type {Transaction,LendItem} from '../supabase/functions/spenddesk-qa-integrations/finance.ts';
const today='2026-12-15',stamp=today+'T00:00:00Z',resource='fixture-spreadsheet-id',identity='a'.repeat(32);
const tx:Transaction={id:'income',date:'2026-12-01',type:'cash_added',category:'Income / Top-up',amount:85000,paymentMethod:'Cash',notes:'',createdAt:1,salarySource:'Salary',salaryCashAmount:85000};
const expense:Transaction={id:'food',date:'2026-12-02',type:'cash_expense',category:'Food',amount:25000,paymentMethod:'Cash',notes:'=1+1',createdAt:2,salarySource:'Salary'};
const w={transactions:[tx,expense],lendItems:[] as LendItem[]};
function book():any{return {spreadsheetId:resource,sheets:[...MIRROR_TABS.map((title,i)=>({properties:{title,sheetId:100+i,gridProperties:{rowCount:1000,columnCount:30}}})),{properties:{title:'Personal notes',sheetId:77,gridProperties:{rowCount:10,columnCount:10}}}]};}
function installed():any{
 const b=book(),plan=planOwnedPremiumInstallation(w,b,resource,identity,today,stamp);
 for(const r of plan.requests as any[]){
  if(r.addSheet)b.sheets.push({properties:r.addSheet.properties});
  if(r.addChart){const chart=r.addChart.chart;const target=b.sheets.find((s:any)=>s.properties.sheetId===chart.position.overlayPosition.anchorCell.sheetId);(target.charts??=[]).push({...chart,chartId:target.properties.sheetId+100});}
  if(r.addConditionalFormatRule){const rule=r.addConditionalFormatRule.rule;const target=b.sheets.find((s:any)=>s.properties.sheetId===rule.ranges[0].sheetId);(target.conditionalFormats??=[]).splice(r.addConditionalFormatRule.index,0,rule);}
  if(r.createDeveloperMetadata){const m=r.createDeveloperMetadata.developerMetadata,target=m.location.spreadsheet?b:b.sheets.find((s:any)=>s.properties.sheetId===m.location.sheetId);(target.developerMetadata??=[]).push(m);}
 }
 return b;
}
test('salary usage reconciles and does not double count cash balance',()=>{
 const p=salaryMonthProjection(w.transactions,'2026-12',today);
 assert.equal(p.earned,85000);assert.equal(p.used,25000);assert.equal(p.remaining,60000);assert.equal(p.cash+p.bank,p.remaining);
});
test('untrusted formula-like text stays literal',()=>assert.deepEqual(literalCell('=1+1'),{userEnteredValue:{stringValue:'=1+1'}}));
test('empty workspace can install with four visible reports and hidden helper',()=>{
 const plan=planOwnedPremiumInstallation({transactions:[],lendItems:[]},book(),resource,identity,today,stamp);
 const adds=(plan.requests as any[]).filter(r=>r.addSheet).map(r=>r.addSheet.properties);
 assert.equal(adds.length,5);assert.equal(adds.filter(p=>p.hidden).length,1);
 assert.equal(plan.categoryCapacity,PREMIUM_CATEGORY_CAPACITY);
});
test('new Dashboard starts on Today and transfers that default to the visible selector',()=>{
 const requests=planOwnedPremiumInstallation(w,book(),resource,identity,today,stamp).requests as any[];
 assert.ok(requests.some(r=>r.updateCells?.range?.sheetId===200&&r.updateCells.range.startRowIndex===4&&r.updateCells.range.startColumnIndex===4&&r.updateCells.rows?.[0]?.values?.[0]?.userEnteredValue?.stringValue==='Today'));
 assert.ok(requests.some(r=>r.copyPaste?.source?.sheetId===200&&r.copyPaste.source.startRowIndex===4&&r.copyPaste.source.startColumnIndex===4&&r.copyPaste.destination.startColumnIndex===16));
});

test('install refuses existing reserved name and ID',()=>{
 for(const properties of [{sheetId:99,title:'dashboard'},{sheetId:204,title:'Personal'}]){
  const b=book();b.sheets.push({properties:{...properties,gridProperties:{rowCount:10,columnCount:10}}});
  assert.throws(()=>planOwnedPremiumInstallation(w,b,resource,identity,today,stamp));
 }
});
test('refresh checks metadata and never writes user sheet or selector values',()=>{
 const b=installed();
 assertPremiumOwnership(b,resource,identity);
 const plan=planFullPremiumRefresh(w,b,resource,identity,today,stamp,PREMIUM_CATEGORY_CAPACITY);
 for(const r of plan.requests as any[]){
  const op=Object.values(r)[0] as any;
  assert.notEqual(op.range?.sheetId??op.properties?.sheetId,77);
  if(r.updateCells&&[200,202].includes(op.range.sheetId))assert.equal(op.range.startRowIndex,2);
 }
 b.sheets.find((s:any)=>s.properties.sheetId===204).developerMetadata=[];
 assert.throws(()=>planFullPremiumRefresh(w,b,resource,identity,today,stamp,PREMIUM_CATEGORY_CAPACITY));
});
test('partial and overdue loan values reconcile',()=>{
 const l:LendItem={id:'loan',personName:'Fixture',thingsOrReason:'Test',amount:10000,settledAmount:3000,type:'lent',status:'pending',date:'2026-12-01',dueDate:'2026-12-10',createdAt:1};
 const p=lendingProjection({transactions:[],lendItems:[l]},today);
 assert.equal(p.lent.total,10000);assert.equal(p.lent.paid,3000);assert.equal(p.lent.remaining,7000);assert.equal(p.lent.records[0].displayStatus,'Overdue');
});
test('premium presentation repair corrects empty category slots without replacing selectors or user tabs',()=>{
 const plan=planFullPremiumRefresh(w,installed(),resource,identity,today,stamp,PREMIUM_CATEGORY_CAPACITY,true);
 const updates=(plan.requests as any[]).filter(r=>r.updateChartSpec).map(r=>r.updateChartSpec);
 assert.deepEqual(updates.map(r=>r.chartId),[300,302]);
 assert.ok(updates.every(r=>r.spec.basicChart.series[0].colorStyle.rgbColor.green>0));
 assert.equal((plan.requests as any[]).filter(r=>[200,202].includes(r.updateBorders?.range.sheetId)&&r.updateBorders?.top?.style==='SOLID_MEDIUM'&&[6,7].includes(r.updateBorders.range.startRowIndex)).length,6);
 const formulas=(plan.requests as any[]).flatMap(r=>{
  const u=r.updateCells;
  return u?[{range:u.range,formula:u.rows?.[0]?.values?.[0]?.userEnteredValue?.formulaValue}]:[];
 });
 assert.ok(formulas.some(x=>x.range.sheetId===200&&x.range.startRowIndex===26&&x.formula?.includes('IFERROR(INDEX(')));
 assert.ok(formulas.some(x=>x.range.sheetId===202&&x.range.startRowIndex===57&&x.formula?.includes('IFERROR(INDEX(')));
 assert.ok(formulas.some(x=>x.range.sheetId===200&&x.range.startRowIndex===8&&x.formula?.includes('XLOOKUP(')));
 for(const [id,row,col] of [[200,4,4],[200,5,2],[200,5,5],[202,4,4],[202,16,16]]){
  assert.ok(!formulas.some(({range:r})=>r.sheetId===id&&r.startRowIndex<=row&&r.endRowIndex>row&&r.startColumnIndex<=col&&r.endColumnIndex>col));
 }
 assert.ok((plan.requests as any[]).every(r=>!r.addSheet&&!r.deleteSheet));
});
test('v1 workbooks upgrade atomically while preserving native chart IDs and filters',()=>{
 const existing=installed();
 for(const item of [existing,...existing.sheets]){
  for(const metadata of item.developerMetadata??[])if(metadata.metadataKey==='spenddesk.qa.premium.version')metadata.metadataValue='1';
 }
 for(const id of [200,202]){
  const sheet=existing.sheets.find((s:any)=>s.properties.sheetId===id);
  sheet.charts=[{chartId:id+100, spec:{basicChart:{domains:[{domain:{sourceRange:{sources:[{sheetId:id}]}}}]}}}];
  if(id===202)sheet.conditionalFormats=[{booleanRule:{condition:{values:[{userEnteredValue:'=AND($B20<>"",TO_TEXT($E$5)=TEXT(DATE(VALUE($Q$17),32-ROW(),1),"yyyy-mm"))'}]}}}];
 }
 const requests=planFullPremiumRefresh(w,existing,resource,identity,today,stamp,PREMIUM_CATEGORY_CAPACITY,true).requests as any[];
 assert.equal(requests.filter(r=>r.updateChartSpec).length,2);
 assert.ok(requests.filter(r=>r.updateChartSpec).every(r=>r.updateChartSpec.spec.basicChart.domains[0].domain.sourceRange.sources[0].sheetId===204));
 assert.equal(requests.filter(r=>r.updateDeveloperMetadata).length,1);
 assert.ok(!requests.some(r=>r.deleteSheet||r.addSheet||r.addChart||r.deleteEmbeddedObject));
 for(const [id,row,col] of [[200,5,2],[200,5,5],[77,0,0]]){
  assert.ok(!requests.some(r=>{
   const range=r.updateCells?.range;
   return range?.sheetId===id&&range.startRowIndex<=row&&range.endRowIndex>row&&range.startColumnIndex<=col&&range.endColumnIndex>col;
  }));
 }
 existing.sheets.find((s:any)=>s.properties.sheetId===200).charts=[];
 assert.throws(()=>planFullPremiumRefresh(w,existing,resource,identity,today,stamp,PREMIUM_CATEGORY_CAPACITY,true));
});

test('v2 visual upgrade applies matching report widths and never overwrites filters',()=>{
 const existing=installed();
 for(const target of [existing,...existing.sheets]){
  for(const metadata of target.developerMetadata??[])if(metadata.metadataKey==='spenddesk.qa.premium.version')metadata.metadataValue='2';
 }
 const requests=planFullPremiumRefresh(w,existing,resource,identity,today,stamp,PREMIUM_CATEGORY_CAPACITY).requests as any[];
 for(const [id,end] of [[200,19],[201,11],[202,19],[203,10]]){
  const columns=requests.map(r=>r.updateDimensionProperties).filter(r=>r?.range.sheetId===id&&r.range.dimension==='COLUMNS'&&r.range.startIndex>0&&r.range.startIndex<end);
  assert.equal(columns.reduce((width,r)=>width+r.properties.pixelSize,0)+columns.length-1,1136);
 }
 const rewrites=requests.filter(r=>r.updateCells?.range.sheetId===201);
 assert.ok(rewrites.every(r=>!JSON.stringify(r).includes('All records')&&!JSON.stringify(r).includes('LKR')));
 for(const [id,row,col] of [[200,5,2],[200,5,5],[77,0,0]]){
  assert.ok(!requests.some(r=>{
   const range=r.updateCells?.range;
   return range?.sheetId===id&&range.startRowIndex<=row&&range.endRowIndex>row&&range.startColumnIndex<=col&&range.endColumnIndex>col;
  }));
 }
 assert.ok(requests.some(r=>r.updateDeveloperMetadata?.developerMetadata.metadataValue==='11'));
 assert.ok(!requests.some(r=>r.deleteSheet||r.addSheet||r.addChart||r.deleteEmbeddedObject));
});

test('v6 Desktop V2 upgrade matches the measured envelope and safely moves the Dashboard filter',()=>{
 const existing=installed();
 for(const target of [existing,...existing.sheets]){
  for(const metadata of target.developerMetadata??[])if(metadata.metadataKey==='spenddesk.qa.premium.version')metadata.metadataValue='6';
 }
 const requests=planFullPremiumRefresh(w,existing,resource,identity,today,stamp,PREMIUM_CATEGORY_CAPACITY).requests as any[];
 const unmanaged=requests.flatMap(r=>[r.mergeCells?.range,r.unmergeCells?.range].filter(Boolean));
 assert.ok(unmanaged.every(r=>r.sheetId!==77&&!(r.sheetId===200&&r.startRowIndex!==4&&r.startRowIndex<11)&&!(r.sheetId===202&&r.startRowIndex<6)));
 const move=requests.find(r=>r.copyPaste?.source.sheetId===200);
 assert.equal(move.copyPaste.source.startColumnIndex,4);
 assert.equal(move.copyPaste.destination.startColumnIndex,16);
 assert.equal(move.copyPaste.pasteType,'PASTE_VALUES');
 assert.equal(requests.filter(r=>r.setDataValidation?.range.sheetId===202&&!r.setDataValidation.rule).length,2);
 assert.ok(requests.some(r=>r.updateCells?.rows?.[0]?.values?.[0]?.userEnteredValue?.formulaValue?.includes('MAX(TODAY()')));
 const chart=requests.find(r=>r.updateEmbeddedObjectPosition?.objectId===300).updateEmbeddedObjectPosition;
 assert.equal(chart.newPosition.overlayPosition.widthPixels,528);
 const breakdown=requests.find(r=>r.updateCells?.rows?.[0]?.values?.[0]?.userEnteredValue?.stringValue==='Remaining Salary Breakdown');
 assert.equal(breakdown.updateCells.range.startRowIndex,18);
 assert.equal(requests.filter(r=>r.updateConditionalFormatRule).length,2);
 const transactionHeader=requests.find(r=>r.updateCells?.range.sheetId===201&&r.updateCells.range.startRowIndex===5);
 assert.deepEqual(transactionHeader.updateCells.rows[0].values.map((cell:any)=>cell.userEnteredValue.stringValue),
  ['Time','Type','Category','Note','Source','Payment','Amount','Balance','Out of Wallet','Card payment']);
 assert.equal(transactionHeader.updateCells.range.endColumnIndex,11);
 assert.ok(requests.every(r=>!JSON.stringify(r).includes('Transaction Details')&&!JSON.stringify(r).includes('Financial Details')));
 const tracks=requests.filter(r=>r.updateDimensionProperties?.properties.pixelSize===7);
 assert.deepEqual(tracks.map(r=>[r.updateDimensionProperties.range.sheetId,r.updateDimensionProperties.range.startIndex]),
  [[200,21],[202,14]]);

 const borderRanges=requests.flatMap(r=>r.updateBorders?[r.updateBorders.range]:[]);
 assert.ok(borderRanges.some(r=>r.sheetId===201&&r.startRowIndex>=7));
 assert.ok(borderRanges.every(r=>r.endRowIndex<150));
 assert.ok(!requests.some(r=>r.addSheet||r.deleteSheet));
});

test('v7 display cleanup preserves returned-principal accounting and leaves synced table tabs untouched',()=>{
 const existing=installed();
 for(const target of [existing,...existing.sheets]){
  for(const metadata of target.developerMetadata??[])if(metadata.metadataKey==='spenddesk.qa.premium.version')metadata.metadataValue='7';
 }
 const requests=planFullPremiumRefresh(w,existing,resource,identity,today,stamp,PREMIUM_CATEGORY_CAPACITY,true,true).requests as any[];
 const text=JSON.stringify(requests);
 for(const label of ['Loan returned','Loan repayments received','Money lent','Repayments & settlements'])assert.ok(!text.includes(label));
 assert.ok(!requests.some(r=>[201,203].includes((Object.values(r)[0] as {range?:{sheetId:number}})?.range?.sheetId)));
 assert.ok(!requests.some(r=>r.copyPaste));
 assert.ok(requests.some(r=>r.updateCells?.range.sheetId===204&&r.updateCells.range.startRowIndex===1&&r.updateCells.range.startColumnIndex===7));
 const chart=requests.find(r=>r.updateEmbeddedObjectPosition?.objectId===302).updateEmbeddedObjectPosition.newPosition.overlayPosition;
 assert.equal(chart.heightPixels,320);
 assert.equal(chart.widthPixels,1104);
 assert.ok(text.includes('SD Calc v1')&&text.includes('$H$2'));
});


test('v9 progress correction uses normalized native bars without deleting report tabs',()=>{
 const existing=installed();
 for(const target of [existing,...existing.sheets])for(const metadata of target.developerMetadata??[])if(metadata.metadataKey==='spenddesk.qa.premium.version')metadata.metadataValue='9';
 const requests=planFullPremiumRefresh(w,existing,resource,identity,today,stamp,PREMIUM_CATEGORY_CAPACITY).requests as any[];
 const formulas=requests.flatMap(r=>r.updateCells?.rows?.flatMap((row:any)=>row.values?.map((cell:any)=>cell.userEnteredValue?.formulaValue).filter(Boolean)??[])??[]).filter((x:string)=>x.includes('SPARKLINE'));
 assert.ok(formulas.some((x:string)=>x.includes('MAX(0,MIN(1,IFERROR(')&&x.includes('"charttype","bar"')));
 assert.ok(formulas.every((x:string)=>!x.includes(',-100)')));
 assert.ok(requests.every(r=>!r.deleteSheet));
});

test('Premium atomic installation accommodates a realistic 271-transaction ledger',()=>{
 const transactions:Transaction[]=Array.from({length:271},(_,i)=>({id:'fixture-'+i,date:new Date(Date.UTC(2026,9,20+i%55)).toISOString().slice(0,10),time:'10:00',createdAt:i,type:i%5===0?'cash_added':'cash_expense',amount:100,paymentMethod:'Cash',notes:'Test transaction',category:['Food','Bills','Transport','Other','Cash Added'][i%5]}));
 const lendItems:LendItem[]=Array.from({length:25},(_,i)=>({id:'loan-'+i,personName:'Fixture '+i,date:'2026-11-01',createdAt:i,type:i%2?'lent':'borrowed',status:'pending',amount:1000,thingsOrReason:'Fixture',phone:''}));
 const plan=planOwnedPremiumInstallation({transactions,lendItems},book(),resource,identity,today,stamp);
 const size=new TextEncoder().encode(JSON.stringify({requests:plan.requests})).length;
 assert.ok(size>900000,'fixture must exceed the old production cap');
 assert.ok(size<=PREMIUM_REQUEST_MAX_BYTES,'installation remains within bounded provider payload');
 assert.equal((plan.requests as any[]).filter(r=>r.addSheet).length,5);
});


test('Today wallet and shortfall match daily legacy app rather than all-history closing',async()=>{
 const {dashboardDailyWallet}=await import('../supabase/functions/spenddesk-qa-integrations/premium-dashboard');
 const {dailySnapshotRequests,dashboardKpiBindings}=await import('../supabase/functions/spenddesk-qa-integrations/premium-bindings');
 const transactions:any[]=[{id:'opening',date:'2026-12-18',time:'08:00',createdAt:1,type:'cash_added',category:'Cash Added',amount:9720,paymentMethod:'Cash'},{id:'expense',date:'2026-12-19',time:'09:06',createdAt:2,type:'cash_expense',category:'Transport',amount:1000,paymentMethod:'Cash'}];
 assert.deepEqual(dashboardDailyWallet(transactions,'2026-12-19'),{wallet:0,outOfWallet:1000});
 assert.deepEqual(dashboardDailyWallet(transactions,'2026-12-20'),{wallet:0,outOfWallet:0});
 const helper=dailySnapshotRequests({transactions,lendItems:[]}).requests;
 assert.ok(helper.some(r=>r.updateCells.range.startColumnIndex===38));
 const formulas=JSON.stringify(dashboardKpiBindings());assert.ok(formulas.includes('$AM$5:$AM')&&formulas.includes('$AN$5:$AN'));
});
test('daily wallet does not leak old General cash after Salary is enabled',async()=>{
 const {dashboardDailyWallet}=await import('../supabase/functions/spenddesk-qa-integrations/premium-dashboard');
 const row=(id:string,date:string,amount:number,type:'cash_added'|'cash_expense'|'card_expense',extra:Record<string,unknown>={})=>({id,date,time:'12:00',amount,type,category:'Other',notes:id,paymentMethod:type==='card_expense'?'Card':'Cash',createdAt:Number(id.replace(/\D/g,''))||1,...extra});
 const transactions=[
  row('1','2026-12-19',8720,'cash_added',{salarySource:'General'}),
  row('2','2026-12-21',380,'card_expense'),
  row('3','2026-12-22',80000,'cash_added',{salarySource:'Salary',salaryCashAmount:0}),
  row('4','2026-12-22',5000,'cash_added',{salarySource:'Salary',salaryMovement:'withdraw'}),
  row('5','2026-12-22',2000,'cash_expense',{salarySource:'Salary'}),
  row('6','2026-12-22',10750,'card_expense',{salarySource:'Salary'}),
 ];
 assert.deepEqual(dashboardDailyWallet(transactions as any,'2026-12-21'),{wallet:0,outOfWallet:0});
 assert.deepEqual(dashboardDailyWallet(transactions as any,'2026-12-22'),{wallet:3000,outOfWallet:0});
});
