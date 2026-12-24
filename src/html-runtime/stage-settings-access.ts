// A read-only authenticated session may inspect Settings without acquiring a
// draft lock or gaining QA write permissions. Deny reference demo mutations.
const settingsPages=new Set(['settings','account','access','appearance','formats','categories','wallets','data','import','privacy']);
const integrationPages=new Set(['sheets','drive','telegram','history','contents','syncHistory','activity','sheetSettings','selectSheet','schedule','reminders','language']);
export type StageSettingsRoute='settings'|'integrations';
export function readOnlySettingsAction(route:StageSettingsRoute,action:string,version?:string,filter?:string):'navigate'|'integrations'|'signout'|'deny'{
  if(action==='back'||action==='close')return 'navigate';
  if(route==='settings'){
    if(action==='go:integrations')return 'integrations';
    if(action==='signout')return 'signout';
    if(action.startsWith('go:')&&settingsPages.has(action.slice(3)))return 'navigate';
    if(/^appearance:(System|Light|Dark)$/.test(action)||/^filter:(Income|Expense)$/.test(action)||/^category:[a-zA-Z0-9_.:-]+$/.test(action)||/^wallet:smart-[a-z-]+$/.test(action))return 'navigate';
  }else{
    if(action.startsWith('go:')&&integrationPages.has(action.slice(3)))return 'navigate';
    if(!action&&(version==='1'||version==='legacy'||(typeof version==='string'&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(version))||!!filter))return 'navigate';
  }
  return 'deny';
}

export type VerifiedSignInMethod='Google'|'Email'|'Unknown';
/** app_metadata is the Auth server's verified provider metadata, not editable profile data. */
export function verifiedSignInMethod(metadata:unknown):VerifiedSignInMethod{
  if(!metadata||typeof metadata!=='object')return 'Unknown';
  const provider=(metadata as Record<string,unknown>).provider;
  return provider==='google'?'Google':provider==='email'?'Email':'Unknown';
}

export type DateFormat='DD/MM/YYYY'|'MM/DD/YYYY'|'YYYY-MM-DD';
export function validDateFormat(value:unknown):value is DateFormat{return value==='DD/MM/YYYY'||value==='MM/DD/YYYY'||value==='YYYY-MM-DD';}
export function formatRecordDate(iso:string,format:DateFormat):string{
  if(!/^\d{4}-\d{2}-\d{2}$/.test(iso))return iso;
  const [y,m,d]=iso.split('-');
  return format==='YYYY-MM-DD'?iso:format==='MM/DD/YYYY'?m+'/'+d+'/'+y:d+'/'+m+'/'+y;
}
declare global{interface Window{__sdFormatDate?:(iso:string)=>string;}}
export const displayRecordDate=(iso:string,fallback:()=>string)=>typeof window!=='undefined'&&window.__sdFormatDate?window.__sdFormatDate(iso):fallback();
