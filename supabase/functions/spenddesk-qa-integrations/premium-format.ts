/** GS6.1: Pure Google Sheets formatting primitives. No API calls or workspace writes. */
export const PREMIUM_TEMPLATE_VERSION=11;
export const PREMIUM_TABS=[
 {title:'Dashboard',sheetId:200,widths:[32,74,74,74,73,73,16,88,88,16,88,88,16,50,60,62,72,62,62,32]},
 {title:'Transactions',sheetId:201,widths:[32,64,120,118,190,96,86,115,115,116,116,32,24]},
 {title:'Salary',sheetId:202,widths:[32,65,65,82,78,78,16,88,88,16,88,88,16,84,54,60,56,57,57,32]},
 {title:'Lend & Borrow',sheetId:203,widths:[32,127,99,153,106,136,136,132,125,122,32]},
] as const;
export type PremiumTab=typeof PREMIUM_TABS[number];
export type ReportCell=string|number|boolean|null;
type Color={red:number;green:number;blue:number};
export function rgb(hex:string):Color{
 if(!/^#[0-9a-f]{6}$/i.test(hex))throw Error('invalid_color');
 return {red:parseInt(hex.slice(1,3),16)/255,green:parseInt(hex.slice(3,5),16)/255,blue:parseInt(hex.slice(5,7),16)/255};
}
export const PALETTE={
 brand:rgb('#285C49'),canvas:rgb('#E3E9E5'),paper:rgb('#FFFFFF'),border:rgb('#B8CBC0'),heading:rgb('#D4E1D8'),
 line:rgb('#C5D3CA'),table:rgb('#CCDCD1'),group:rgb('#D9E5DD'),surface:rgb('#EDF2EE'),alternate:rgb('#E8EEE9'),
 text:rgb('#263B31'),green:rgb('#285C49'),red:rgb('#AD5555'),redSurface:rgb('#EEE5E3'),
 progress:rgb('#326B56'),muted:rgb('#687970'),blue:rgb('#527B96'),amber:rgb('#947344'),headerText:rgb('#CDE1D4')
};
export const PROGRESS_COLOR='#326B56';
export const DISTRIBUTION_COLOR='#A1BBAC';
// Native stacked bar: normalized share and complementary track, never negative values.
export function slimProgressFormula(amount:string,max:string,showEmptyTrack=false){
 const ratio='MAX(0,MIN(1,IFERROR('+amount+'/('+max+'),0)))';
 const bar='SPARKLINE({'+ratio+',1-'+ratio+'},{"charttype","bar";"max",1;"color1","'+PROGRESS_COLOR+'";"color2","#C5D3CA"})';
 return '=IFERROR(IF(AND(ISNUMBER('+amount+'),'+(showEmptyTrack?'TRUE':amount+'>0')+'),'+bar+',"") ,"")';
}
export const MONEY_FORMAT={type:'NUMBER',pattern:'"Rs "#,##0.00;-"Rs "#,##0.00;"—"'};
export function localSyncTime(iso:string){
 const date=new Date(iso);
 if(!Number.isFinite(date.valueOf()))throw Error('invalid_sync_timestamp');
 return new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Colombo',day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',hour12:false}).format(date).replace(',',' ·')+' SLST';
}
export const DATE_FORMAT={type:'DATE',pattern:'dd mmm yyyy'};
type Range={sheetId:number;startRowIndex:number;endRowIndex:number;startColumnIndex:number;endColumnIndex:number};
export function grid(sheetId:number,r0:number,r1:number,c0:number,c1:number):Range{
 if(![sheetId,r0,r1,c0,c1].every(Number.isSafeInteger)||sheetId<0||r0<0||c0<0||r1<=r0||c1<=c0)throw Error('invalid_report_range');
 return {sheetId,startRowIndex:r0,endRowIndex:r1,startColumnIndex:c0,endColumnIndex:c1};
}
/** User text stays text, including leading =, +, - and @. */
export function literalCell(value:ReportCell){
 if(value===null)return {};
 if(typeof value==='number'){if(!Number.isFinite(value))throw Error('invalid_report_number');return {userEnteredValue:{numberValue:value}};}
 if(typeof value==='boolean')return {userEnteredValue:{boolValue:value}};
 return {userEnteredValue:{stringValue:value}};
}
export function reportRows(sheetId:number,r0:number,c0:number,rows:ReportCell[][]){
 if(!rows.length||!rows[0].length||rows.some(r=>r.length!==rows[0].length))throw Error('invalid_report_rows');
 return {updateCells:{range:grid(sheetId,r0,r0+rows.length,c0,c0+rows[0].length),rows:rows.map(r=>({values:r.map(literalCell)})),fields:'userEnteredValue'}};
}
export function formatRange(range:Range,format:Record<string,unknown>){
 return {repeatCell:{range,cell:{userEnteredFormat:format},fields:Object.keys(format).map(k=>'userEnteredFormat.'+k).join(',')}};
}
export function rowHeight(sheetId:number,startIndex:number,endIndex:number,pixelSize:number){
 if(![startIndex,endIndex,pixelSize].every(Number.isSafeInteger)||startIndex<0||endIndex<=startIndex||pixelSize<6||pixelSize>300)throw Error('invalid_row_height');
 return {updateDimensionProperties:{range:{sheetId,dimension:'ROWS',startIndex,endIndex},properties:{pixelSize},fields:'pixelSize'}};
}
export function merge(range:Range){return {mergeCells:{range,mergeType:'MERGE_ALL'}};}
/** Only for verified NEW presentation tabs. Existing tabs require separate migration checks. */
export function newPremiumTab(tab:PremiumTab,rowCount=1000){
 const columnCount=tab.widths.length;
 if(!Number.isSafeInteger(rowCount)||rowCount<50||rowCount>100000||rowCount*columnCount>2000000)throw Error('invalid_report_grid');
 const frozenRowCount=tab.title==='Transactions'?6:0;
 return {addSheet:{properties:{title:tab.title,sheetId:tab.sheetId,gridProperties:{rowCount,columnCount,hideGridlines:true,frozenRowCount}}}};
}
export function baseFormatting(tab:PremiumTab,rowCount=1000){
 const sheetId=tab.sheetId,columnCount=tab.widths.length;
 if(!Number.isSafeInteger(rowCount)||rowCount<50||rowCount>100000||rowCount*columnCount>2000000)throw Error('invalid_report_grid');
 return [
  formatRange(grid(sheetId,0,rowCount,0,columnCount),{backgroundColor:PALETTE.canvas,textFormat:{fontFamily:'Arial',fontSize:10,foregroundColor:PALETTE.text},verticalAlignment:'MIDDLE',wrapStrategy:'CLIP'}),
  ...reportColumnWidths(tab),
  rowHeight(sheetId,0,rowCount,28)
 ];
}
export const PANEL_HEADING_HEIGHT=42;
export const PANEL_GAP=28;
export const cellPadding={top:2,bottom:2,left:8,right:8};
export function reportColumnWidths(tab:PremiumTab){
 const {sheetId,widths}=tab;
 const last=reportEnd(tab)-1;
 return widths.map((width,startIndex)=>{
  const hiddenByUser=sheetId===201&&startIndex===widths.length-1;
  // Sheets paints a one-pixel seam between adjacent columns at desktop 100%.
  const pixelSize=width-(startIndex<last||startIndex===last+1?1:0);
  return {updateDimensionProperties:{range:{sheetId,dimension:'COLUMNS',startIndex,endIndex:startIndex+1},
   properties:{pixelSize,...(hiddenByUser?{hiddenByUser}:{})},fields:hiddenByUser?'pixelSize,hiddenByUser':'pixelSize'}};
 });
}
export const reportEnd=(tab:PremiumTab)=>tab.widths.length-(tab.sheetId===201?2:1);
function brandBounds(tab:PremiumTab){
 const end=reportEnd(tab);
 return {end,split:tab.widths.length-4};
}
export function brandFormatting(tab:PremiumTab){
 const id=tab.sheetId,{end,split}=brandBounds(tab);
 return [
  rowHeight(id,0,1,24),rowHeight(id,1,2,58),rowHeight(id,2,3,36),
  formatRange(grid(id,1,3,1,end),{backgroundColor:PALETTE.brand,textFormat:{fontFamily:'Arial',fontSize:10,foregroundColor:PALETTE.headerText},verticalAlignment:'MIDDLE',padding:cellPadding}),
  formatRange(grid(id,1,2,1,split),{textFormat:{fontFamily:'Arial',fontSize:24,bold:true,foregroundColor:PALETTE.paper}}),
  formatRange(grid(id,2,3,1,split),{textFormat:{fontFamily:'Arial',fontSize:11,foregroundColor:PALETTE.headerText}}),
  formatRange(grid(id,1,3,split,end),{horizontalAlignment:'RIGHT'})
 ];
}
export function centeredSummary(id:number,row:number,left:number,right:number,color:Color,main=false,surface=PALETTE.surface){
 const middle={horizontalAlignment:'CENTER',verticalAlignment:'MIDDLE',padding:cellPadding};
 return [
  formatRange(grid(id,row,row+1,left,right),{...middle,backgroundColor:surface,textFormat:{fontFamily:'Arial',fontSize:11,foregroundColor:PALETTE.text}}),
  formatRange(grid(id,row+1,row+2,left,right),{...middle,backgroundColor:surface,numberFormat:MONEY_FORMAT,textFormat:{fontFamily:'Arial',fontSize:main?22:16,bold:true,foregroundColor:color}})
 ];
}
/** A common two-line brand header matching all approved statements. */
export function brandHeader(tab:PremiumTab,subtitle:string,syncedAt:string){
 const id=tab.sheetId,{end,split}=brandBounds(tab);
 return [
  merge(grid(id,1,2,1,split)),merge(grid(id,2,3,1,split)),
  merge(grid(id,1,2,split,end)),merge(grid(id,2,3,split,end)),
  ...brandFormatting(tab),
  reportRows(id,1,1,[['SpendDesk'],[subtitle]]),
  reportRows(id,1,split,[['LAST SYNCED'],[localSyncTime(syncedAt)]])
 ];
}
export function sectionHeading(range:Range){
 return formatRange(range,{textFormat:{fontFamily:'Arial',fontSize:14,bold:true,foregroundColor:PALETTE.text},borders:{}});
}
export function tableHeader(range:Range){
 return formatRange(range,{backgroundColor:PALETTE.table,textFormat:{fontFamily:'Arial',fontSize:10,bold:true,foregroundColor:PALETTE.green},verticalAlignment:'MIDDLE',wrapStrategy:'WRAP',padding:cellPadding});
}
const thin=(color:Color)=>({style:'SOLID',colorStyle:{rgbColor:color}});
export function outline(range:Range,top=thin(PALETTE.border)){
 const edge=thin(PALETTE.border);
 return {updateBorders:{range,top,bottom:edge,left:edge,right:edge}};
}
export function accountingBorders(range:Range,vertical=true){
 const edge=thin(PALETTE.border);
 return {updateBorders:{...outline(range).updateBorders,innerHorizontal:thin(PALETTE.line),...(vertical?{innerVertical:edge}:{})}};
}
export function contentPanel(range:Range){
 return [formatRange(range,{backgroundColor:PALETTE.surface}),outline(range)];
}
export function panelHeading(range:Range,color=PALETTE.brand){
 return formatRange(range,{backgroundColor:PALETTE.heading,textFormat:{fontFamily:'Arial',fontSize:14,bold:true,foregroundColor:color},padding:cellPadding});
}
export function tableBanding(range:Range){
 const requests:unknown[]=[];
 for(let row=range.startRowIndex+1;row<range.endRowIndex;row+=2){
  requests.push(formatRange(grid(range.sheetId,row,row+1,range.startColumnIndex,range.endColumnIndex),{backgroundColor:PALETTE.alternate}));
 }
 return requests;
}
export function numericRange(range:Range){
 return formatRange(range,{numberFormat:MONEY_FORMAT,horizontalAlignment:'RIGHT',padding:cellPadding});
}
// Keep the entire Premium installation atomic, below Google's recommended 2 MB payload.
export const PREMIUM_REQUEST_MAX_BYTES=1_800_000;
export function checkRequestBudget(requests:unknown[],maxBytes=PREMIUM_REQUEST_MAX_BYTES){
 if(new TextEncoder().encode(JSON.stringify({requests})).length>maxBytes)throw Error('premium_template_too_large');
}
