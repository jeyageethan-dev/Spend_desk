// Session-only daily schedule. Nothing here persists a key or passphrase.
export function nextDailyBackupAt(now:number,time:string):number{
  if(!Number.isFinite(now)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))throw Error('Invalid backup schedule');
  const [hour,minute]=time.split(':').map(Number);
  const next=new Date(now);next.setHours(hour,minute,0,0);
  if(next.getTime()<=now)next.setDate(next.getDate()+1);
  return next.getTime();
}
export type BackupTick='wait'|'run';
export function backupTick(now:number,due:number,eligible:boolean,busy:boolean):BackupTick{
  return Number.isFinite(now)&&Number.isFinite(due)&&now>=due&&eligible&&!busy?'run':'wait';
}

export type SessionSchedule={mode:'Daily'|'Weekly'|'Monthly';time:string;zone:string;day:string;monthday:string;network?:'any'|'wifi'};
const weekdays=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
/** Calendar-based next occurrence in the selected IANA zone. A nonexistent
 * local time (DST spring gap) skips that occurrence; a repeated time uses the
 * first occurrence only. No passphrase or schedule credential is persisted. */
export function nextScheduledBackupAt(now:number,plan:SessionSchedule):number{
  if(!Number.isFinite(now)||!['Daily','Weekly','Monthly'].includes(plan.mode)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(plan.time)||!weekdays.includes(plan.day)||!(/^(?:[1-9]|[12]\d|3[01])$/.test(plan.monthday)||plan.monthday==='last'))throw Error('Invalid backup schedule');
  const fmt=new Intl.DateTimeFormat('en-CA',{timeZone:plan.zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  const parts=(n:number)=>Object.fromEntries(fmt.formatToParts(n).map(p=>[p.type,p.value]));
  const wall=(n:number)=>{const p=parts(n);return Date.UTC(+p.year,+p.month-1,+p.day,+p.hour,+p.minute);};
  const local=parts(now),start=Date.UTC(+local.year,+local.month-1,+local.day);
  const [h,m]=plan.time.split(':').map(Number);
  for(let i=0;i<=370;i++){
    const day=new Date(start+i*86400000),y=day.getUTCFullYear(),month=day.getUTCMonth(),d=day.getUTCDate();
    if(plan.mode==='Weekly'&&weekdays[day.getUTCDay()]!==plan.day)continue;
    const end=new Date(Date.UTC(y,month+1,0)).getUTCDate();
    if(plan.mode==='Monthly'&&d!==(plan.monthday==='last'?end:Math.min(Number(plan.monthday),end)))continue;
    const target=Date.UTC(y,month,d,h,m);
    const offsets=[...new Set([-36,-12,0,12,36].map(h=>{const t=target+h*3600000;return wall(t)-t;}))];
    const matches=offsets.map(offset=>target-offset).filter(t=>wall(t)===target).sort((a,b)=>a-b);
    if(matches.length&&matches[0]>now)return matches[0];
  }
  throw Error('Next backup time unavailable');
}

/** Fail closed: unknown connection type never qualifies as Wi-Fi. */
export function backupNetworkEligible(preference:'any'|'wifi'|undefined,connectionType:unknown):boolean{return preference!=='wifi'||connectionType==='wifi';}
export function reportedBackupNetwork():unknown{return (typeof navigator==='undefined'?undefined:(navigator as Navigator & {connection?:{type?:string}}).connection?.type);}
export function backupNetworkSupported(type:unknown):boolean{return typeof type==='string'&&['wifi','cellular','ethernet','bluetooth','wimax','other','none'].includes(type);}
