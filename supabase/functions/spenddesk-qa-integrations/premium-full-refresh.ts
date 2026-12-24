/** Refresh existing premium reports only after server-side ownership verification. */
import type {Transaction,LendItem} from './finance.ts';
import {assertPremiumOwnership,VERSION_KEY} from './premium-ownership.ts';
import {planCalculationRefresh} from './premium-refresh.ts';
import {transactionsInitialRequests} from './premium-transactions.ts';
import {migrateSalaryHistory} from './premium-salary.ts';
import {lendingInitialRequests} from './premium-lending.ts';
import {buildSheetsPreview,MIRROR_TABS} from './mirror.ts';
import {dashboardDateFormatting,dashboardCompactSelector,salaryCurrentPeriod} from './premium-filters.ts';
import {dashboardKpiBindings} from './premium-bindings.ts';
import {dashboardCategoryBindings,salaryCategoryBindings,salaryKpiBindings,salaryHistoryBindings} from './premium-salary-bindings.ts';
import {premiumPresentationRequests,repairPremiumPresentation,premiumVisualPolish,structuredCardGeometry,nativePremiumTheme,nativeCategoryPanels,upgradePremiumThemeRules,nativeProgressBars,PRESENTATION_HELPER_COLUMNS,type PresentationSheet} from './premium-presentation.ts';
import {grid,checkRequestBudget,reportRows,merge,localSyncTime,PREMIUM_TEMPLATE_VERSION} from './premium-format.ts';
type Workspace={transactions:Transaction[];lendItems:LendItem[]};
type OwnershipBook=Parameters<typeof assertPremiumOwnership>[0];
type Book=Omit<OwnershipBook,'sheets'>&{sheets:Array<OwnershipBook['sheets'][number]&PresentationSheet&{properties:{gridProperties:{rowCount:number;columnCount:number}}}>};
export function planFullPremiumRefresh(w:Workspace,book:Book,resourceId:string,installationId:string,today:string,syncedAt:string,categoryCapacity:number,repairPresentation=false,reuseSyncedTables=false){
 const {version}=assertPremiumOwnership(book,resourceId,installationId);
 const slots=Math.max(1,new Set(w.transactions.map(t=>t.category||'Other')).size);
 if(!Number.isSafeInteger(categoryCapacity)||categoryCapacity<slots||categoryCapacity>500)throw Error('category_capacity_upgrade_required');
 const get=(id:number)=>{const s=book.sheets.find(s=>s.properties.sheetId===id);const g=s?.properties.gridProperties;if(!s||!g||!Number.isSafeInteger(g.rowCount)||!Number.isSafeInteger(g.columnCount)||g.rowCount<1||g.columnCount<1||g.rowCount*g.columnCount>2000000)throw Error('managed_grid_invalid');return s;};
 const requests:unknown[]=[];
 let cells=book.sheets.reduce((n,s)=>{const g=s.properties.gridProperties;if(!g||!Number.isSafeInteger(g.rowCount)||!Number.isSafeInteger(g.columnCount)||g.rowCount<1||g.columnCount<1)throw Error('invalid_grid');return n+g.rowCount*g.columnCount;},0);
 const grow=(id:number,r:number,c:number)=>{const g=get(id).properties.gridProperties;const nr=Math.max(r,g.rowCount),nc=Math.max(c,g.columnCount);if(nr>100000||nc>100||nr*nc>2000000)throw Error('grid_limit');cells+=nr*nc-g.rowCount*g.columnCount;if(nr!==g.rowCount||nc!==g.columnCount)requests.push({updateSheetProperties:{properties:{sheetId:id,gridProperties:{rowCount:nr,columnCount:nc}},fields:'gridProperties(rowCount,columnCount)'}});return {nr,nc};};
 const preview=buildSheetsPreview(w);if(preview.warnings.length)throw Error('ledger_review');
 for(const [i,t] of preview.tabs.entries()){
  const id=100+i;if(get(id).properties.title!==MIRROR_TABS[i])throw Error('mirror_tab_mismatch');
  const {nr,nc}=grow(id,t.rows.length,t.rows[0].length);
  const data=reportRows(id,0,0,t.rows).updateCells;
  requests.push({updateCells:{...data,range:grid(id,0,nr,0,nc)}});
 }
 const helper=get(204).properties,calc=planCalculationRefresh(w,helper,today);
 grow(204,calc.rowCount,Math.max(calc.columnCount,PRESENTATION_HELPER_COLUMNS));
 requests.push(...calc.requests.filter((r:any)=>!r.updateSheetProperties));
 for(const [id,width,build] of [[201,13,()=>transactionsInitialRequests(w,syncedAt)],[203,11,()=>lendingInitialRequests(w,today,syncedAt)]] as const){
  if(repairPresentation&&reuseSyncedTables&&version>=7)continue;
  const p=build();
  const s=get(id),g=s.properties.gridProperties;
  if(g.columnCount!==width)throw Error('report_grid_changed');
  const {nr}=grow(id,p.rowCount,width);
  // Never delete sheets or rows; clear only the verified managed report grid.
  requests.push({unmergeCells:{range:grid(id,0,g.rowCount,0,width)}},{updateCells:{range:grid(id,0,nr,0,width),rows:[],fields:'userEnteredValue,userEnteredFormat'}},...p.requests);
 }
 // Update header timestamps without touching user selectors or existing formulas.
 requests.push(reportRows(200,2,16,[[localSyncTime(syncedAt)]]),reportRows(202,2,16,[[localSyncTime(syncedAt)]]));
 if(repairPresentation||version<PREMIUM_TEMPLATE_VERSION)requests.push(...dashboardDateFormatting(),...salaryKpiBindings(),...salaryCategoryBindings(categoryCapacity));
 if(version===1)requests.push(...premiumPresentationRequests(book.sheets));
 else if(repairPresentation||version<9)requests.push(...repairPremiumPresentation(book.sheets));
 if(version<3)requests.push(...premiumVisualPolish(true,categoryCapacity));
 if(version<7)requests.push(...dashboardCompactSelector(),...salaryCurrentPeriod());
 if(version<9)requests.push(...structuredCardGeometry());
 if(version<8)requests.push(...migrateSalaryHistory(),...salaryHistoryBindings(),
  {updateCells:{range:grid(202,58,60,1,9),rows:[],fields:'userEnteredValue'}});

 if(version<9){
  const categoryRows=grid(200,25,25+categoryCapacity,1,9);
  const note=grid(202,37,38,1,19);
  requests.push({unmergeCells:{range:categoryRows}},{updateCells:{range:categoryRows,rows:[],fields:'userEnteredValue'}},
   {updateCells:{range:note,rows:[],fields:'userEnteredValue'}});
  for(let row=25;row<25+categoryCapacity;row++){
   for(const [left,right] of [[1,4],[4,7],[7,9]])requests.push(merge(grid(200,row,row+1,left,right)));
  }
 }
 if(repairPresentation||version<PREMIUM_TEMPLATE_VERSION)requests.push(...dashboardCategoryBindings(categoryCapacity));
 if(repairPresentation||version<11)requests.push(...dashboardKpiBindings());
 if(repairPresentation||version<9)requests.push(...nativePremiumTheme(categoryCapacity));
 if(version===9&&!repairPresentation)requests.push(...nativeProgressBars(categoryCapacity));
 if(version>1&&version<9)requests.push(...upgradePremiumThemeRules(book.sheets));
 requests.push(...nativeCategoryPanels(categoryCapacity,calc.dashboardCategories,calc.salaryCategories));
 if(version<PREMIUM_TEMPLATE_VERSION)requests.push({updateDeveloperMetadata:{
  dataFilters:[{developerMetadataLookup:{metadataKey:VERSION_KEY,metadataValue:String(version),visibility:'PROJECT'}}],
  developerMetadata:{metadataValue:String(PREMIUM_TEMPLATE_VERSION)},fields:'metadataValue'
 }});
 if(cells>10000000)throw Error('spreadsheet_grid_limit');
 checkRequestBudget(requests);
 return {requests,mode:'premium_full_refresh' as const,firstMonth:calc.firstMonth};
}
