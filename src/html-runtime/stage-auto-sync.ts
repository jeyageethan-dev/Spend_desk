/** QA-only debounce. Eligibility is supplied by the authenticated workspace
 * guard. No blind retry after an uncertain write; manual retry owns that path. */
export class StageAutoSync {
  private timer: ReturnType<typeof setTimeout>|undefined;
  private key: number|null=null;
  private disposed=false;
  constructor(private readonly run:()=>void,private readonly delay=7000){}
  observe(key:number|null,eligible:boolean,delay=this.delay):void {
    if(this.disposed)return;
    if(!eligible||key===null){this.cancel();return;}
    if(this.key===key)return;
    this.cancel();this.key=key;
    this.timer=setTimeout(()=>{this.timer=undefined;if(!this.disposed)this.run();},delay);
  }
  cancel():void{if(this.timer!==undefined)clearTimeout(this.timer);this.timer=undefined;this.key=null;}
  dispose():void{this.disposed=true;this.cancel();}
}

/** Keep the full undo interval when any confirmed record has been removed. */
export function ledgerSaveDelay(base:unknown,next:unknown):number{
  if(!base||typeof base!=='object'||!next||typeof next!=='object')return 7000;
  for(const key of ['transactions','lendItems'] as const){
    const before=(base as Record<string,unknown>)[key],after=(next as Record<string,unknown>)[key];
    if(!Array.isArray(before)||!Array.isArray(after))return 7000;
    const ids=new Set(after.map(item=>item?.id));
    if(before.some(item=>typeof item?.id!=='string'||!ids.has(item.id)))return 7000;
  }
  return 1000;
}
