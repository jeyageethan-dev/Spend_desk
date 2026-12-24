/** GS6.6 staging planner. No remote calls; initial installation only.
 * Existing premium tabs are deliberately rejected until ownership and refresh
 * semantics are implemented and tested. Never delete or replace user tabs. */
import type {Transaction,LendItem} from './finance.ts';
import {MIRROR_TABS,buildSheetsPreview} from './mirror.ts';
import {PREMIUM_TABS,newPremiumTab,checkRequestBudget,grid,merge,formatRange,MONEY_FORMAT,PREMIUM_TEMPLATE_VERSION} from './premium-format.ts';
import {dashboardInitialRequests} from './premium-dashboard.ts';
import {transactionsInitialRequests} from './premium-transactions.ts';
import {salaryInitialRequests} from './premium-salary.ts';
import {lendingInitialRequests} from './premium-lending.ts';
import {CALC_TAB,dashboardKpiBindings} from './premium-bindings.ts';
import {planCalculationRefresh} from './premium-refresh.ts';
import {dashboardFilterRequests,dashboardCompactSelector,salaryCurrentPeriod} from './premium-filters.ts';
import {salaryKpiBindings,salaryHistoryBindings,dashboardCategoryBindings,salaryCategoryBindings} from './premium-salary-bindings.ts';
import {premiumPresentationRequests,premiumVisualPolish,structuredCardGeometry,nativePremiumTheme,nativeCategoryPanels,PRESENTATION_HELPER_COLUMNS} from './premium-presentation.ts';
import {assertPremiumInstallAvailable,ownershipRequests} from './premium-ownership.ts';
export const PREMIUM_CATEGORY_CAPACITY=64;
type Workspace={transactions:Transaction[];lendItems:LendItem[]};
type Sheet={properties:{sheetId:number;title:string;hidden?:boolean;gridProperties?:{rowCount:number;columnCount:number}}};
export function planPremiumInstallation(w:Workspace,sheets:Sheet[],today:string,syncedAt:string){
 if(!Array.isArray(sheets))throw Error('invalid_sheet_metadata');
 const ids=new Set(sheets.map(s=>s.properties.sheetId)),titles=new Set(sheets.map(s=>s.properties.title.toLowerCase()));
 if(ids.size!==sheets.length||titles.size!==sheets.length)throw Error('ambiguous_sheet_metadata');
 for(const [i,title] of MIRROR_TABS.entries())if(!sheets.some(s=>s.properties.sheetId===100+i&&s.properties.title===title))throw Error('managed_tab_missing');
 for(const t of PREMIUM_TABS)if(ids.has(t.sheetId)||titles.has(t.title.toLowerCase()))throw Error('premium_tab_conflict_or_existing');
 if(ids.has(CALC_TAB.sheetId)||titles.has(CALC_TAB.title.toLowerCase()))throw Error('calculation_tab_conflict');
 const helper={...CALC_TAB,hidden:true,gridProperties:{rowCount:1000,columnCount:PRESENTATION_HELPER_COLUMNS}};
 const refresh=planCalculationRefresh(w,helper,today);
 const preview=buildSheetsPreview(w);if(preview.warnings.length)throw Error('ledger_review');
 const plans=[dashboardInitialRequests(w,'Today',today,syncedAt),transactionsInitialRequests(w,syncedAt),salaryInitialRequests(w,today.slice(0,7),Number(today.slice(0,4)),today,syncedAt),lendingInitialRequests(w,today,syncedAt)];
 const requests:unknown[]=[];
 let cells=0;
 for(const s of sheets){const g=s.properties.gridProperties;if(!g||!Number.isSafeInteger(g.rowCount)||!Number.isSafeInteger(g.columnCount)||g.rowCount<=0||g.columnCount<=0)throw Error('invalid_existing_grid');cells+=g.rowCount*g.columnCount;}
 for(const [i,t] of PREMIUM_TABS.entries()){
  cells+=plans[i].rowCount*t.widths.length;
  requests.push(newPremiumTab(t,plans[i].rowCount));
 }
 // Include the authoritative snapshot in the same atomic batch as the new reports.
 for(const [i,t] of preview.tabs.entries()){
  const id=100+i,g=sheets.find(s=>s.properties.sheetId===id)!.properties.gridProperties!;
  const r=Math.max(g.rowCount,t.rows.length),c=Math.max(g.columnCount,t.rows[0].length);
  if(r*c>2000000||r>100000||c>100)throw Error('grid_limit');
  cells+=r*c-g.rowCount*g.columnCount;
  if(r!==g.rowCount||c!==g.columnCount)requests.push({updateSheetProperties:{properties:{sheetId:id,gridProperties:{rowCount:r,columnCount:c}},fields:'gridProperties(rowCount,columnCount)'}});
  requests.push({updateCells:{range:{sheetId:id,startRowIndex:0,endRowIndex:r,startColumnIndex:0,endColumnIndex:c},rows:t.rows.map(row=>({values:row.map(value=>({userEnteredValue:typeof value==='number'?{numberValue:value}:typeof value==='boolean'?{boolValue:value}:{stringValue:value}}))})),fields:'userEnteredValue'}});
 }
 cells+=refresh.rowCount*PRESENTATION_HELPER_COLUMNS;
 if(cells>10000000)throw Error('spreadsheet_grid_limit');
 requests.push({addSheet:{properties:{...CALC_TAB,hidden:true,gridProperties:{rowCount:refresh.rowCount,columnCount:PRESENTATION_HELPER_COLUMNS}}}});
 for(const p of plans)requests.push(...p.requests.filter(request=>!(request as {addChart?:unknown}).addChart));
 // Replace only the initial category regions, preserving all neighbouring panels.
 const slots=PREMIUM_CATEGORY_CAPACITY;
 if(new Set(w.transactions.map(t=>t.category||'Other')).size>slots)throw Error('category_capacity_upgrade_required');
 for(const [id,start,cols] of [[200,25,[1,4,7,9]],[202,56,[10,15,17,19]]] as const){
  const count=slots;
  const range=grid(id,start,start+count,cols[0],cols[cols.length-1]);
  requests.push({unmergeCells:{range}},{updateCells:{range,rows:[],fields:'userEnteredValue'}});
  for(let i=0;i<count;i++)for(let j=0;j<cols.length-1;j++){
   const cell=grid(id,start+i,start+i+1,cols[j],cols[j+1]);
   requests.push(merge(cell));
   if(j>0)requests.push(formatRange(cell,{numberFormat:j===2?{type:'TEXT',pattern:'@'}:MONEY_FORMAT,horizontalAlignment:'RIGHT'}));
  }
 }
 requests.push(...dashboardCategoryBindings(slots),...salaryCategoryBindings(slots));
 // Reserve the existing progress bar cells; the shared theme writes their display formulas.
 for(const [id,row,left,right] of [[200,17,10,18],[200,20,10,18],[202,9,1,19],[202,14,1,19]]){
  requests.push(merge(grid(id,row,row+1,left,right)));
 }
 // Refresh planner assumes its initial grid; creation already allocates final size.
 requests.push(...refresh.requests.filter((r:any)=>!r.updateSheetProperties));
 requests.push(...dashboardFilterRequests(today,CALC_TAB.sheetId),...salaryKpiBindings(),...salaryHistoryBindings());
 requests.push(...premiumPresentationRequests(),...premiumVisualPolish(true,slots),...structuredCardGeometry(),...dashboardCompactSelector(),...salaryCurrentPeriod(),...dashboardKpiBindings(),...nativePremiumTheme(slots),
  ...nativeCategoryPanels(slots,refresh.dashboardCategories,refresh.salaryCategories));
 for(const [i] of MIRROR_TABS.entries())requests.push({updateSheetProperties:{properties:{sheetId:100+i,hidden:true},fields:'hidden'}});
 checkRequestBudget(requests);
 return {requests,templateVersion:PREMIUM_TEMPLATE_VERSION,mode:'initial_install_only' as const};
}

/** Prepare the installation with server-issued identity; caller persists it
 * independently and verifies the provider response before marking ready. */
export function planOwnedPremiumInstallation(w:Workspace,book:Parameters<typeof assertPremiumInstallAvailable>[0]&{sheets:Sheet[]},resourceId:string,installationId:string,today:string,syncedAt:string){
 assertPremiumInstallAvailable(book,resourceId);
 const plan=planPremiumInstallation(w,book.sheets,today,syncedAt);
 const requests=[...plan.requests,...ownershipRequests(resourceId,installationId)];
 checkRequestBudget(requests);
 return {...plan,requests,categoryCapacity:PREMIUM_CATEGORY_CAPACITY};
}
