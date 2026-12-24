export type TelegramLanguage='English'|'தமிழ்';
export type TelegramPreferences={amounts:boolean;language:TelegramLanguage};
export function validTelegramPreference(raw:unknown):raw is Partial<TelegramPreferences>{
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return false;
 const p=raw as Record<string,unknown>;const keys=Object.keys(p);
 return keys.length===1&&(keys[0]==='amounts'?typeof p.amounts==='boolean':keys[0]==='language'&&(p.language==='English'||p.language==='தமிழ்'));
}
export function telegramSummary(prefs:TelegramPreferences, counts:{transactions:number;loans:number}, amounts:{currency:string;cash:unknown;salary:unknown}):string{
 const ta=prefs.language==='தமிழ்';
 const lines=[ta?'[SpendDesk QA] பதிவுகள் சேமிக்கப்பட்டன':'[SpendDesk QA] Cloud records saved'];
 if(prefs.amounts===true){
 const currency=/^[A-Z]{3}$/.test(amounts.currency)?amounts.currency:'LKR';
 for(const [label,v] of [[ta?'கையிருப்பு':'Cash wallet',amounts.cash],[ta?'மீதமுள்ள சம்பளம்':'Remaining salary',amounts.salary]] as const)if(typeof v==='number'&&Number.isFinite(v))lines.push(label+': '+currency+' '+v);
 }
 lines.push((ta?'பரிவர்த்தனைகள்':'Transactions')+': '+counts.transactions,(ta?'கடன் பதிவுகள்':'Loan records')+': '+counts.loans);
 return lines.join('\n');
}


// V4: notification-only projection, never include receipt images, phone numbers
// or account credentials. The server compares confirmed snapshots, not client claims.
export type TelegramRow={id:string;[key:string]:unknown};
export type TelegramSnapshot={transactions:TelegramRow[];lendItems:TelegramRow[]};
const txFields=['id','date','time','type','category','amount','paymentMethod','notes','isCarryForward','salarySource','salaryMovement','salaryCashAmount'];
const lendFields=['id','date','personName','type','amount','status','settledAmount','dueDate','thingsOrReason'];
const project=(rows:TelegramRow[],fields:string[])=>rows.map(row=>Object.fromEntries(fields.filter(k=>row[k]!=null).map(k=>[k,row[k]])) as TelegramRow);
export function telegramSnapshot(rows:TelegramSnapshot):TelegramSnapshot{
 return {transactions:project(rows.transactions,txFields),lendItems:project(rows.lendItems,lendFields)};
}
const str=(v:unknown)=>typeof v==='string'?v.trim().replace(/[\r\n\t]+/g,' ').slice(0,120):'';
const esc=(s:string)=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const validAmount=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v);
const paid=(r:TelegramRow)=>validAmount(r.settledAmount)?r.settledAmount:r.status==='settled'&&validAmount(r.amount)?r.amount:0;
const carry=(r:TelegramRow)=>r.isCarryForward===true||r.type==='cash_added'&&/yesterday balance continued/i.test(str(r.notes));
// Loan-generated wallet rows are described by their lending event instead.
const internal=(r:TelegramRow)=>['lend','borrow','receive','repay'].includes(String(r.salaryMovement));
const comparable=(r:TelegramRow,fields:string[])=>JSON.stringify(fields.map(k=>r[k]??null));
export function bankingMessages(prefs:TelegramPreferences,before:TelegramSnapshot|null,after:TelegramSnapshot,totals:{currency:string;cash:unknown;salary:unknown}):string[]{
 const ta=prefs.language==='தமிழ்',show=prefs.amounts===true;
 const label=(en:string,tamil:string)=>ta?tamil:en;
 const money=(v:unknown)=>validAmount(v)?(totals.currency==='LKR'?'Rs':/^[A-Z]{3}$/.test(totals.currency)?totals.currency:'Rs')+' '+v.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}):'';
 const line=(k:string,v:unknown)=>str(v)?esc(k)+': '+esc(str(v)):'';
 const amount=(k:string,v:unknown)=>show&&money(v)?esc(k)+': '+esc(money(v)):'';
 const transactionAmount=(k:string,v:unknown)=>money(v)?esc(k)+': '+esc(money(v)):'';
 const title=(en:string,tamil:string,lines:string[],footer='')=>'<b>SpendDesk | '+esc(label(en,tamil))+'</b>\n\n'+(lines.filter(Boolean).join('\n')||label('Recorded successfully.','பதிவு சேமிக்கப்பட்டது.'))+(footer?'\n\n<b>'+footer+'</b>':'');
 const balance=amount(label('Cash Balance','கையிருப்பு'),totals.cash);
 const salaryBalance=amount(label('Remaining Salary','மீதமுள்ள சம்பளம்'),totals.salary);
 const date=(v:unknown)=>{const s=str(v),m=s.match(/^(\d{4})-(\d{2})-(\d{2})$/);if(!m)return '';const months=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];return months[+m[2]-1]?m[3]+' '+months[+m[2]-1]+' '+m[1]:'';};
 const stamp=(r:TelegramRow)=>[date(r.date),typeof r.time==='string'&&/^([01]?\d|2[0-3]):[0-5]\d$/.test(r.time)?r.time:''].filter(Boolean).join(', ');
 const displayStamp=(r:TelegramRow)=>{
  const day=date(r.date),match=typeof r.time==='string'?r.time.match(/^([01]?\d|2[0-3]):([0-5]\d)$/):null;
  if(!match)return day;
  const hour=+match[1],clock=(hour%12||12)+':'+match[2]+' '+(hour<12?'AM':'PM');
  return [day,clock].filter(Boolean).join(' · ');
 };
 const aligned=(k:string,v:unknown)=>{
  const value=str(v);
  return value?esc(k.padEnd(16,' ')+value):'';
 };
 const out:string[]=[];
 if(!before)return [title('Records Updated','பதிவுகள் புதுப்பிக்கப்பட்டன',[label('Cloud records saved.','மேகப் பதிவுகள் சேமிக்கப்பட்டன.')],balance)];
 const oldTx=new Map(before.transactions.map(r=>[r.id,r])),newTx=new Map(after.transactions.map(r=>[r.id,r]));
 const oldL=new Map(before.lendItems.map(r=>[r.id,r])),newL=new Map(after.lendItems.map(r=>[r.id,r]));
 // Transaction alerts always identify the saved record. The preference only
 // hides aggregate balances and private lending details.
 const detail=(r:TelegramRow)=>[
  line(label('Category','வகை'),r.category),
  line(label('Payment method','செலுத்தும் முறை'),['Cash','Card','Bank Transfer'].includes(str(r.paymentMethod))?r.paymentMethod:'')
 ].filter(Boolean).join('\n');
 const notes=(r:TelegramRow)=>line(label('Notes','குறிப்பு'),r.notes);
 const txType=(r:TelegramRow)=>r.type==='cash_added'?label('Cash In','பணம் வரவு'):label('Expense','செலவு');
 const salary=(r:TelegramRow)=>r.type==='cash_added'&&r.salarySource==='Salary'&&!r.salaryMovement&&!carry(r);
 const transactionNotice=(r:TelegramRow)=>{
  const incoming=r.type==='cash_added',salaryAccount=r.salarySource==='Salary';
  const account=salaryAccount?label('Salary Balance','சம்பள இருப்பு'):label('General Balance','பொது இருப்பு');
  const payment=['Cash','Card','Bank Transfer'].includes(str(r.paymentMethod))?r.paymentMethod:'';
  const body=[
   aligned(label('Amount','தொகை'),money(r.amount)),
   aligned(label('Category','வகை'),r.category),
   aligned(incoming?label('Added to','சேர்க்கப்பட்டது'):label('Paid from','செலுத்தப்பட்டது'),account),
   aligned(label('Payment mode','செலுத்தும் முறை'),payment),
   aligned(label('Note','குறிப்பு'),r.notes)
  ].filter(Boolean).join('\n');
  const available=show?aligned(salaryAccount?label('Available Salary','கிடைக்கும் சம்பளம்'):label('Available Cash','கிடைக்கும் பணம்'),money(salaryAccount?totals.salary:totals.cash)):'';
  const footer=[available,displayStamp(r)?esc(displayStamp(r)):''].filter(Boolean).join('\n');
  const message=incoming?label('〔＋〕 Cash-in transaction recorded','〔＋〕 பணம் வரவு பதிவு செய்யப்பட்டது'):label('〔−〕 Expense transaction recorded','〔−〕 செலவு பதிவு செய்யப்பட்டது');
  return '<b>SpendDesk Alert</b>\n'+esc(message)+'\n\n<pre>'+body+(footer?'\n\n'+footer:'')+'</pre>';
 };
 const deleted=before.transactions.filter(r=>!newTx.has(r.id)&&!internal(r));
 if(deleted.length>1){
   out.push(title('Transactions Deleted','பரிவர்த்தனைகள் நீக்கப்பட்டன',[line(label('Records','பதிவுகள்'),String(deleted.length)),transactionAmount(label('Deleted Amount','நீக்கப்பட்ட தொகை'),deleted.reduce((s,r)=>s+(validAmount(r.amount)?Math.abs(r.amount):0),0))],balance));
 }else if(deleted.length===1){const r=deleted[0];out.push(title('Transaction Deleted','பரிவர்த்தனை நீக்கப்பட்டது',[esc(txType(r)),transactionAmount(label('Amount','தொகை'),r.amount),detail(r),notes(r),esc(date(r.date))],balance));}
 for(const r of after.transactions){
  if(internal(r))continue;
  const old=oldTx.get(r.id);
  if(old&&comparable(old,txFields)===comparable(r,txFields))continue;
  if(old){
   out.push(title('Transaction Updated','பரிவர்த்தனை புதுப்பிக்கப்பட்டது',[esc(txType(r)),old.amount!==r.amount?transactionAmount(label('Previous','முந்தைய தொகை'),old.amount):'',transactionAmount(label('Revised','புதிய தொகை'),r.amount),detail(r),notes(r),esc(stamp(r))],salary(r)?salaryBalance:balance));
  }else if(carry(r)){
   out.push(title('Balance Carried Forward','முந்தைய இருப்பு தொடரப்பட்டது',[transactionAmount(label('Amount','தொகை'),r.amount),esc(stamp(r))],balance));
  }else if(['transfer','withdraw','cardpay'].includes(String(r.salaryMovement))){
   const movement=r.salaryMovement==='transfer'?['Salary Transfer','சம்பளப் பரிமாற்றம்']:r.salaryMovement==='withdraw'?['Cash Withdrawal','பணம் எடுத்தல்']:['Card Payment','அட்டை செலுத்தல்'];
   out.push(title(movement[0],movement[1],[transactionAmount(label('Amount','தொகை'),r.amount),esc(stamp(r))],balance));
  }else if(salary(r)){
   out.push(title('Salary Received','சம்பளம் பெறப்பட்டது',[transactionAmount(label('Amount','தொகை'),r.amount),line(label('Period','காலம்'),typeof r.date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(r.date)?new Date(r.date+'T12:00:00Z').toLocaleDateString('en-GB',{month:'long',year:'numeric',timeZone:'UTC'}):''),esc(stamp(r))],salaryBalance));
  }else{
   out.push(transactionNotice(r));
  }
 }
 for(const r of before.lendItems)if(!newL.has(r.id))out.push(title(r.type==='lent'?'Lending Record Deleted':'Borrowing Record Deleted','பணப் பதிவு நீக்கப்பட்டது',[show?line(label('Person','நபர்'),r.personName):'',amount(label('Amount','தொகை'),r.amount),esc(date(r.date))]));
 for(const r of after.lendItems){
  const old=oldL.get(r.id),lent=r.type==='lent',person=show?line(lent?label('Recipient','பெறுநர்'):label('Lender','கடன் வழங்குநர்'),r.personName):'',outstanding=amount(label('Outstanding','மீதித் தொகை'),validAmount(r.amount)?Math.max(0,r.amount-paid(r)):null);
  if(!old){out.push(title(lent?'Money Lent':'Money Borrowed',lent?'பணம் வழங்கப்பட்டது':'பணம் பெறப்பட்டது',[person,amount(label('Amount','தொகை'),r.amount),line(label('Due','கடைசி தேதி'),date(r.dueDate))],outstanding));continue;}
  if(comparable(old,lendFields)===comparable(r,lendFields))continue;
  if(paid(r)>paid(old)){
   const settled=r.status==='settled';
   out.push(title(settled?'Settlement Completed':lent?'Repayment Received':'Repayment Made',settled?'கணக்கு தீர்க்கப்பட்டது':lent?'திருப்பித் தொகை பெறப்பட்டது':'திருப்பித் தொகை செலுத்தப்பட்டது',[show?line(lent?label('From','இருந்து'):label('To','க்கு'),r.personName):'',amount(label(settled?'Settled':'Amount',settled?'தீர்க்கப்பட்ட தொகை':'தொகை'),settled?r.amount:paid(r)-paid(old))],outstanding));
  }else out.push(title(lent?'Lending Updated':'Borrowing Updated','பணப் பதிவு புதுப்பிக்கப்பட்டது',[person,amount(label('Amount','தொகை'),r.amount),line(label('Due','கடைசி தேதி'),date(r.dueDate))],outstanding));
 }
 // Non-financial metadata saves and auto-generated linked ledger movements
 // must not generate misleading cash-in/expense alerts.
 return out;
}
