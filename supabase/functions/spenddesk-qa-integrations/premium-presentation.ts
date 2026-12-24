import {grid,merge,formatRange,reportRows,rowHeight,PALETTE,MONEY_FORMAT,PREMIUM_TABS,brandFormatting,reportColumnWidths,centeredSummary,sectionHeading,panelHeading,contentPanel,tableHeader,tableBanding,PROGRESS_COLOR,DISTRIBUTION_COLOR,slimProgressFormula,outline,accountingBorders,cellPadding,numericRange,PANEL_GAP,PANEL_HEADING_HEIGHT} from './premium-format.ts';
import {salaryMonthKey} from './premium-filters.ts';

export const PRESENTATION_HELPER_COLUMNS=40;
type Chart={chartId:number;spec?:{basicChart?:{domains?:{domain?:{sourceRange?:{sources?:{sheetId:number;startColumnIndex?:number}[]}}}[]}}};
type Rule={booleanRule?:{condition?:{values?:{userEnteredValue?:string}[]}}};
export type PresentationSheet={properties:{sheetId:number};charts?:Chart[];conditionalFormats?:Rule[]};
function formula(id:number,row:number,column:number,formulaValue:string){
 return {updateCells:{range:grid(id,row,row+1,column,column+1),rows:[{values:[{userEnteredValue:{formulaValue}}]}],fields:'userEnteredValue'}};
}
const helperCol=(column:string)=>"'SD Calc v1'!$"+column+"$5:$"+column;
function chart(id:number){
 const salary=id===202,start=salary?36:34,count=salary?12:7;
 const source=(column:number)=>({sourceRange:{sources:[grid(204,0,count,column,column+1)]}});
 return {
  spec:{title:salary?'Salary received':'',altText:salary?'SpendDesk monthly salary trend':'SpendDesk spending by weekday',
   hiddenDimensionStrategy:'SHOW_ALL',backgroundColor:PALETTE.surface,
   basicChart:{chartType:'COLUMN',legendPosition:'NO_LEGEND',headerCount:0,
    domains:[{domain:source(start)}],series:[{series:source(start+1),targetAxis:'LEFT_AXIS',colorStyle:{rgbColor:PALETTE.progress}}],
    axis:[{position:'BOTTOM_AXIS'},{position:'LEFT_AXIS',title:'LKR'}]}},
  position:{overlayPosition:{anchorCell:{sheetId:id,rowIndex:salary?40:24,columnIndex:salary?1:10},
   offsetXPixels:16,offsetYPixels:4,widthPixels:salary?1104:528,heightPixels:salary?320:124}}
 };
}
function chartRequests(id:number,sheets?:PresentationSheet[],correctedSource=false){
 const corrected=chart(id);
 if(!sheets)return [{addChart:{chart:corrected}}];
 const candidates=sheets.find(s=>s.properties.sheetId===id)?.charts?.filter(c=>
  c.spec?.basicChart?.domains?.some(d=>d.domain?.sourceRange?.sources?.some(source=>
   correctedSource?source.sheetId===204&&source.startColumnIndex===(id===202?36:34):source.sheetId===id)));
 if(candidates?.length!==1||!Number.isSafeInteger(candidates[0].chartId))throw Error('premium_chart_identity_unverified');
 const chartId=candidates[0].chartId;
 return [{updateChartSpec:{chartId,spec:corrected.spec}},
  {updateEmbeddedObjectPosition:{objectId:chartId,newPosition:corrected.position,fields:'anchorCell,offsetXPixels,offsetYPixels,widthPixels,heightPixels'}}];
}
const separator={style:'SOLID_MEDIUM',colorStyle:{rgbColor:PALETTE.border}};
export function premiumVisualPolish(firstApplication:boolean,categoryCapacity:number){
 const requests:unknown[]=[];
 for(const tab of [PREMIUM_TABS[0],PREMIUM_TABS[2]]){
  requests.push(...brandFormatting(tab));
 }
 if(firstApplication){
  // Keep every formula and value in its original top-left cell.
  for(const [first,last,left,right] of [[7,9,13,19],[17,18,10,19],[18,20,14,19],[20,21,10,19]]){
   requests.push({unmergeCells:{range:grid(200,first,last,left,right)}});
   for(let row=first;row<last;row++)requests.push(merge(grid(200,row,row+1,left,right)));
  }
 }
 for(const [id,row] of [[200,7],[202,6]]){
  requests.push(rowHeight(id,row,row+1,30),rowHeight(id,row+1,row+2,42),
   rowHeight(id,row+2,row+3,16),formatRange(grid(id,row+2,row+3,1,19),{backgroundColor:PALETTE.paper,borders:{}}));
  for(const [index,col] of [1,7,13].entries()){
   const end=id===200&&index===2?19:col+5;
   const range=grid(id,row,row+2,col,end);
   const color=(id===200&&index===2)||(id===202&&index===1)?PALETTE.red:PALETTE.green;
   requests.push(formatRange(range,{borders:{}}),...centeredSummary(id,row,col,end,color,true),
    {updateBorders:{range,top:{style:'SOLID_MEDIUM',colorStyle:{rgbColor:color}}}});
  }
 }
 for(const [id,row,spans] of [[200,18,[[10,14],[14,19]]],[202,12,[[1,10],[10,19]]],[202,35,[[1,7],[7,13],[13,19]]]] as const){
  requests.push(rowHeight(id,row,row+1,30),rowHeight(id,row+1,row+2,40));
  for(const [i,[left,right]] of spans.entries()){
   requests.push(...centeredSummary(id,row,left,right,PALETTE.green));
   if(i>0)requests.push({updateBorders:{range:grid(id,row,row+2,left,right),left:separator}});
  }
 }
 for(const [id,row,left,right] of [[200,17,10,19],[202,9,1,19]]){
  const range=grid(id,row,row+1,left,right);
  requests.push(rowHeight(id,row,row+1,20),formatRange(range,{backgroundColor:PALETTE.surface,padding:{top:3,bottom:3,left:0,right:0}}),
   {updateBorders:{range,top:separator,bottom:separator}});
 }
 for(const [id,row,left,right] of [[200,11,1,9],[200,11,10,19],[200,22,1,9],[200,22,10,19],[202,10,1,19],[202,16,1,16],[202,33,1,19],[202,39,1,19],[202,54,1,9],[202,54,10,19]]){
  requests.push(sectionHeading(grid(id,row,row+1,left,right)),rowHeight(id,row,row+1,34));
 }
 for(const [left,right] of [[6,9],[15,19]])requests.push(numericRange(grid(200,13,17,left,right)));
 requests.push(formatRange(grid(200,13,17,1,6),{horizontalAlignment:'LEFT',padding:cellPadding}),
  formatRange(grid(200,13,17,10,15),{horizontalAlignment:'LEFT',padding:cellPadding}),
  formatRange(grid(200,24,25,4,7),{horizontalAlignment:'RIGHT',padding:cellPadding}),
  formatRange(grid(202,16,17,16,19),{backgroundColor:PALETTE.surface,horizontalAlignment:'CENTER',padding:cellPadding}),
  rowHeight(202,18,19,34),formatRange(grid(202,18,19,7,19),{horizontalAlignment:'RIGHT',padding:cellPadding}),
  numericRange(grid(202,19,31,7,19)),
  formatRange(grid(202,19,31,7,16),{textFormat:{fontFamily:'Arial',fontSize:10,foregroundColor:PALETTE.text}}),
  formatRange(grid(202,19,31,16,19),{textFormat:{fontFamily:'Arial',fontSize:10,bold:true,foregroundColor:PALETTE.green}}),
  formatRange(grid(202,56,60,1,4),{horizontalAlignment:'LEFT',padding:cellPadding}),
  formatRange(grid(202,56,56+categoryCapacity,10,15),{horizontalAlignment:'LEFT',padding:cellPadding}),
  numericRange(grid(202,56,60,6,9)),numericRange(grid(202,56,56+categoryCapacity,15,17)),
  numericRange(grid(200,25,25+categoryCapacity,4,7)));
 for(const [id,start,end,left,right] of [[200,25,25+categoryCapacity,7,9],[202,56,58,4,6],[202,56,56+categoryCapacity,17,19]]){
  const range=grid(id,start,end,left,right);
  const track=id===202&&left===4;
  requests.push(rowHeight(id,start,end,24),
   formatRange(range,{backgroundColor:track?PALETTE.surface:PALETTE.paper,padding:{top:4,bottom:4,left:0,right:0}}),
   {updateBorders:{range,top:separator,bottom:separator,innerHorizontal:separator}});
 }
 return requests;
}
const customDateCondition='=$E$5<>"Custom"';
const salaryHighlightCondition='=AND($B20<>"",'+salaryMonthKey+'=TEXT(DATE(VALUE($Q$17),32-ROW(),1),"yyyy-mm"))';
function customDateRule(){
 return {ranges:[grid(200,5,6,2,3),grid(200,5,6,5,6)],
  booleanRule:{condition:{type:'CUSTOM_FORMULA',values:[{userEnteredValue:customDateCondition}]},
   format:{textFormat:{foregroundColor:PALETTE.canvas}}}};
}
function salaryHighlightRule(){
 return {ranges:[grid(202,19,31,1,19)],
  booleanRule:{condition:{type:'CUSTOM_FORMULA',values:[{userEnteredValue:salaryHighlightCondition}]},
   format:{backgroundColor:PALETTE.group}}};
}
export function upgradePremiumThemeRules(sheets:PresentationSheet[]){
 const requests:unknown[]=[];
 for(const [sheetId,expression,rule] of [[200,customDateCondition,customDateRule()],[202,salaryHighlightCondition,salaryHighlightRule()]] as const){
  const rules=sheets.find(sheet=>sheet.properties.sheetId===sheetId)?.conditionalFormats??[];
  const index=rules.findIndex(item=>item.booleanRule?.condition?.values?.[0]?.userEnteredValue===expression);
  if(index<0)throw Error('premium_theme_rule_unverified');
  requests.push({updateConditionalFormatRule:{sheetId,index,rule}});
 }
 return requests;
}
const dashboardPanels=[[11,17,1,9],[11,17,10,19],[18,22,1,19]] as const;
export function structuredCardGeometry(){
 const requests:unknown[]=[];
 // Only replace the owned Dashboard presentation area. The filter rows and category formulas stay in place.
 const managed=grid(200,11,25,1,19);
 requests.push({unmergeCells:{range:managed}},{updateCells:{range:managed,rows:[],fields:'userEnteredValue,userEnteredFormat'}},
  formatRange(managed,{textFormat:{fontFamily:'Arial',fontSize:10,foregroundColor:PALETTE.text},verticalAlignment:'MIDDLE',wrapStrategy:'CLIP'}));
 const block=(row:number,left:number,right:number,value?:string)=>{
  requests.push(merge(grid(200,row,row+1,left,right)));
  if(value)requests.push(reportRows(200,row,left,[[value]]));
 };
 block(11,1,9,'Cash Flow');block(11,10,19,'Salary Overview');
 for(const [i,label] of ['Cash In','Cash Spent','Card & Digital','Out of Wallet'].entries()){
  block(12+i,1,6,label);block(12+i,6,9);
 }
 for(const [i,label] of ['Previous salary balance','Salary received','Salary used'].entries()){
  block(12+i,10,15,label);block(12+i,15,19);
 }
 block(15,10,19,'Salary utilization');block(16,10,19);block(18,1,19,'Remaining Salary Breakdown');
 block(19,1,9,'Salary Cash');block(19,10,19,'Salary in Bank');
 block(20,1,9);block(20,10,19);block(21,1,19);
 block(23,1,9,'Spending by Category');block(23,10,19,'Spending by Weekday');
 block(24,1,4,'Category');block(24,4,7,'Amount');block(24,7,9,'Spending');
 const salaryCard=grid(202,6,8,13,19);
 requests.push({unmergeCells:{range:salaryCard}},merge(grid(202,6,7,13,19)),merge(grid(202,7,8,13,19)));
 return requests;
}
export function nativePremiumTheme(categoryCapacity:number){
 const requests:unknown[]=[];
 const ink=(range:ReturnType<typeof grid>,foregroundColor=PALETTE.text)=>({
  repeatCell:{range,cell:{userEnteredFormat:{textFormat:{foregroundColor}}},fields:'userEnteredFormat.textFormat.foregroundColor'}
 });
 for(const id of [200,202]){
  const row=id===200?7:6;
  requests.push(...reportColumnWidths(PREMIUM_TABS[id===200?0:2]),formatRange(grid(id,0,1000,0,20),{backgroundColor:PALETTE.canvas,borders:{}}),
   ink(grid(id,4,1000,1,19)),...brandFormatting(PREMIUM_TABS[id===200?0:2]),
   reportRows(id,2,1,[[id===200?'Dashboard':'Salary']]),
   rowHeight(id,3,4,id===200?24:12),rowHeight(id,4,5,id===200?32:34),
   rowHeight(id,5,id===200?7:6,id===200?11:16),
   rowHeight(id,row,row+1,46),rowHeight(id,row+1,row+2,60));
  if(id===200){
   requests.push({setDataValidation:{range:grid(id,4,5,1,16)}},formatRange(grid(id,4,5,16,19),{backgroundColor:PALETTE.surface,horizontalAlignment:'LEFT',padding:cellPadding}),ink(grid(id,4,5,4,5),PALETTE.canvas));
  }else{
   requests.push(formatRange(grid(id,4,5,1,4),{textFormat:{fontFamily:'Arial',fontSize:14,bold:true,foregroundColor:PALETTE.brand},horizontalAlignment:'LEFT'}),
    ink(grid(id,4,5,4,10),PALETTE.canvas),ink(grid(id,4,5,16,19),PALETTE.canvas));
  }
  for(const [index,col] of [1,7,13].entries()){
   const end=index===2?19:col+5;
   const red=(id===200&&index===2)||(id===202&&index===1);
   const range=grid(id,row,row+2,col,end);
   requests.push(...centeredSummary(id,row,col,end,red?PALETTE.red:PALETTE.green,true,
    red?PALETTE.redSurface:PALETTE.surface),outline(range,{style:'SOLID_MEDIUM',colorStyle:{rgbColor:red?PALETTE.red:PALETTE.green}}));
  }
 }
 for(const [start,end,left,right] of dashboardPanels){
  requests.push(...contentPanel(grid(200,start,end,left,right)),panelHeading(grid(200,start,start+1,left,right)));
 }
 for(const [left,right,amount] of [[1,9,6],[10,19,15]]){
  const values=grid(200,12,left===10?15:16,amount,right);
  requests.push(accountingBorders(grid(200,12,left===10?15:16,left,right),false),
   formatRange(grid(200,12,left===10?15:16,left,amount),{padding:cellPadding,horizontalAlignment:'LEFT'}),
   numericRange(values),formatRange(values,{textFormat:{fontFamily:'Arial',fontSize:12,bold:true,foregroundColor:PALETTE.text}}));
 }
 requests.push(formatRange(grid(200,15,16,10,19),{padding:cellPadding,horizontalAlignment:'LEFT'}));
 requests.push(...centeredSummary(200,19,1,9,PALETTE.green),...centeredSummary(200,19,10,19,PALETTE.green),
  rowHeight(200,9,11,14),rowHeight(200,12,16,34),rowHeight(200,17,18,PANEL_GAP),
  rowHeight(200,19,20,45),rowHeight(200,20,21,50),rowHeight(200,22,23,PANEL_GAP),rowHeight(200,24,25,34));
 for(const [start,end,left,right] of [[10,15,1,19],[16,31,1,19],[33,38,1,19],[39,53,1,19],[54,58,1,9]]){
  requests.push(...contentPanel(grid(202,start,end,left,right)),panelHeading(grid(202,start,start+1,left,start===16?16:right)));
 }
 for(const [id,rows] of [[200,[11,18,23]],[202,[10,16,33,39,54]]] as const){
  for(const row of rows)requests.push(rowHeight(id,row,row+1,PANEL_HEADING_HEIGHT));
 }
 for(const [first,last,height] of [[8,9,16],[11,12,12],[12,13,38],[13,14,45],[15,16,28],[18,31,34],[31,33,14],[34,35,8],[35,36,27],[36,37,41],[37,38,8],[38,39,28],[40,52,25],[52,53,28],[53,54,28],[55,56,9]]){
  requests.push(rowHeight(202,first,last,height));
 }
 requests.push(formatRange(grid(202,16,17,16,19),{backgroundColor:PALETTE.heading}),ink(grid(202,16,17,16,19),PALETTE.heading),
  {updateDimensionProperties:{range:{sheetId:202,dimension:'ROWS',startIndex:17,endIndex:18},properties:{hiddenByUser:true},fields:'hiddenByUser'}});

 for(const [id,row,left,right] of [[200,24,1,9],[202,18,1,19]]){
  const header=grid(id,row,row+1,left,right);
  requests.push(tableHeader(header),accountingBorders(header));
 }
 requests.push(formatRange(grid(200,24,25,4,7),{horizontalAlignment:'RIGHT'}),numericRange(grid(200,25,25+categoryCapacity,4,7)));
 for(const col of [7,13]){
  requests.push({updateBorders:{range:grid(202,34,38,col,col+6),left:{style:'SOLID',colorStyle:{rgbColor:PALETTE.border}}}});
 }
 const history=grid(202,19,31,1,19);
 requests.push(formatRange(grid(202,18,19,7,19),{horizontalAlignment:'RIGHT'}),
  numericRange(grid(202,19,31,7,19)),
  ...tableBanding(history),accountingBorders(history),...nativeProgressBars(categoryCapacity));
 for(const [start,end,left,right] of dashboardPanels)requests.push(outline(grid(200,start,end,left,right)));
 for(const [start,end,left,right] of [[10,15,1,19],[16,31,1,19],[33,38,1,19],[39,53,1,19],[54,58,1,9]]){
  requests.push(outline(grid(202,start,end,left,right)));
 }
 return requests;
}
export function nativeCategoryPanels(capacity:number,dashboardCategories:number,salaryCategories:number){
 const requests:unknown[]=[];
 const populated=Math.max(1,dashboardCategories);
 const spare=Math.max(0,6-populated);
 const dashboardEnd=25+populated+spare;
 requests.push(rowHeight(200,25,25+populated,28));
 if(spare){
  const compact=Math.max(8,Math.floor((108-populated*28)/spare));
  requests.push(rowHeight(200,25+populated,dashboardEnd,compact));
 }
 for(const [id,head,first,left,right,end,count] of [
  [200,23,25,1,9,dashboardEnd,dashboardCategories],[202,54,56,10,19,Math.max(58,56+salaryCategories),salaryCategories]
 ]){
  requests.push(formatRange(grid(id,first,first+capacity,left,right),{backgroundColor:PALETTE.canvas,borders:{}}),
   formatRange(grid(id,first,end,left,right),{backgroundColor:PALETTE.surface}),
   panelHeading(grid(id,head,head+1,left,right)));
  const used=grid(id,first,first+Math.max(1,count),left,right);
  requests.push(...tableBanding(used));
  if(id===200)requests.push(accountingBorders(used,count>0));
  if(id===202)requests.push(formatRange(grid(202,55,56,10,19),{backgroundColor:PALETTE.surface}));
  requests.push(outline(grid(id,head,end,left,right)));
 }
 requests.push(...contentPanel(grid(200,23,dashboardEnd,10,19)),panelHeading(grid(200,23,24,10,19)));
 return requests;
}
export function nativeProgressBars(capacity:number){
 const requests:unknown[]=[];
 const pair=(cash:string,bank:string)=>'SPARKLINE({'+cash+','+bank+'},{"charttype","bar";"max",'+cash+'+'+bank+';"color1","'+PROGRESS_COLOR+'";"color2","'+DISTRIBUTION_COLOR+'"})';
 const guarded=(max:string,spark:string)=>'=IFERROR(IF('+max+'>0,'+spark+',"") ,"")';
 for(const [id,row,col,end,max,spark] of [
  [200,21,1,19,'B21+K21',pair('B21','K21')],
  [202,14,1,19,'B14+K14',pair('B14','K14')]
 ] as const){
  requests.push(rowHeight(id,row,row+1,7),formatRange(grid(id,row,row+1,col,end),{
   backgroundColor:PALETTE.table,padding:{top:0,right:0,bottom:0,left:0},borders:{}
  }),formula(id,row,col,guarded(max,spark)));
 }
 for(const [id,row,left,right,height,amount,max] of [
  [200,16,10,19,24,'P15',"MAX(1,SUM(P13:P14,'SD Calc v1'!$H$2))"],
  [202,9,1,19,35,'H8','MAX(1,B8)']
 ] as const){
  requests.push(rowHeight(id,row,row+1,height),formatRange(grid(id,row,row+1,left,right),{backgroundColor:id===202?PALETTE.canvas:PALETTE.surface,padding:{top:Math.floor((height-7)/2),bottom:Math.ceil((height-7)/2),left:0,right:0}}),
   formula(id,row,left,slimProgressFormula(amount,max,true)));
 }
 for(const [id,start,end,left,right] of [[200,25,25+capacity,7,9],[202,56,58,4,6],[202,56,56+capacity,17,19]]){
  const range=grid(id,start,end,left,right);
  requests.push(rowHeight(id,start,end,id===200?18:30),formatRange(range,{padding:{top:10,right:0,bottom:11,left:0}}));
  if(id===202&&left===4){
   requests.push(formatRange(range,{backgroundColor:PALETTE.surface,borders:{}}));
  }
 }
 for(let row=56;row<58;row++){
  const amount='G'+(row+1);
  requests.push(formula(202,row,4,slimProgressFormula(amount,'MAX(1,$B$8,'+amount+')',true)));
 }
 return requests;
}
export function repairPremiumPresentation(sheets:PresentationSheet[]){
 return [...chartRequests(200,sheets,true),...chartRequests(202,sheets,true)];
}
function chartSourceRequests(){
 const requests:unknown[]=[
  reportRows(204,0,34,['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(label=>[label])),
  reportRows(204,0,36,['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'].map(label=>[label]))
 ];
 for(let row=0;row<7;row++){
  const conditions='$A$5:$A,">="&$A$2,$A$5:$A,"<="&$B$2,$L$5:$L,'+(row+1);
  requests.push(formula(204,row,35,'=IF($C$2,SUMIFS($C$5:$C,'+conditions+')+SUMIFS($D$5:$D,'+conditions+'),NA())'));
 }
 for(let row=0;row<12;row++){
  const criteria=helperCol('N')+',VALUE(Salary!$Q$17),'+helperCol('O')+','+(row+1);
  requests.push(formula(204,row,37,'=IF(COUNTIFS('+criteria+')=0,"",SUMIFS('+helperCol('R')+','+criteria+'))'));
 }
 return requests;
}
export function premiumPresentationRequests(sheets?:PresentationSheet[]){
 const requests:unknown[]=[...chartSourceRequests(),...chartRequests(200,sheets),...chartRequests(202,sheets)];
 for(const [id,start,end,left,right] of [[200,25,32,10,19],[202,41,53,1,3]]){
  requests.push({updateCells:{range:grid(id,start,end,left,right),rows:[],fields:'userEnteredValue'}});
 }
 for(const [id,row,start,end] of [[200,8,1,18],[200,19,10,18],[200,13,6,19],[200,14,6,19],[200,15,6,19],[200,16,6,19],[202,7,1,18],[202,13,1,19],[202,36,1,19]]){
  requests.push(formatRange(grid(id,row,row+1,start,end),{numberFormat:MONEY_FORMAT}));
 }
 requests.push(formatRange(grid(202,19,31,7,19),{numberFormat:MONEY_FORMAT}));
 for(const [id,row,start,end] of [[200,17,10,18],[202,9,1,19]]){
  requests.push(formatRange(grid(id,row,row+1,start,end),{backgroundColor:PALETTE.surface}),rowHeight(id,row,row+1,22));
 }
 // Custom selectors stay editable and retain their values. Sheets formulas cannot hide rows on selection.
 requests.push(formula(200,5,1,'=IF($E$5="Custom","From","")'),formula(200,5,4,'=IF($E$5="Custom","To","")'),
  {addConditionalFormatRule:{index:0,rule:customDateRule()}});
 // Free two columns beside each Salary Usage label while retaining the original amount cells.
 requests.push({unmergeCells:{range:grid(202,56,60,1,6)}});
 for(let row=56;row<58;row++){
  requests.push(merge(grid(202,row,row+1,1,4)),merge(grid(202,row,row+1,4,6)),
   formatRange(grid(202,row,row+1,4,6),{backgroundColor:PALETTE.surface}),
   formatRange(grid(202,row,row+1,6,9),{numberFormat:MONEY_FORMAT}),
   formula(202,row,4,'=IFERROR(IF(G'+(row+1)+'>0,SPARKLINE(G'+(row+1)+',{"charttype","bar";"max",MAX(1,$B$8,G'+(row+1)+');"color1","#719b83"}),""),"")'));
 }
 if(sheets){
  const salary=sheets.find(sheet=>sheet.properties.sheetId===202);
  const old="=AND($B20<>\"\",TO_TEXT($E$5)=TEXT(DATE(VALUE($Q$17),32-ROW(),1),\"yyyy-mm\"))";
  const index=salary?.conditionalFormats?.findIndex(rule=>rule.booleanRule?.condition?.values?.[0]?.userEnteredValue===old)??-1;
  if(index<0)throw Error('premium_salary_highlight_unverified');
  requests.push({updateConditionalFormatRule:{sheetId:202,index,rule:salaryHighlightRule()}});

 }
 return requests;
}
