import type { Transaction } from '../types/finance';
export type SalarySource = 'General' | 'Salary';
export type SalaryMovement = 'transfer' | 'withdraw' | 'cardpay' | 'lend' | 'borrow' | 'receive' | 'repay' | 'external';
export const isInternalMovement = (t: Transaction) => !!t.salaryMovement && t.salaryMovement !== 'external';
export const hasSalaryMetadata = (rows: Transaction[]) => rows.some(t => t.salarySource !== undefined || t.salaryMovement !== undefined);
const carry = (t: Transaction) => t.type === 'cash_added' && (t.isCarryForward || /yesterday balance continued/i.test(t.notes || ''));
export const salaryActive = (rows: Transaction[]) => rows.some(t => t.salarySource === 'Salary' && t.type === 'cash_added' && !t.salaryMovement && !carry(t));
const minor = (n: number) => Math.round(Math.abs(n || 0) * 100);
export const sourceOf = (t: Transaction) => t.salaryMovement === 'withdraw' ? 'Salary' : t.salaryMovement === 'transfer' ? 'Transfer' : t.salaryMovement === 'external' ? 'External' : t.type === 'card_expense' && !t.salarySource ? 'Card' : t.salarySource || 'General';
type Part={id:string|null;left:number};
export type Funding={general:number;salary:number;outside:number;salaryLots:{id:string;amount:number}[]};
export type SalaryLedgerOptions={
 /**
  * General is a daily cash drawer. When a Dashboard day is selected, old
  * native General cash must not leak into that day; only an accepted opening
  * balance (carry row) and that day's own General records may fund it.
  * Salary lots remain cumulative across the same reset.
  */
 generalDay?:string;
};
export function salaryLedger(rows: Transaction[],options:SalaryLedgerOptions={}) {
 const ordered=[...rows].sort((a,b)=>a.date.localeCompare(b.date)||(a.time||'00:00').localeCompare(b.time||'00:00')||a.createdAt-b.createdAt||a.id.localeCompare(b.id));
 const opening=new Map<string,number>(),seeded=new Set<string>();for(const r of ordered)if(carry(r))opening.set(r.date,Math.max(opening.get(r.date)||0,minor(r.amount)));
 let native=0,debt=0,card=0,latest:string|undefined,sawSalary=false,generalReset=false;
 const lots:{id:string;date:string;received:number;left:number;general:number;bank:number}[]=[], principal=new Map<string,{source:SalarySource;parts:Part[]}>(),issues=new Map<string,number>(),shortages=new Map<string,number>(),funding=new Map<string,Funding>(),running=new Map<string,{balance:number;outOfWallet:number}>();
 const salary=()=>lots.reduce((a,l)=>a+l.left,0),originGeneral=()=>lots.reduce((a,l)=>a+l.general,0),general=()=>native+originGeneral();
 const bank=()=>lots.reduce((a,l)=>a+l.bank,0);
 const credit=(s:SalarySource,n:number,r:Transaction)=>{if(s==='General')native+=n;else{const c=r.salaryCashAmount===undefined?n:Math.round(r.salaryCashAmount*100);if(!Number.isSafeInteger(c)||c<0||c>n){issues.set(r.id,1);return;}lots.push({id:r.id,date:r.date,received:n,left:c,general:0,bank:n-c});sawSalary=true;}};
 // General-native funds first; within salary-origin funds use the existing newest-deposit-first rule.
 const take=(s:SalarySource,n:number)=>{let left=n;const parts:Part[]=[];if(s==='General'){const v=Math.min(native,left);native-=v;left-=v;if(v)parts.push({id:null,left:v});}const key=s==='General'?'general':'left';for(let i=lots.length-1;i>=0&&left>0;i--){const v=Math.min(lots[i][key],left);lots[i][key]-=v;left-=v;if(v)parts.push({id:lots[i].id,left:v});}return {left,parts};};
 const recordFunding=(r:Transaction,parts:Part[],outside=0)=>funding.set(r.id,{general:parts.filter(p=>p.id===null).reduce((a,p)=>a+p.left,0)/100,salary:parts.filter(p=>p.id!==null).reduce((a,p)=>a+p.left,0)/100,outside:outside/100,salaryLots:parts.filter(p=>p.id!==null).map(p=>({id:p.id!,amount:p.left/100}))});
 for(const r of ordered){const n=minor(r.amount),s=r.salarySource||'General';let oow=0;
  if(options.generalDay&&!generalReset&&r.date>=options.generalDay){
   native=0;debt=0;generalReset=true;
  }
  if(!seeded.has(r.date)){
   seeded.add(r.date);
   if(options.generalDay&&r.date===options.generalDay){
    // A carried opening belongs to General only. Never compare it with or
    // convert it into Salary cash.
    native+=Math.max(0,(opening.get(r.date)||0)-general());
   }else if(!sawSalary)native+=Math.max(0,(opening.get(r.date)||0)-general()-salary());
  }
  if(carry(r)){running.set(r.id,{balance:(general()+salary())/100,outOfWallet:0});continue;}
  if(!Number.isSafeInteger(n)||n<=0){issues.set(r.id,1);continue;}
  if(r.salaryMovement==='withdraw'){let left=n;for(let i=lots.length-1;i>=0&&left;i--){const v=Math.min(lots[i].bank,left);lots[i].bank-=v;lots[i].left+=v;left-=v;}if(left)issues.set(r.id,left);}
  else if(r.salaryMovement==='transfer'){const x=take('Salary',n);for(const p of x.parts)lots.find(l=>l.id===p.id)!.general+=p.left;if(x.left)issues.set(r.id,x.left);}
  else if(r.salaryMovement==='cardpay'){const missing=Math.max(0,n-card);card=Math.max(0,card-n);const x=take(s,n);recordFunding(r,x.parts,x.left);if(missing||x.left)issues.set(r.id,missing+x.left);}
  else if(r.salaryMovement==='external'){recordFunding(r,[],n); /* preserve historical explicit external records */}
  else if(r.type==='cash_added'){
   if(r.salaryMovement==='receive'&&r.salaryPrincipalId){const p=principal.get(r.salaryPrincipalId);let left=n;const restored:Part[]=[];if(p){for(const part of p.parts){const v=Math.min(left,part.left);if(!v)continue;const lot=lots.find(l=>l.id===part.id);if(part.id!==null&&!lot)continue;if(lot)lot[p.source==='Salary'?'left':'general']+=v;else native+=v;part.left-=v;left-=v;restored.push({id:part.id,left:v});}}if(left)issues.set(r.id,left);recordFunding(r,restored);}
   else credit(s,n,r);
   if(s==='Salary'&&!r.salaryMovement)latest=r.id;
   if(!r.salaryMovement&&/out\s+of\s*wallet/i.test(r.notes||'')){const paid=Math.min(n,debt);debt-=paid;oow=-paid;}
  }else if(r.type==='card_expense'||r.paymentMethod==='Card'){if(r.salarySource==='Salary'){let left=n;const parts:Part[]=[];for(let i=lots.length-1;i>=0&&left;i--){const v=Math.min(lots[i].bank,left);lots[i].bank-=v;left-=v;if(v)parts.push({id:lots[i].id,left:v});}recordFunding(r,parts,left);if(left)issues.set(r.id,left);}else if(!r.salarySource)card+=n;}
  else if(r.type==='cash_expense'&&(!r.paymentMethod||r.paymentMethod.toLowerCase()==='cash')){
   const x=take(s,n);recordFunding(r,x.parts,x.left);
   if(r.salaryMovement==='lend')principal.set(r.id,{source:s,parts:x.parts.map(p=>({...p}))});
   if(x.left){if(r.salaryMovement)issues.set(r.id,x.left);else shortages.set(r.id,x.left);oow=x.left;debt+=x.left;}
  }
  running.set(r.id,{balance:(general()+salary())/100,outOfWallet:oow/100});
 }
 // A selected day with no rows still has an empty General drawer. Salary is
 // intentionally left untouched because it is a cumulative account.
 if(options.generalDay&&!generalReset){native=0;debt=0;}
 return {general:general()/100,salary:salary()/100,salaryInGeneral:originGeneral()/100,salaryInBank:bank()/100,unspentSalary:(salary()+originGeneral()+bank())/100,total:(general()+salary())/100,outOfWallet:debt/100,card:card/100,latest:lots.find(l=>l.id===latest),lots,issues,shortages,funding,running};
}
export function fundingLabel(t:Transaction,l:ReturnType<typeof salaryLedger>){const s=sourceOf(t),f=l.funding.get(t.id);if(s!=='General'||!f?.salary||t.type!=='cash_expense'||t.salaryMovement)return s;return f.general||f.outside?'General (Salary '+f.salary.toLocaleString('en-LK',{maximumFractionDigits:2})+' LKR)':'General (Salary funds)';}
/** New/edited ordinary expenses may exceed selected funds; unrelated changes must not create historical shortfalls. */
export function validateSalaryChange(before:Transaction[],after:Transaction[]){
 if(!hasSalaryMetadata(before)&&!hasSalaryMetadata(after))return;
 const prior=salaryLedger(before),next=salaryLedger(after),old=new Map(before.map(r=>[r.id,r]));
 for(const [id,shortage] of next.issues)if(shortage>(prior.issues.get(id)||0))throw Error('Balance conflict: insufficient funds or a linked payment. Review the amount, date or source.');
 for(const [id,shortage] of next.shortages){if(shortage<=(prior.shortages.get(id)||0))continue;const a=after.find(r=>r.id===id)!,b=old.get(id);if(!b||a.amount!==b.amount||a.date!==b.date||a.time!==b.time||a.salarySource!==b.salarySource||a.paymentMethod!==b.paymentMethod||a.type!==b.type||a.salaryMovement!==b.salaryMovement)continue;throw Error('Balance conflict: this change would leave an existing expense unfunded. Review linked records first.');}
}
