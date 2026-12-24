import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { dueLoanCount, phase2Message, reminderWindow, validBackupVersion, validManagedTitle } from '../supabase/functions/spenddesk-qa-integrations/phase-2';
import { bankingMessages, telegramSnapshot, type TelegramSnapshot, type TelegramPreferences, type TelegramRow } from '../supabase/functions/spenddesk-qa-integrations/telegram-preferences';

test('reminders use the selected local day and reject invalid schedules', () => {
  const time = new Date('2026-12-15T18:45:00Z');
  assert.deepEqual(reminderWindow(time,'00:15','Asia/Colombo'),{day:'2026-12-16',due:true});
  assert.deepEqual(reminderWindow(time,'00:16','Asia/Colombo'),{day:'2026-12-16',due:false});
  assert.equal(reminderWindow(time,'24:00','Asia/Colombo'),null);
  assert.equal(reminderWindow(time,'09:00','unknown/zone'),null);
});
test('only pending due and overdue loans qualify', () => {
  assert.equal(dueLoanCount([
    {status:'pending',dueDate:'2026-12-15'}, {status:'pending',dueDate:'2026-12-16'},
    {status:'settled',dueDate:'2026-12-15'}, {status:'pending',dueDate:'2026-12-17'},
    {status:'pending'},
  ],'2026-12-16'),2);
});
test('backup and reminder messages contain no ledger balances, names, or amounts', () => {
  for(const tamil of [false,true]){
    for(const kind of ['backup_success','backup_failure','reminder'] as const){
      const result=phase2Message(kind,tamil,2);
      assert.match(result,/^<b>SpendDesk \| [^<]+<\/b>\n\n/);
      assert.doesNotMatch(result,/SpendDesk QA/);
      assert.doesNotMatch(result,/LKR|USD|Rs\.?|https?:/);
      assert.equal(result.includes('2'),kind==='reminder');
    }
  }
});
test('sheet names and backup history selectors are bounded', () => {
  assert.ok(validManagedTitle('QA mirror'));
  assert.equal(validManagedTitle(' '),false);
  assert.equal(validManagedTitle('line\nbreak'),false);
  assert.equal(validManagedTitle('x'.repeat(101)),false);
  assert.ok(validBackupVersion('061d0a5e-fb3f-4a1c-9458-cff6b6c329b2'));
  assert.equal(validBackupVersion('abc/drive/v3'),false);
});

test('dashboard edit save releases the native content scroll lock after the source render settles', () => {
  const source=readFileSync(new URL('../src/html-runtime/dashboard-runtime.ts',import.meta.url),'utf8');
  assert.match(source,/function releaseClosedFormScroll\(\)/);
  assert.match(source,/content\.inert=false;content\.removeAttribute\('inert'\)/);
  assert.match(source,/queueMicrotask\(\(\)=>\{enhanceModal\(\);releaseClosedFormScroll\(\);\}\)/);
  assert.match(source,/requestAnimationFrame\(\(\)=>\{enhanceModal\(\);releaseClosedFormScroll\(\);\}\)/);
});

test('shell overlay cleanup also clears stale route inert state after the modal stack is empty', () => {
  const source=readFileSync(new URL('../src/html-runtime/shell-overlays.ts',import.meta.url),'utf8');
  assert.match(source,/const modalOpen = layers\.length > 0/);
  assert.match(source,/if \(!modalOpen && !dropdown\)/);
  assert.match(source,/\.app > \.main \.content, \.app > \.main \.workspace/);
  assert.match(source,/node\.removeAttribute\('inert'\)/);
});

test('analytics uses daily buckets for month exploration and removes percentage-only copy', () => {
  const source=readFileSync(new URL('../src/html-runtime/analytics-runtime.ts',import.meta.url),'utf8');
  assert.match(source,/Array\.from\(\{ length: last \}/);
  assert.match(source,/Money Received & Spent/);
  assert.doesNotMatch(source,/Percentage|Net flow|net flow/);
});


const v4Totals={currency:'LKR',cash:15000,salary:85000};
const v4On:TelegramPreferences={amounts:true,language:'English'};
const v4Off:TelegramPreferences={amounts:false,language:'English'};
const v4Empty:TelegramSnapshot={transactions:[],lendItems:[]};
const cash:TelegramRow={id:'cash',date:'2026-12-18',time:'17:30',type:'cash_added',category:'Cash Added',amount:5000,paymentMethod:'Cash',notes:'Cash deposit <&>',receiptImage:'secret'};
const expense={...cash,id:'expense',type:'cash_expense',amount:1250,category:'Food',notes:'Dinner'};
const card={...expense,id:'card',type:'card_expense',paymentMethod:'Card'};
const salary={...cash,id:'salary',amount:85000,salarySource:'Salary'};
const loan:TelegramRow={id:'loan',date:'2026-12-18',dueDate:'2026-12-25',type:'lent',amount:5000,status:'pending',personName:'Kumar',phone:'secret'};
const borrow={...loan,id:'borrow',type:'borrowed',amount:10000};
const snap=(transactions:TelegramRow[]=[],lendItems:TelegramRow[]=[])=>telegramSnapshot({transactions,lendItems});
const message=(before:TelegramSnapshot|null,after:TelegramSnapshot,prefs=v4On)=>bankingMessages(prefs,before,after,v4Totals).join('\n');
test('V4 cash in, cash/card expense, salary and edits follow approved banking format',()=>{
 assert.match(message(v4Empty,snap([cash])),/^<b>SpendDesk Alert<\/b>\n〔＋〕 Cash-in transaction recorded\n\n<pre>Amount {10}Rs 5,000\.00\nCategory {8}Cash Added\nAdded to {8}General Balance\nPayment mode {4}Cash\nNote {12}Cash deposit &lt;&amp;&gt;/);
 assert.match(message(v4Empty,snap([expense])),/〔−〕 Expense transaction recorded[\s\S]*Category {8}Food\nPaid from {7}General Balance\nPayment mode {4}Cash/);
 assert.match(message(v4Empty,snap([card])),/Category {8}Food\nPaid from {7}General Balance\nPayment mode {4}Card/);
 assert.match(message(v4Empty,snap([salary])),/Period: December 2026/);
 assert.match(message(snap([expense]),snap([{...expense,amount:1000}])),/Previous: Rs 1,250\.00\nRevised: Rs 1,000\.00/);
 assert.match(message(snap([expense]),v4Empty),/Transaction Deleted/);
 assert.match(message(snap([expense,card]),v4Empty),/Transactions Deleted/);
});
test('V4 lending, borrowing, partial repayment and settlement have distinct headings',()=>{
 assert.match(message(v4Empty,snap([],[loan])),/Money Lent/);
 assert.match(message(v4Empty,snap([],[borrow])),/Money Borrowed/);
 assert.match(message(snap([],[loan]),snap([],[{...loan,settledAmount:2000}])),/Outstanding: Rs 3,000\.00/);
 assert.match(message(snap([],[borrow]),snap([],[{...borrow,settledAmount:4000}])),/Repayment Made/);
 assert.match(message(snap([],[loan]),snap([],[{...loan,settledAmount:5000,status:'settled'}])),/Outstanding: Rs 0\.00/);
 assert.equal(bankingMessages(v4On,v4Empty,snap([{...cash,salaryMovement:'lend'}],[loan]),v4Totals).length,1);
 assert.match(message(v4Empty,snap([{...cash,isCarryForward:true}])),/Balance Carried Forward/);
});
test('V4 honors privacy, Tamil and deduplication; no receipt or phone is retained',()=>{
 assert.match(message(v4Empty,snap([cash],[loan]),v4Off),/Amount {10}Rs 5,000\.00/);
 assert.match(message(v4Empty,snap([cash],[loan]),v4Off),/Category {8}Cash Added\nAdded to {8}General Balance\nPayment mode {4}Cash\nNote {12}Cash deposit &lt;&amp;&gt;/);
 assert.doesNotMatch(message(v4Empty,snap([cash],[loan]),v4Off),/15,000|Kumar|secret|Cash Balance/);
 assert.match(message(v4Empty,snap([expense]),v4Off),/Category {8}Food\nPaid from {7}General Balance\nPayment mode {4}Cash\nNote {12}Dinner/);
 assert.match(message(v4Empty,snap([cash]),{amounts:true,language:'தமிழ்'}),/பணம் வரவு/);
 assert.doesNotMatch(JSON.stringify(snap([cash],[loan])),/secret/);
 assert.equal(bankingMessages(v4On,null,snap([cash],[loan]),v4Totals).length,1);
 assert.equal(bankingMessages(v4On,snap([cash],[loan]),snap([cash],[loan]),v4Totals).length,0);
 assert.equal(bankingMessages(v4On,snap([cash,expense]),snap([expense,cash]),v4Totals).length,0);
});
