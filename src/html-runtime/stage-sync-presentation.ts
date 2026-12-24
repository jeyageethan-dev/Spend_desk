export type SyncPresentation={title:string;description:string;kind:'success'|'progress'|'neutral'|'warning'};
/** The displayed timestamp is session evidence, never an invented historical save time. */
export function syncPresentation(state:string,verifiedAt:number|null):SyncPresentation{
  const time=verifiedAt!==null&&Number.isFinite(verifiedAt)?new Intl.DateTimeFormat(undefined,{hour:'numeric',minute:'2-digit'}).format(verifiedAt):null;
  switch(state){
    case 'Synced':return {title:'Up to date',description:time?'Verified at '+time:'All changes saved',kind:'success'};
    case 'Syncing':return {title:'Syncing changes',description:'Saving to cloud…',kind:'progress'};
    case 'Checking':return {title:'Checking',description:'Verifying cloud status…',kind:'progress'};
    case 'Pending':return {title:'Changes pending',description:'Saved on this device',kind:'neutral'};
    case 'Offline':return {title:'You’re offline',description:'Local changes are retained',kind:'neutral'};
    case 'Review':return {title:'Sync needs attention',description:'Review your saved draft',kind:'warning'};
    case 'Read only':return {title:'Read only',description:'Editing is unavailable in this tab',kind:'neutral'};
    default:return {title:'Local only',description:'Cloud save is not enabled',kind:'neutral'};
  }
}
