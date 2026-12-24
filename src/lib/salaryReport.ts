import type { Transaction } from '../types/finance';
import { salaryLedger } from './salaryLedger';
export function salaryPeriodSummary(rows:Transaction[],start:string,end:string){
 const prior=salaryLedger(rows.filter(r=>r.date<start)),ledger=salaryLedger(rows.filter(r=>r.date<=end));
 const opening=prior.unspentSalary,closing=ledger.unspentSalary;
 const periodRows=rows.filter(r=>r.date>=start&&r.date<=end&&!r.isCarryForward&&!/yesterday balance continued/i.test(r.notes||''));
 const sum=(fn:(r:Transaction)=>boolean,origin=false)=>Math.round(periodRows.filter(fn).reduce((a,r)=>a+(origin?(ledger.funding.get(r.id)?.salary||0):r.amount)*100,0))/100;
 const earned=sum(r=>r.type==='cash_added'&&!r.salaryMovement&&r.salarySource==='Salary'),cashSpent=sum(r=>r.type==='cash_expense'&&!r.salaryMovement&&r.paymentMethod!=='Card',true),cardSpent=sum(r=>r.type==='card_expense'&&!r.salaryMovement,true),spent=cashSpent+cardSpent,repay=sum(r=>r.salaryMovement==='repay'||r.salaryMovement==='cardpay',true),lent=sum(r=>r.salaryMovement==='lend',true),received=sum(r=>r.salaryMovement==='receive',true),transfer=sum(r=>r.salaryMovement==='transfer');
 const funds=Math.round((opening+earned+received)*100)/100,used=Math.round((funds-closing)*100)/100;
 const cats=new Map<string,number>();for(const r of periodRows.filter(r=>(r.type==='cash_expense'||r.type==='card_expense')&&!r.salaryMovement)){const v=ledger.funding.get(r.id)?.salary||0;if(v)cats.set(r.category,Math.round(((cats.get(r.category)||0)+v)*100)/100);}
 return {opening,closing,earned,spent,cashSpent,cardSpent,inBank:ledger.salaryInBank,withdrawn:sum(r=>r.salaryMovement==='withdraw'),repay,lent,received,transfer,funds,used,cats,held:ledger.salary,inGeneral:ledger.salaryInGeneral,conflict:Math.abs(used-spent-repay-lent)>.01};
}

export function transferProjection(salary:number,general:number,raw:string){
 const text=raw.trim(),n=/^\d+(?:\.\d{0,2})?$/.test(text)?Math.round(Number(text)*100):NaN;
 const s=Math.round(salary*100),g=Math.round(general*100);
 const ok=Number.isSafeInteger(n)&&n>0&&n<=s&&Number.isSafeInteger(g+n);
 return {ok,n,salary:(s-(ok?n:0))/100,general:(g+(ok?n:0))/100};
}
