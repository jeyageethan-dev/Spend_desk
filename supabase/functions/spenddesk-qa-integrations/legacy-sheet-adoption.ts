import { MIRROR_TABS } from './mirror.ts';
import { PREMIUM_TABS } from './premium-format.ts';
import { CALC_TAB } from './premium-bindings.ts';
import { OWNER_KEY, VERSION_KEY } from './premium-ownership.ts';
import { planOwnedPremiumInstallation } from './premium-install.ts';

type Book=Parameters<typeof planOwnedPremiumInstallation>[1];
type Workspace=Parameters<typeof planOwnedPremiumInstallation>[0];
const idPattern=/^[A-Za-z0-9_-]{15,256}$/;
export function legacySheetId(workspace:unknown):string|null {
  if(!workspace||typeof workspace!=='object')return null;
  const sheet=(workspace as {activeSheet?:unknown}).activeSheet;
  if(!sheet||typeof sheet!=='object'||Array.isArray(sheet))return null;
  const {id,url}=sheet as {id?:unknown;url?:unknown};
  if(typeof id!=='string'||!idPattern.test(id)||typeof url!=='string')return null;
  try {
    const u=new URL(url);
    if(u.origin!=='https://docs.google.com'||u.username||u.password||!new RegExp('^/spreadsheets/d/'+id+'(?:/edit)?/?$').test(u.pathname))return null;
    return id;
  } catch { return null; }
}

// No existing cell values, formatting, IDs or other tabs are replaced.
// Only after the account owner confirms the upgrade may conflicting report
// titles be renamed (with their original data intact) before adding new tabs.
export function planLegacySheetAdoption(workspace:Workspace,book:Book,id:string,identity:string,today:string,syncedAt:string) {
  if(!idPattern.test(id)||book.spreadsheetId!==id||!Array.isArray(book.sheets)||!book.sheets.length)throw Error('legacy_sheet_mismatch');
  const raw=MIRROR_TABS.map((title,i)=>({title,sheetId:100+i}));
  const reserved=[...raw,...PREMIUM_TABS,CALC_TAB];
  const ids=new Set(book.sheets.map(s=>s.properties.sheetId));
  const titles=new Set(book.sheets.map(s=>s.properties.title.toLowerCase()));
  if(ids.size!==book.sheets.length||titles.size!==book.sheets.length)throw Error('ambiguous_sheet_metadata');
  if(reserved.some(t=>ids.has(t.sheetId)))throw Error('legacy_reserved_id_conflict');
  const marked=(m:Book['developerMetadata'])=>m?.some(x=>x.metadataKey===OWNER_KEY||x.metadataKey===VERSION_KEY);
  if(marked(book.developerMetadata)||book.sheets.some(s=>marked(s.developerMetadata)))throw Error('legacy_existing_managed_markers');
  const requests:unknown[]=[];
  const archived:string[]=[];
  const sheets=book.sheets.map(s=>{
    if(!reserved.some(t=>t.title.toLowerCase()===s.properties.title.toLowerCase()))return s;
    const original=s.properties.title;
    let title='Archive · '+original.slice(0,65)+' · '+s.properties.sheetId, suffix=0;
    while(titles.has(title.toLowerCase()))title='Archive · '+original.slice(0,55)+' · '+s.properties.sheetId+' · '+(++suffix);
    titles.add(title.toLowerCase());
    requests.push({updateSheetProperties:{properties:{sheetId:s.properties.sheetId,title},fields:'title'}});
    archived.push(original);
    return {...s,properties:{...s.properties,title}};
  });
  for(const tab of raw){
    const properties={...tab,gridProperties:{rowCount:1000,columnCount:30}};
    requests.push({addSheet:{properties}});
    sheets.push({properties});
  }
  const plan=planOwnedPremiumInstallation(workspace,{...book,sheets},id,identity,today,syncedAt);
  const all=[...requests,...plan.requests];
  if(new TextEncoder().encode(JSON.stringify({requests:all})).length>900000)throw Error('legacy_adoption_too_large');
  return {...plan,requests:all,archived};
}
