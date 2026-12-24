/** GS6.6.4c: isolated refresh request planner. Caller must verify ownership
 * and cloud revision under the existing delivery lock before any provider write.
 * This refreshes calculation snapshots only; transaction/lending layout refresh
 * and activation are intentionally separate until their ownership checks pass. */
import type {Transaction,LendItem} from './finance.ts';
import {CALC_TAB,dailySnapshotRequests} from './premium-bindings.ts';
import {monthlySnapshotRequests,dashboardCategorySnapshotRequests} from './premium-salary-bindings.ts';
import {checkRequestBudget,reportRows} from './premium-format.ts';
type Workspace={transactions:Transaction[];lendItems:LendItem[]};
type Helper={sheetId:number;title:string;hidden?:boolean;gridProperties:{rowCount:number;columnCount:number}};
function serial(s:string){
 const d=new Date(s+'T00:00:00Z');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(s)||!Number.isFinite(d.valueOf())||d.toISOString().slice(0,10)!==s)throw Error('invalid_report_date');
 return d.valueOf()/86400000+25569;
}
export function planCalculationRefresh(w:Workspace,helper:Helper,today:string){
 const day=serial(today);
 if(helper.sheetId!==CALC_TAB.sheetId||helper.title!==CALC_TAB.title||helper.hidden!==true)throw Error('calculation_tab_mismatch');
 const g=helper.gridProperties;
 if(!g||!Number.isSafeInteger(g.rowCount)||!Number.isSafeInteger(g.columnCount)||g.rowCount<5||g.rowCount>100000||g.columnCount<34||g.columnCount>100||g.rowCount*g.columnCount>2000000)throw Error('calculation_grid_invalid');
 // Snapshot writers start at zero-based row 3; preserve reserved selector rows.
 const previousHeight=g.rowCount-3;
 const daily=dailySnapshotRequests(w,previousHeight);
 const monthly=monthlySnapshotRequests(w,today,previousHeight);
 const categories=dashboardCategorySnapshotRequests(w,previousHeight);
 const rowCount=Math.max(g.rowCount,daily.rowCount,monthly.rowCount,categories.rowCount);
 if(rowCount>100000||rowCount*g.columnCount>2000000)throw Error('calculation_grid_limit');
 const requests:unknown[]=[];
 if(rowCount>g.rowCount)requests.push({updateSheetProperties:{properties:{sheetId:204,gridProperties:{rowCount}},fields:'gridProperties.rowCount'}});
 requests.push(...daily.requests,...monthly.requests,...categories.requests);
 // D2 is the as-of date; A2:C2 are period formulas and are never rewritten.
 requests.push(reportRows(204,1,3,[[day]]));
 checkRequestBudget(requests);
 return {requests,rowCount,columnCount:g.columnCount,firstMonth:monthly.firstMonth,dashboardCategories:categories.categoryCount,salaryCategories:monthly.categoryCount,mode:'calculation_refresh_only' as const};
}
