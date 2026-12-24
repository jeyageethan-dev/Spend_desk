/** GS6.6.5: managed template identity. Metadata is a consistency guard,
 * not authentication. Caller must verify the server-owned spreadsheet ID,
 * OAuth connection, QA identity and delivery lock independently. */
import {PREMIUM_TABS,PREMIUM_TEMPLATE_VERSION} from './premium-format.ts';
import {CALC_TAB} from './premium-bindings.ts';
export const OWNER_KEY='spenddesk.qa.premium.owner';
export const VERSION_KEY='spenddesk.qa.premium.version';
const targets=[...PREMIUM_TABS,CALC_TAB];
type Metadata={metadataKey:string;metadataValue?:string;visibility?:string;location?:{sheetId?:number;spreadsheet?:boolean;dimensionRange?:unknown}};
type Sheet={properties:{sheetId:number;title:string;hidden?:boolean};developerMetadata?:Metadata[]};
type Workbook={spreadsheetId:string;sheets:Sheet[];developerMetadata?:Metadata[]};
function identity(resourceId:string,installationId:string){
 if(!/^[A-Za-z0-9_-]{15,}$/.test(resourceId)||! /^[a-f0-9]{32}$/.test(installationId))throw Error('invalid_installation_identity');
 return resourceId+':'+installationId;
}
export function ownershipRequests(resourceId:string,installationId:string){
 const owner=identity(resourceId,installationId);
 const requests:unknown[]=[];
 for(const location of [{spreadsheet:true},...targets.map(t=>({sheetId:t.sheetId}))]){
  for(const [metadataKey,metadataValue] of [[OWNER_KEY,owner],[VERSION_KEY,String(PREMIUM_TEMPLATE_VERSION)]]){
   requests.push({createDeveloperMetadata:{developerMetadata:{metadataKey,metadataValue,location,visibility:'PROJECT'}}});
  }
 }
 return requests;
}
function matches(list:Metadata[]|undefined,key:string,value:string,location:{sheetId:number}|{spreadsheet:boolean}){
 const items=(list||[]).filter(m=>m.metadataKey===key);
 if(items.length!==1)return false;
 const m=items[0],l=m.location;
 if(m.visibility!=='PROJECT'||m.metadataValue!==value||!l||l.dimensionRange!==undefined)return false;
 return 'sheetId'in location?l.sheetId===location.sheetId&&l.spreadsheet!==true:l.spreadsheet===true&&l.sheetId===undefined;
}
export function assertPremiumOwnership(book:Workbook,resourceId:string,installationId:string){
 const owner=identity(resourceId,installationId);
 const version=book.developerMetadata?.find(m=>m.metadataKey===VERSION_KEY)?.metadataValue;
 if(version!=='1'&&version!=='2'&&version!=='3'&&version!=='4'&&version!=='5'&&version!=='6'&&version!=='7'&&version!=='8'&&version!=='9'&&version!=='10'&&version!==String(PREMIUM_TEMPLATE_VERSION))throw Error('premium_unknown_version');
 if(book.spreadsheetId!==resourceId||!Array.isArray(book.sheets))throw Error('premium_resource_mismatch');
 const ids=book.sheets.map(s=>s.properties.sheetId),titles=book.sheets.map(s=>s.properties.title.toLowerCase());
 if(new Set(ids).size!==ids.length||new Set(titles).size!==titles.length)throw Error('ambiguous_sheet_metadata');
 const assertMarkers=(metadata:Metadata[]|undefined,location:{sheetId:number}|{spreadsheet:boolean})=>{
  if(!matches(metadata,OWNER_KEY,owner,location)||!matches(metadata,VERSION_KEY,version,location))throw Error('premium_ownership_or_version_mismatch');
 };
 assertMarkers(book.developerMetadata,{spreadsheet:true});
 for(const t of targets){
  const sheet=book.sheets.find(s=>s.properties.sheetId===t.sheetId);
  if(!sheet||sheet.properties.title!==t.title||Boolean(sheet.properties.hidden)!==(t.sheetId===CALC_TAB.sheetId))throw Error('premium_tab_mismatch');
  assertMarkers(sheet.developerMetadata,{sheetId:t.sheetId});
 }
 // Reject stray premium markers on unrelated user tabs.
 for(const s of book.sheets)if(!targets.some(t=>t.sheetId===s.properties.sheetId)&&s.developerMetadata?.some(m=>m.metadataKey===OWNER_KEY||m.metadataKey===VERSION_KEY))throw Error('unexpected_premium_marker');
 return {version:Number(version),managedIds:targets.map(t=>t.sheetId)};
}
/** Before initial installation, fail closed on any reserved title, ID or marker. */
export function assertPremiumInstallAvailable(book:Workbook,resourceId:string){
 if(book.spreadsheetId!==resourceId||!Array.isArray(book.sheets))throw Error('premium_resource_mismatch');
 const marked=(m:Metadata[]|undefined)=>m?.some(x=>x.metadataKey===OWNER_KEY||x.metadataKey===VERSION_KEY);
 if(marked(book.developerMetadata)||book.sheets.some(s=>marked(s.developerMetadata)||targets.some(t=>t.sheetId===s.properties.sheetId||t.title.toLowerCase()===s.properties.title.toLowerCase())))throw Error('premium_install_conflict');
}
